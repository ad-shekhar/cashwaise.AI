"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { request } from "@arcjet/next";
import { db, withDbRetry } from "@/lib/prisma";
import { requireAuthUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/arcjet";
import { statementCommitSchema, uuidSchema } from "@/app/lib/schema";
import { computeTransactionFingerprint } from "@/lib/ingestion/fingerprint";
import { parseStatementText } from "@/lib/ingestion/statement-parser";
import { extractStatementFromPdf } from "@/lib/ai/gemini";
import { evaluateBudgetAlert } from "@/lib/services/budget-alert";
import { getMonthBounds } from "@/lib/format";
import { getFriendlyErrorMessage } from "@/lib/errors";

/**
 * Parses an uploaded CSV, CAMS/KFintech CAS, or PDF statement into a
 * deduplicated preview table without mutating PostgreSQL.
 */
export async function previewStatementImport(formData) {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    if (!(formData instanceof FormData)) {
      return { success: false, error: "Invalid upload payload." };
    }

    const accountId = uuidSchema.parse(formData.get("accountId"));
    const file = formData.get("file");

    if (!file || typeof file.arrayBuffer !== "function") {
      return { success: false, error: "Please attach a CSV, TXT, or PDF file." };
    }

    if (file.size > 5 * 1024 * 1024) {
      return {
        success: false,
        error: "Statement file must be smaller than 5MB.",
      };
    }

    const account = await withDbRetry(() =>
      db.account.findFirst({
        where: { id: accountId, userId: user.id },
        select: { id: true, name: true },
      })
    );
    if (!account) {
      return { success: false, error: "Target account not found." };
    }

    const fileName = String(file.name || "");
    const mimeType = String(file.type || "").toLowerCase();
    const isPdf =
      mimeType === "application/pdf" || fileName.toLowerCase().endsWith(".pdf");

    let parsedResult;
    if (isPdf) {
      const buffer = Buffer.from(await file.arrayBuffer());
      parsedResult = await extractStatementFromPdf({
        base64Data: buffer.toString("base64"),
        fileName,
      });
    } else {
      const text = await file.text();
      parsedResult = parseStatementText({ content: text, fileName });
    }

    const rawRows = parsedResult.rows || [];
    if (rawRows.length === 0) {
      return {
        success: false,
        error:
          "No valid transactions found in this statement. Verify columns (Date, Narration, Debit/Credit) or upload a clearer PDF.",
      };
    }

    const candidates = rawRows.slice(0, 500).map((row) => ({
      ...row,
      fingerprint: computeTransactionFingerprint({
        userId: user.id,
        accountId,
        date: row.date,
        amount: row.amount,
        merchant: row.merchantName || row.description,
      }),
    }));

    const existing = await withDbRetry(() =>
      db.transaction.findMany({
        where: {
          userId: user.id,
          fingerprint: { in: candidates.map((c) => c.fingerprint) },
        },
        select: { fingerprint: true },
      })
    );

    const existingSet = new Set(existing.map((e) => e.fingerprint));
    const seenInFile = new Set();

    let newCount = 0;
    let duplicateCount = 0;
    let totalInflow = new Prisma.Decimal(0);
    let totalOutflow = new Prisma.Decimal(0);

    const previewRows = candidates.map((row, index) => {
      const isDuplicate =
        existingSet.has(row.fingerprint) || seenInFile.has(row.fingerprint);
      seenInFile.add(row.fingerprint);

      if (isDuplicate) {
        duplicateCount++;
      } else {
        newCount++;
        const amt = new Prisma.Decimal(Number(row.amount).toFixed(2));
        if (row.type === "INCOME") {
          totalInflow = totalInflow.plus(amt);
        } else {
          totalOutflow = totalOutflow.plus(amt);
        }
      }

      return {
        rowKey: `${index}-${row.fingerprint.slice(0, 10)}`,
        type: row.type,
        amount: Number(row.amount),
        date: row.date,
        merchantName: row.merchantName,
        description: row.description,
        category: row.category,
        source: row.source || "STATEMENT",
        fingerprint: row.fingerprint,
        isDuplicate,
      };
    });

    return {
      success: true,
      data: {
        format: parsedResult.format,
        accountName: account.name,
        rows: previewRows,
        summary: {
          total: previewRows.length,
          newCount,
          duplicateCount,
          totalInflow: Number(totalInflow.toFixed(2)),
          totalOutflow: Number(totalOutflow.toFixed(2)),
        },
      },
    };
  } catch (error) {
    console.error("[previewStatementImport] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to parse statement"),
    };
  }
}

/**
 * Atomically commits previewed statement rows to PostgreSQL using server-computed
 * SHA-256 fingerprints and Decimal balance increments.
 */
export async function commitStatementImport(rawPayload) {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const parsed = statementCommitSchema.parse(rawPayload);

    const { insertedCount, skippedDuplicates, hasCurrentMonthExpense } =
      await withDbRetry(() =>
        db.$transaction(async (tx) => {
          const account = await tx.account.findFirst({
            where: { id: parsed.accountId, userId: user.id },
          });
          if (!account) {
            throw new Error("Target account not found");
          }

          const stamped = parsed.rows.map((row) => ({
            ...row,
            fingerprint: computeTransactionFingerprint({
              userId: user.id,
              accountId: parsed.accountId,
              date: row.date,
              amount: row.amount,
              merchant: row.merchantName || row.description,
            }),
          }));

          const existing = await tx.transaction.findMany({
            where: {
              userId: user.id,
              fingerprint: { in: stamped.map((r) => r.fingerprint) },
            },
            select: { fingerprint: true },
          });
          const existingSet = new Set(existing.map((e) => e.fingerprint));
          const seenInBatch = new Set();

          const toInsert = [];
          let netBalanceDelta = new Prisma.Decimal(0);
          const { startOfMonth, endOfMonth } = getMonthBounds(new Date());
          let currentMonthExpense = false;

          for (const row of stamped) {
            if (
              existingSet.has(row.fingerprint) ||
              seenInBatch.has(row.fingerprint)
            ) {
              continue;
            }
            seenInBatch.add(row.fingerprint);

            const amountDec = new Prisma.Decimal(row.amount.toFixed(2));
            netBalanceDelta =
              row.type === "INCOME"
                ? netBalanceDelta.plus(amountDec)
                : netBalanceDelta.minus(amountDec);

            if (
              row.type === "EXPENSE" &&
              row.date >= startOfMonth &&
              row.date <= endOfMonth
            ) {
              currentMonthExpense = true;
            }

            toInsert.push({
              type: row.type,
              amount: amountDec,
              description: row.description || null,
              merchantName: row.merchantName || null,
              date: row.date,
              category: row.category,
              fingerprint: row.fingerprint,
              source: row.source || "STATEMENT",
              status: "COMPLETED",
              userId: user.id,
              accountId: parsed.accountId,
            });
          }

          if (toInsert.length > 0) {
            await tx.transaction.createMany({
              data: toInsert,
              skipDuplicates: true,
            });

            if (!netBalanceDelta.isZero()) {
              await tx.account.update({
                where: { id: parsed.accountId, userId: user.id },
                data: {
                  balance: { increment: netBalanceDelta },
                },
              });
            }
          }

          return {
            insertedCount: toInsert.length,
            skippedDuplicates: stamped.length - toInsert.length,
            hasCurrentMonthExpense: currentMonthExpense,
          };
        })
      );

    let budgetAlert = null;
    if (hasCurrentMonthExpense && insertedCount > 0) {
      try {
        budgetAlert = await evaluateBudgetAlert({
          userId: user.id,
          accountId: parsed.accountId,
        });
      } catch (alertErr) {
        console.error("[commitStatementImport] Alert evaluation failed:", alertErr?.message);
        budgetAlert = {
          triggered: false,
          degraded: true,
          error: alertErr?.message || "Alert check failed",
        };
      }
    }

    revalidatePath("/dashboard");
    revalidatePath("/insights");
    revalidatePath(`/account/${parsed.accountId}`);

    return {
      success: true,
      insertedCount,
      skippedDuplicates,
      budgetAlert,
    };
  } catch (error) {
    console.error("[commitStatementImport] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to commit statement import"),
    };
  }
}
