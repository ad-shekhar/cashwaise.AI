"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { request } from "@arcjet/next";
import { db, serializeRecord, withDbRetry } from "@/lib/prisma";
import { requireAuthUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/arcjet";
import { bulkDeleteSchema, uuidSchema } from "@/app/lib/schema";
import { getFriendlyErrorMessage } from "@/lib/errors";

export async function getAccountWithTransactions(accountId) {
  const parsedId = uuidSchema.safeParse(accountId);
  if (!parsedId.success) {
    return null;
  }

  const { user } = await requireAuthUser();

  const account = await withDbRetry(() =>
    db.account.findFirst({
      where: {
        id: parsedId.data,
        userId: user.id,
      },
      include: {
        transactions: {
          orderBy: { date: "desc" },
        },
        _count: {
          select: { transactions: true },
        },
      },
    })
  );

  if (!account) return null;

  return {
    ...serializeRecord(account),
    transactions: account.transactions.map(serializeRecord),
  };
}

export async function bulkDeleteTransactions(transactionIds) {
  try {
    const parsedIds = bulkDeleteSchema.parse(transactionIds);
    const { clerkUserId, user } = await requireAuthUser();

    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const transactions = await withDbRetry(() =>
      db.transaction.findMany({
        where: {
          id: { in: parsedIds },
          userId: user.id,
        },
      })
    );

    if (transactions.length === 0) {
      return { success: false, error: "Matching transactions not found." };
    }

    // Exact Decimal arithmetic per account
    const accountBalanceChanges = transactions.reduce((acc, transaction) => {
      const amountDec = new Prisma.Decimal(transaction.amount);
      const change =
        transaction.type === "EXPENSE" ? amountDec : amountDec.negated();
      const prev = acc[transaction.accountId] || new Prisma.Decimal(0);
      acc[transaction.accountId] = prev.plus(change);
      return acc;
    }, {});

    await withDbRetry(() =>
      db.$transaction(async (tx) => {
        await tx.transaction.deleteMany({
          where: {
            id: { in: transactions.map((t) => t.id) },
            userId: user.id,
          },
        });

        for (const [accountId, balanceChange] of Object.entries(
          accountBalanceChanges
        )) {
          if (!balanceChange.isZero()) {
            await tx.account.update({
              where: { id: accountId, userId: user.id },
              data: {
                balance: {
                  increment: balanceChange,
                },
              },
            });
          }
        }
      })
    );

    revalidatePath("/dashboard");
    revalidatePath("/insights");
    for (const accountId of Object.keys(accountBalanceChanges)) {
      revalidatePath(`/account/${accountId}`);
    }

    return { success: true, deletedCount: transactions.length };
  } catch (error) {
    console.error("[bulkDeleteTransactions] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to delete transactions"),
    };
  }
}

export async function updateDefaultAccount(accountId) {
  try {
    const parsedId = uuidSchema.parse(accountId);
    const { clerkUserId, user } = await requireAuthUser();

    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const updatedAccount = await withDbRetry(() =>
      db.$transaction(async (tx) => {
        const target = await tx.account.findFirst({
          where: { id: parsedId, userId: user.id },
        });
        if (!target) {
          throw new Error("Account not found");
        }

        await tx.account.updateMany({
          where: {
            userId: user.id,
            isDefault: true,
          },
          data: { isDefault: false },
        });

        return await tx.account.update({
          where: {
            id: parsedId,
            userId: user.id,
          },
          data: { isDefault: true },
        });
      })
    );

    revalidatePath("/dashboard");
    revalidatePath(`/account/${parsedId}`);
    return { success: true, data: serializeRecord(updatedAccount) };
  } catch (error) {
    console.error("[updateDefaultAccount] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to update default account"),
    };
  }
}

export async function deleteAccount(accountId) {
  try {
    const parsedId = uuidSchema.parse(accountId);
    const { clerkUserId, user } = await requireAuthUser();

    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    await withDbRetry(() =>
      db.$transaction(async (tx) => {
        const existing = await tx.account.findFirst({
          where: { id: parsedId, userId: user.id },
        });
        if (!existing) {
          throw new Error("Account not found");
        }

        await tx.account.delete({
          where: { id: parsedId, userId: user.id },
        });

        if (existing.isDefault) {
          const fallback = await tx.account.findFirst({
            where: { userId: user.id },
            orderBy: { createdAt: "asc" },
          });
          if (fallback) {
            await tx.account.update({
              where: { id: fallback.id, userId: user.id },
              data: { isDefault: true },
            });
          }
        }
      })
    );

    revalidatePath("/dashboard");
    revalidatePath("/insights");
    return { success: true };
  } catch (error) {
    console.error("[deleteAccount] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to delete account"),
    };
  }
}
