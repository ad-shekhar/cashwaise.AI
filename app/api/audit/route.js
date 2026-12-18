import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/arcjet";
import { publicAuditInputSchema } from "@/app/lib/schema";
import { parseStatementText } from "@/lib/ingestion/statement-parser";
import { extractStatementFromPdf } from "@/lib/ai/gemini";
import { runPublicStatementAudit } from "@/lib/finance/public-audit";
import { getFriendlyErrorMessage } from "@/lib/errors";

const MAX_PUBLIC_AUDIT_FILE_BYTES = 4 * 1024 * 1024; // 4MB

const SAMPLE_STATEMENT_CSV = [
  "Date,Narration,Debit,Credit",
  "2026-10-01,SALARY ACME TECHNOLOGIES INDIA,0,145000.00",
  "2026-10-03,RENT KORAMANGALA LANDLORD,32000.00,0",
  "2026-10-05,BIGBASKET GROCERIES BANGALORE,6450.00,0",
  "2026-10-08,UPI/901283/NETFLIX/okaxis,649.00,0",
  "2026-10-12,UPI/902391/SWIGGY INSTAMART/okicici,2380.00,0",
  "2026-10-14,APOLLO PHARMACY HEALTHCARE,3420.00,0",
  "2026-10-18,SPOTIFY INDIA PREMIUM,119.00,0",
  "2026-11-01,SALARY ACME TECHNOLOGIES INDIA,0,145000.00",
  "2026-11-03,RENT KORAMANGALA LANDLORD,32000.00,0",
  "2026-11-06,BLINKIT GROCERIES & DAIRY,7120.00,0",
  "2026-11-08,UPI/911284/NETFLIX/okaxis,799.00,0",
  "2026-11-12,ZOMATO DINING ORDER,3150.00,0",
  "2026-11-18,SPOTIFY INDIA PREMIUM,119.00,0",
  "2026-11-22,BANK SMS ALERT FEE + CONVENIENCE FEE,295.00,0",
  "2026-12-01,SALARY ACME TECHNOLOGIES INDIA,0,145000.00",
  "2026-12-03,RENT KORAMANGALA LANDLORD,32000.00,0",
  "2026-12-06,BIGBASKET GROCERIES BANGALORE,7890.00,0",
  "2026-12-08,UPI/921299/NETFLIX/okaxis,799.00,0",
  "2026-12-09,UPI/921401/UBER TRIP/ybl,440.00,0",
  "2026-12-09,UPI/921402/UBER TRIP/ybl,440.00,0",
  "2026-12-12,MANIPAL HOSPITAL LAB DIAGNOSTICS,5800.00,0",
  "2026-12-15,ADOBE CREATIVE CLOUD INDIA,1675.00,0",
].join("\n");

function getAnonymousClientKey(req) {
  const forwarded =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    req.headers.get("user-agent") ||
    "anonymous";
  const hash = crypto
    .createHash("sha256")
    .update(`public-audit:${forwarded}`)
    .digest("hex")
    .slice(0, 16);
  return `public-audit:${hash}`;
}

/**
 * Unauthenticated in-memory bank/card statement audit endpoint.
 * Never persists uploaded files or parsed transactions to PostgreSQL.
 */
export async function POST(req) {
  try {
    const anonKey = getAnonymousClientKey(req);
    try {
      await enforceRateLimit(req, anonKey, 1);
    } catch (limitErr) {
      return NextResponse.json(
        {
          success: false,
          error:
            limitErr?.message ||
            "Too many audit requests. Please wait a moment and try again.",
        },
        { status: 429 }
      );
    }

    const contentType = req.headers.get("content-type") || "";
    let rawCashBalance = 250000;
    let useSample = false;
    let file = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      rawCashBalance = formData.get("cashBalance") ?? 250000;
      useSample = formData.get("useSample") ?? false;
      file = formData.get("file");
    } else if (contentType.includes("application/json")) {
      const body = await req.json();
      rawCashBalance = body?.cashBalance ?? 250000;
      useSample = body?.useSample ?? false;
    } else {
      return NextResponse.json(
        { success: false, error: "Unsupported request format." },
        { status: 400 }
      );
    }

    const parsedMeta = publicAuditInputSchema.safeParse({
      cashBalance: rawCashBalance,
      useSample,
    });

    if (!parsedMeta.success) {
      return NextResponse.json(
        {
          success: false,
          error:
            parsedMeta.error.issues?.[0]?.message ||
            "Invalid savings balance input.",
        },
        { status: 400 }
      );
    }

    let parsedResult;
    let statementSource = "UPLOADED_CSV";

    if (parsedMeta.data.useSample) {
      parsedResult = parseStatementText({
        content: SAMPLE_STATEMENT_CSV,
        fileName: "sample-indian-bank-statement.csv",
      });
      statementSource = "SAMPLE_STATEMENT";
    } else {
      if (!file || typeof file.arrayBuffer !== "function") {
        return NextResponse.json(
          {
            success: false,
            error: "Please attach a CSV, TXT, or PDF statement (up to 4MB).",
          },
          { status: 400 }
        );
      }

      if (file.size === 0) {
        return NextResponse.json(
          { success: false, error: "Uploaded statement file is empty." },
          { status: 400 }
        );
      }

      if (file.size > MAX_PUBLIC_AUDIT_FILE_BYTES) {
        return NextResponse.json(
          {
            success: false,
            error: "Statement file must be 4MB or smaller for quick public audit.",
          },
          { status: 400 }
        );
      }

      const fileName = String(file.name || "");
      const lowerName = fileName.toLowerCase();
      const mimeType = String(file.type || "").toLowerCase();
      const isPdf = mimeType === "application/pdf" || lowerName.endsWith(".pdf");
      const isTextLike =
        mimeType.includes("csv") ||
        mimeType.includes("text") ||
        lowerName.endsWith(".csv") ||
        lowerName.endsWith(".txt");

      if (!isPdf && !isTextLike) {
        return NextResponse.json(
          {
            success: false,
            error: "Supported formats: .csv, .txt, or .pdf bank/card statements.",
          },
          { status: 400 }
        );
      }

      if (isPdf) {
        const buffer = Buffer.from(await file.arrayBuffer());
        parsedResult = await extractStatementFromPdf({
          base64Data: buffer.toString("base64"),
          fileName,
        });
        statementSource = "UPLOADED_PDF";
      } else {
        const text = await file.text();
        parsedResult = parseStatementText({ content: text, fileName });
        statementSource = parsedResult.format || "UPLOADED_CSV";
      }
    }

    const rawRows = (parsedResult?.rows || []).slice(0, 500);
    if (rawRows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error:
            "No valid transactions found in this statement. Ensure Date, Narration/Description, and Debit/Credit columns are present.",
        },
        { status: 422 }
      );
    }

    const audit = runPublicStatementAudit({
      rows: rawRows,
      assumedCashBalance: parsedMeta.data.cashBalance,
    });

    return NextResponse.json(
      {
        success: true,
        ephemeral: true,
        source: statementSource,
        audit,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("[/api/audit] Error:", error?.message);
    return NextResponse.json(
      {
        success: false,
        error: getFriendlyErrorMessage(error, "Failed to run statement audit."),
      },
      { status: 500 }
    );
  }
}
