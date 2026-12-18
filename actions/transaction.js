"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { request } from "@arcjet/next";
import { db, serializeRecord, withDbRetry } from "@/lib/prisma";
import { requireAuthUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/arcjet";
import {
  transactionQuerySchema,
  transactionSchema,
  uuidSchema,
} from "@/app/lib/schema";
import { extractReceiptWithOCR } from "@/lib/ai/gemini";
import { evaluateBudgetAlert } from "@/lib/services/budget-alert";
import { getFriendlyErrorMessage } from "@/lib/errors";

const ALLOWED_RECEIPT_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

function calculateNextRecurringDate(startDate, interval) {
  const date = new Date(startDate);
  switch (interval) {
    case "DAILY":
      date.setDate(date.getDate() + 1);
      break;
    case "WEEKLY":
      date.setDate(date.getDate() + 7);
      break;
    case "MONTHLY":
      date.setMonth(date.getMonth() + 1);
      break;
    case "YEARLY":
      date.setFullYear(date.getFullYear() + 1);
      break;
  }
  return date;
}

export async function createTransaction(rawData) {
  try {
    const { clerkUserId, user } = await requireAuthUser();

    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const parsed = transactionSchema.parse(rawData);
    const amountDec = new Prisma.Decimal(parsed.amount.toFixed(2));
    const balanceChange =
      parsed.type === "EXPENSE" ? amountDec.negated() : amountDec;

    const transaction = await withDbRetry(() =>
      db.$transaction(async (tx) => {
        const account = await tx.account.findFirst({
          where: {
            id: parsed.accountId,
            userId: user.id,
          },
        });

        if (!account) {
          throw new Error("Target account not found");
        }

        const newTransaction = await tx.transaction.create({
          data: {
            type: parsed.type,
            amount: amountDec,
            description: parsed.description || null,
            merchantName: parsed.merchantName || null,
            date: parsed.date,
            category: parsed.category,
            isRecurring: parsed.isRecurring,
            recurringInterval: parsed.isRecurring
              ? parsed.recurringInterval
              : null,
            nextRecurringDate:
              parsed.isRecurring && parsed.recurringInterval
                ? calculateNextRecurringDate(
                    parsed.date,
                    parsed.recurringInterval
                  )
                : null,
            userId: user.id,
            accountId: parsed.accountId,
          },
        });

        await tx.account.update({
          where: { id: parsed.accountId, userId: user.id },
          data: {
            balance: {
              increment: balanceChange,
            },
          },
        });

        return newTransaction;
      })
    );

    let budgetAlert = null;
    if (parsed.type === "EXPENSE") {
      try {
        budgetAlert = await evaluateBudgetAlert({
          userId: user.id,
          accountId: parsed.accountId,
        });
      } catch (alertErr) {
        console.error("[createTransaction] Budget alert check failed:", alertErr?.message);
        budgetAlert = {
          triggered: false,
          degraded: true,
          error: alertErr?.message || "Budget alert evaluation failed",
        };
      }
    }

    revalidatePath("/dashboard");
    revalidatePath("/insights");
    revalidatePath(`/account/${transaction.accountId}`);

    return {
      success: true,
      data: serializeRecord(transaction),
      budgetAlert,
    };
  } catch (error) {
    console.error("[createTransaction] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to create transaction"),
    };
  }
}

export async function getTransaction(id) {
  const parsedId = uuidSchema.parse(id);
  const { user } = await requireAuthUser();

  const transaction = await withDbRetry(() =>
    db.transaction.findFirst({
      where: {
        id: parsedId,
        userId: user.id,
      },
    })
  );

  if (!transaction) throw new Error("Transaction not found");

  return serializeRecord(transaction);
}

export async function updateTransaction(id, rawData) {
  try {
    const parsedId = uuidSchema.parse(id);
    const { clerkUserId, user } = await requireAuthUser();

    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const parsed = transactionSchema.parse(rawData);
    const newAmountDec = new Prisma.Decimal(parsed.amount.toFixed(2));

    const { updated: transaction, previousAccountId } = await withDbRetry(() =>
      db.$transaction(async (tx) => {
        const originalTransaction = await tx.transaction.findFirst({
          where: {
            id: parsedId,
            userId: user.id,
          },
        });

        if (!originalTransaction) {
          throw new Error("Transaction not found");
        }

        const targetAccount = await tx.account.findFirst({
          where: {
            id: parsed.accountId,
            userId: user.id,
          },
        });

        if (!targetAccount) {
          throw new Error("Target account not found");
        }

        const oldAmountDec = new Prisma.Decimal(originalTransaction.amount);
        const oldBalanceChange =
          originalTransaction.type === "EXPENSE"
            ? oldAmountDec.negated()
            : oldAmountDec;

        const newBalanceChange =
          parsed.type === "EXPENSE" ? newAmountDec.negated() : newAmountDec;

        const updated = await tx.transaction.update({
          where: {
            id: parsedId,
            userId: user.id,
          },
          data: {
            type: parsed.type,
            amount: newAmountDec,
            description: parsed.description || null,
            merchantName: parsed.merchantName || null,
            date: parsed.date,
            category: parsed.category,
            accountId: parsed.accountId,
            isRecurring: parsed.isRecurring,
            recurringInterval: parsed.isRecurring
              ? parsed.recurringInterval
              : null,
            nextRecurringDate:
              parsed.isRecurring && parsed.recurringInterval
                ? calculateNextRecurringDate(
                    parsed.date,
                    parsed.recurringInterval
                  )
                : null,
          },
        });

        if (originalTransaction.accountId === parsed.accountId) {
          const netBalanceChange = newBalanceChange.minus(oldBalanceChange);
          if (!netBalanceChange.isZero()) {
            await tx.account.update({
              where: { id: parsed.accountId, userId: user.id },
              data: { balance: { increment: netBalanceChange } },
            });
          }
        } else {
          await tx.account.update({
            where: { id: originalTransaction.accountId, userId: user.id },
            data: { balance: { increment: oldBalanceChange.negated() } },
          });
          await tx.account.update({
            where: { id: parsed.accountId, userId: user.id },
            data: { balance: { increment: newBalanceChange } },
          });
        }

        return { updated, previousAccountId: originalTransaction.accountId };
      })
    );

    let budgetAlert = null;
    if (parsed.type === "EXPENSE") {
      try {
        budgetAlert = await evaluateBudgetAlert({
          userId: user.id,
          accountId: parsed.accountId,
        });
      } catch (alertErr) {
        console.error("[updateTransaction] Budget alert check failed:", alertErr?.message);
        budgetAlert = {
          triggered: false,
          degraded: true,
          error: alertErr?.message || "Budget alert evaluation failed",
        };
      }
    }

    revalidatePath("/dashboard");
    revalidatePath("/insights");
    revalidatePath(`/account/${previousAccountId}`);
    revalidatePath(`/account/${parsed.accountId}`);

    return {
      success: true,
      data: serializeRecord(transaction),
      budgetAlert,
    };
  } catch (error) {
    console.error("[updateTransaction] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to update transaction"),
    };
  }
}

export async function getUserTransactions(rawQuery = {}) {
  const { user } = await requireAuthUser();
  const parsedQuery = transactionQuerySchema.parse(rawQuery || {});

  const where = {
    userId: user.id,
    ...(parsedQuery.accountId ? { accountId: parsedQuery.accountId } : {}),
    ...(parsedQuery.type ? { type: parsedQuery.type } : {}),
    ...(parsedQuery.category ? { category: parsedQuery.category } : {}),
    ...((parsedQuery.startDate || parsedQuery.endDate) && {
      date: {
        ...(parsedQuery.startDate ? { gte: parsedQuery.startDate } : {}),
        ...(parsedQuery.endDate ? { lte: parsedQuery.endDate } : {}),
      },
    }),
  };

  const transactions = await withDbRetry(() =>
    db.transaction.findMany({
      where,
      include: {
        account: true,
      },
      orderBy: {
        date: "desc",
      },
      ...(parsedQuery.limit ? { take: parsedQuery.limit } : {}),
    })
  );

  return {
    success: true,
    data: transactions.map(serializeRecord),
  };
}

export async function scanReceipt(input) {
  try {
    const { clerkUserId } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const file = input instanceof FormData ? input.get("file") : input;

    if (!file || typeof file.arrayBuffer !== "function") {
      return { success: false, error: "Please upload a valid receipt image." };
    }

    if (file.size > 5 * 1024 * 1024) {
      return {
        success: false,
        error: "Receipt image must be smaller than 5MB.",
      };
    }

    const mimeType = (file.type || "image/jpeg").toLowerCase();
    if (!ALLOWED_RECEIPT_TYPES.has(mimeType)) {
      return {
        success: false,
        error: "Unsupported file format. Upload JPG, PNG, WebP, or HEIC.",
      };
    }

    const arrayBuffer = await file.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString("base64");

    const extracted = await extractReceiptWithOCR({
      base64Data,
      mimeType,
    });

    if (!extracted.isReceipt) {
      return {
        success: false,
        error: extracted.error || "No financial receipt detected in image.",
      };
    }

    return {
      success: true,
      data: extracted,
    };
  } catch (error) {
    console.error("[scanReceipt] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(
        error,
        "Failed to scan receipt. Please try again."
      ),
    };
  }
}
