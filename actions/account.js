"use server";

import { revalidatePath } from "next/cache";
import { db, serializeRecord, withDbRetry } from "@/lib/prisma";
import { requireAuthUser } from "@/lib/auth";

export async function getAccountWithTransactions(accountId) {
  const { user } = await requireAuthUser();

  const account = await withDbRetry(() =>
    db.account.findUnique({
      where: {
        id: accountId,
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
    if (!Array.isArray(transactionIds) || transactionIds.length === 0) {
      return { success: false, error: "No transactions selected for deletion." };
    }

    const { user } = await requireAuthUser();

    const transactions = await withDbRetry(() =>
      db.transaction.findMany({
        where: {
          id: { in: transactionIds },
          userId: user.id,
        },
      })
    );

    if (transactions.length === 0) {
      return { success: false, error: "Matching transactions not found." };
    }

    // Properly convert Prisma Decimal to JS number before accumulating
    const accountBalanceChanges = transactions.reduce((acc, transaction) => {
      const numericAmount = Number(transaction.amount);
      const change =
        transaction.type === "EXPENSE" ? numericAmount : -numericAmount;
      acc[transaction.accountId] = (acc[transaction.accountId] || 0) + change;
      return acc;
    }, {});

    await withDbRetry(() =>
      db.$transaction(async (tx) => {
        await tx.transaction.deleteMany({
          where: {
            id: { in: transactionIds },
            userId: user.id,
          },
        });

        for (const [accountId, balanceChange] of Object.entries(
          accountBalanceChanges
        )) {
          await tx.account.update({
            where: { id: accountId, userId: user.id },
            data: {
              balance: {
                increment: balanceChange,
              },
            },
          });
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
    return { success: false, error: error.message || "Failed to delete transactions" };
  }
}

export async function updateDefaultAccount(accountId) {
  try {
    const { user } = await requireAuthUser();

    const updatedAccount = await withDbRetry(() =>
      db.$transaction(async (tx) => {
        const target = await tx.account.findUnique({
          where: { id: accountId, userId: user.id },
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
            id: accountId,
            userId: user.id,
          },
          data: { isDefault: true },
        });
      })
    );

    revalidatePath("/dashboard");
    revalidatePath(`/account/${accountId}`);
    return { success: true, data: serializeRecord(updatedAccount) };
  } catch (error) {
    console.error("[updateDefaultAccount] Error:", error?.message);
    return { success: false, error: error.message || "Failed to update default account" };
  }
}

export async function deleteAccount(accountId) {
  try {
    const { user } = await requireAuthUser();

    await withDbRetry(() =>
      db.$transaction(async (tx) => {
        const existing = await tx.account.findUnique({
          where: { id: accountId, userId: user.id },
        });
        if (!existing) {
          throw new Error("Account not found");
        }

        await tx.account.delete({
          where: { id: accountId, userId: user.id },
        });

        if (existing.isDefault) {
          const fallback = await tx.account.findFirst({
            where: { userId: user.id },
            orderBy: { createdAt: "asc" },
          });
          if (fallback) {
            await tx.account.update({
              where: { id: fallback.id },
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
    return { success: false, error: error.message || "Failed to delete account" };
  }
}
