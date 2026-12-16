"use server";

import { revalidatePath } from "next/cache";
import { request } from "@arcjet/next";
import { db, serializeRecord, withDbRetry } from "@/lib/prisma";
import { requireAuthUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/arcjet";
import { transactionSchema } from "@/app/lib/schema";
import { extractReceiptWithOCR } from "@/lib/ai/gemini";
import { evaluateBudgetAlert } from "@/lib/services/budget-alert";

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

    const account = await withDbRetry(() =>
      db.account.findUnique({
        where: {
          id: parsed.accountId,
          userId: user.id,
        },
      })
    );

    if (!account) {
      throw new Error("Target account not found");
    }

    const balanceChange =
      parsed.type === "EXPENSE" ? -parsed.amount : parsed.amount;

    const transaction = await withDbRetry(() =>
      db.$transaction(async (tx) => {
        const newTransaction = await tx.transaction.create({
          data: {
            type: parsed.type,
            amount: parsed.amount,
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
        console.warn("[createTransaction] Budget alert check failed:", alertErr?.message);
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
      error: error.message || "Failed to create transaction",
    };
  }
}

export async function getTransaction(id) {
  const { user } = await requireAuthUser();

  const transaction = await withDbRetry(() =>
    db.transaction.findUnique({
      where: {
        id,
        userId: user.id,
      },
    })
  );

  if (!transaction) throw new Error("Transaction not found");

  return serializeRecord(transaction);
}

export async function updateTransaction(id, rawData) {
  try {
    const { user } = await requireAuthUser();
    const parsed = transactionSchema.parse(rawData);

    const originalTransaction = await withDbRetry(() =>
      db.transaction.findUnique({
        where: {
          id,
          userId: user.id,
        },
      })
    );

    if (!originalTransaction) {
      throw new Error("Transaction not found");
    }

    const targetAccount = await withDbRetry(() =>
      db.account.findUnique({
        where: {
          id: parsed.accountId,
          userId: user.id,
        },
      })
    );

    if (!targetAccount) {
      throw new Error("Target account not found");
    }

    const oldBalanceChange =
      originalTransaction.type === "EXPENSE"
        ? -Number(originalTransaction.amount)
        : Number(originalTransaction.amount);

    const newBalanceChange =
      parsed.type === "EXPENSE" ? -parsed.amount : parsed.amount;

    const transaction = await withDbRetry(() =>
      db.$transaction(async (tx) => {
        const updated = await tx.transaction.update({
          where: {
            id,
            userId: user.id,
          },
          data: {
            type: parsed.type,
            amount: parsed.amount,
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

        // Properly handle moving a transaction between different accounts
        if (originalTransaction.accountId === parsed.accountId) {
          const netBalanceChange = newBalanceChange - oldBalanceChange;
          if (netBalanceChange !== 0) {
            await tx.account.update({
              where: { id: parsed.accountId, userId: user.id },
              data: { balance: { increment: netBalanceChange } },
            });
          }
        } else {
          await tx.account.update({
            where: { id: originalTransaction.accountId, userId: user.id },
            data: { balance: { increment: -oldBalanceChange } },
          });
          await tx.account.update({
            where: { id: parsed.accountId, userId: user.id },
            data: { balance: { increment: newBalanceChange } },
          });
        }

        return updated;
      })
    );

    if (parsed.type === "EXPENSE") {
      try {
        await evaluateBudgetAlert({
          userId: user.id,
          accountId: parsed.accountId,
        });
      } catch (alertErr) {
        console.warn("[updateTransaction] Budget alert check failed:", alertErr?.message);
      }
    }

    revalidatePath("/dashboard");
    revalidatePath("/insights");
    revalidatePath(`/account/${originalTransaction.accountId}`);
    revalidatePath(`/account/${parsed.accountId}`);

    return { success: true, data: serializeRecord(transaction) };
  } catch (error) {
    console.error("[updateTransaction] Error:", error?.message);
    return {
      success: false,
      error: error.message || "Failed to update transaction",
    };
  }
}

export async function getUserTransactions(query = {}) {
  const { user } = await requireAuthUser();

  const transactions = await withDbRetry(() =>
    db.transaction.findMany({
      where: {
        userId: user.id,
        ...query,
      },
      include: {
        account: true,
      },
      orderBy: {
        date: "desc",
      },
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

    const file =
      input instanceof FormData ? input.get("file") : input;

    if (!file || typeof file.arrayBuffer !== "function") {
      return { success: false, error: "Please upload a valid receipt image." };
    }

    if (file.size > 5 * 1024 * 1024) {
      return { success: false, error: "Receipt image must be smaller than 5MB." };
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
      error: error.message || "Failed to scan receipt. Please try again.",
    };
  }
}
