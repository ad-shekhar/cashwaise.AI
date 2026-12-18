import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db, withDbRetry } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/arcjet";
import { inboundEmailPayloadSchema } from "@/app/lib/schema";
import { parseBankAlertEmail } from "@/lib/ai/gemini";
import { computeTransactionFingerprint } from "@/lib/ingestion/fingerprint";
import { evaluateBudgetAlert } from "@/lib/services/budget-alert";
import { getFriendlyErrorMessage } from "@/lib/errors";

function timingSafeSecretEqual(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(expected));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function extractEmailAddress(raw) {
  const str = Array.isArray(raw) ? raw[0] : raw;
  const match = String(str || "").match(/<([^>]+)>/);
  return (match ? match[1] : String(str || "")).trim().toLowerCase();
}

function stripHtmlTags(html) {
  return String(html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function POST(req) {
  try {
    const expectedSecret = process.env.INBOUND_EMAIL_WEBHOOK_SECRET;
    if (!expectedSecret) {
      return NextResponse.json(
        { error: "Inbound email webhook secret is not configured." },
        { status: 503 }
      );
    }

    const headerSecret =
      req.headers.get("x-cashwise-webhook-secret") ||
      req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

    if (!timingSafeSecretEqual(headerSecret, expectedSecret)) {
      return NextResponse.json({ error: "Unauthorized webhook" }, { status: 401 });
    }

    const rawBody = await req.json();
    const parsedPayload = inboundEmailPayloadSchema.safeParse(rawBody);
    if (!parsedPayload.success) {
      return NextResponse.json(
        {
          error:
            parsedPayload.error.issues?.[0]?.message || "Invalid email payload",
        },
        { status: 400 }
      );
    }

    const { from, to, subject, text, html } = parsedPayload.data;
    const toAddress = extractEmailAddress(to);
    const fromAddress = extractEmailAddress(from);

    // Resolve tenant via dedicated forwarding alias (e.g. ingest+<userId>@cashwise.ai)
    // or exact verified user email match
    const aliasMatch = toAddress.match(/\+([0-9a-f-]{36})@/i);
    const user = await withDbRetry(() =>
      aliasMatch
        ? db.user.findUnique({
            where: { id: aliasMatch[1] },
            include: { accounts: true },
          })
        : db.user.findUnique({
            where: { email: fromAddress },
            include: { accounts: true },
          })
    );

    if (!user || !user.accounts.length) {
      return NextResponse.json(
        { error: "No matching CashWise user or account for this email." },
        { status: 404 }
      );
    }

    await enforceRateLimit(req, user.clerkUserId, 1);

    const bodyText = (text || stripHtmlTags(html)).trim();
    if (!bodyText) {
      return NextResponse.json(
        { error: "Email body is empty." },
        { status: 400 }
      );
    }

    const extracted = await parseBankAlertEmail({ subject, bodyText });
    if (!extracted.isFinancialAlert || extracted.amount <= 0) {
      return NextResponse.json({
        success: true,
        status: "ignored",
        reason: "Email does not represent a transaction alert.",
      });
    }

    // Match account by last 4 digits in name/institution if available, else default account
    const matchedAccount =
      (extracted.accountLast4 &&
        user.accounts.find((a) =>
          `${a.name} ${a.institution || ""}`.includes(extracted.accountLast4)
        )) ||
      user.accounts.find((a) => a.isDefault) ||
      user.accounts[0];

    const txnDate = new Date(extracted.date);
    const fingerprint = computeTransactionFingerprint({
      userId: user.id,
      accountId: matchedAccount.id,
      date: txnDate,
      amount: extracted.amount,
      merchant: extracted.merchantName || extracted.description,
    });

    const outcome = await withDbRetry(() =>
      db.$transaction(async (tx) => {
        const duplicate = await tx.transaction.findUnique({
          where: { fingerprint },
          select: { id: true },
        });
        if (duplicate) {
          return { duplicate: true, transactionId: duplicate.id };
        }

        const amountDec = new Prisma.Decimal(extracted.amount.toFixed(2));
        const balanceChange =
          extracted.type === "EXPENSE" ? amountDec.negated() : amountDec;

        const created = await tx.transaction.create({
          data: {
            type: extracted.type,
            amount: amountDec,
            description: extracted.description,
            merchantName: extracted.merchantName,
            date: txnDate,
            category: extracted.category,
            fingerprint,
            source: "EMAIL_WEBHOOK",
            status: "COMPLETED",
            userId: user.id,
            accountId: matchedAccount.id,
          },
        });

        await tx.account.update({
          where: { id: matchedAccount.id, userId: user.id },
          data: { balance: { increment: balanceChange } },
        });

        return { duplicate: false, transactionId: created.id };
      })
    );

    if (outcome.duplicate) {
      return NextResponse.json({
        success: true,
        status: "duplicate",
        transactionId: outcome.transactionId,
      });
    }

    let budgetAlert = null;
    if (extracted.type === "EXPENSE") {
      try {
        budgetAlert = await evaluateBudgetAlert({
          userId: user.id,
          accountId: matchedAccount.id,
        });
      } catch (alertErr) {
        console.error("[Inbound Email] Budget alert failed:", alertErr?.message);
        budgetAlert = { triggered: false, degraded: true, error: alertErr?.message };
      }
    }

    return NextResponse.json({
      success: true,
      status: "ingested",
      transactionId: outcome.transactionId,
      accountId: matchedAccount.id,
      budgetAlert,
    });
  } catch (error) {
    console.error("[Inbound Email Webhook] Error:", error?.message);
    return NextResponse.json(
      { error: getFriendlyErrorMessage(error, "Webhook processing failed") },
      { status: 500 }
    );
  }
}
