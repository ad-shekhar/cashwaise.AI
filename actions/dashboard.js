"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { request } from "@arcjet/next";
import { db, serializeRecord, withDbRetry } from "@/lib/prisma";
import { requireAuthUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/arcjet";
import { accountSchema } from "@/app/lib/schema";
import { getFriendlyErrorMessage } from "@/lib/errors";

export async function getUserAccounts() {
  const { user } = await requireAuthUser();

  const accounts = await withDbRetry(() =>
    db.account.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      include: {
        _count: {
          select: {
            transactions: true,
          },
        },
      },
    })
  );

  return accounts.map(serializeRecord);
}

export async function createAccount(rawData) {
  try {
    const { clerkUserId, user } = await requireAuthUser();

    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const parsed = accountSchema.parse(rawData);
    const balanceDec = new Prisma.Decimal(parsed.balance.toFixed(2));

    const account = await withDbRetry(() =>
      db.$transaction(async (tx) => {
        const existingCount = await tx.account.count({
          where: { userId: user.id },
        });

        const shouldBeDefault =
          existingCount === 0 ? true : Boolean(parsed.isDefault);

        if (shouldBeDefault) {
          await tx.account.updateMany({
            where: { userId: user.id, isDefault: true },
            data: { isDefault: false },
          });
        }

        return await tx.account.create({
          data: {
            name: parsed.name,
            type: parsed.type,
            institution: parsed.institution || null,
            balance: balanceDec,
            isDefault: shouldBeDefault,
            userId: user.id,
          },
        });
      })
    );

    revalidatePath("/dashboard");
    revalidatePath("/insights");
    return { success: true, data: serializeRecord(account) };
  } catch (error) {
    console.error("[createAccount] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to create account"),
    };
  }
}

export async function getDashboardData() {
  const { user } = await requireAuthUser();

  const transactions = await withDbRetry(() =>
    db.transaction.findMany({
      where: { userId: user.id },
      orderBy: { date: "desc" },
    })
  );

  return transactions.map(serializeRecord);
}
