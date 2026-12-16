"use server";

import { revalidatePath } from "next/cache";
import { subDays } from "date-fns";
import { db, withDbRetry } from "@/lib/prisma";
import { requireAuthUser } from "@/lib/auth";

const CATEGORIES = {
  INCOME: [
    { name: "salary", range: [45000, 95000] },
    { name: "freelance", range: [8000, 28000] },
    { name: "investments", range: [2500, 14000] },
    { name: "other-income", range: [1000, 6000] },
  ],
  EXPENSE: [
    { name: "housing", range: [12000, 26000] },
    { name: "transportation", range: [600, 3200] },
    { name: "groceries", range: [900, 4200] },
    { name: "utilities", range: [700, 2800] },
    { name: "entertainment", range: [350, 1800] },
    { name: "food", range: [250, 1600] },
    { name: "shopping", range: [800, 5500] },
    { name: "healthcare", range: [500, 4500] },
    { name: "education", range: [1000, 6000] },
    { name: "travel", range: [1500, 9000] },
  ],
};

function getRandomAmount(min, max) {
  return Number((Math.random() * (max - min) + min).toFixed(2));
}

function getRandomCategory(type) {
  const categories = CATEGORIES[type];
  const category = categories[Math.floor(Math.random() * categories.length)];
  const amount = getRandomAmount(category.range[0], category.range[1]);
  return { category: category.name, amount };
}

/**
 * Seeds 90 days of realistic multi-category transactions into the authenticated
 * user's default account (creating demo accounts & a budget if none exist).
 */
export async function seedTransactions(targetAccountId = null) {
  try {
    const { user } = await requireAuthUser();

    let account = targetAccountId
      ? await withDbRetry(() =>
          db.account.findUnique({
            where: { id: targetAccountId, userId: user.id },
          })
        )
      : await withDbRetry(() =>
          db.account.findFirst({
            where: { userId: user.id },
            orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
          })
        );

    if (!account) {
      account = await withDbRetry(() =>
        db.$transaction(async (tx) => {
          const primary = await tx.account.create({
            data: {
              name: "Primary Operating Account",
              type: "CURRENT",
              institution: "HDFC Bank",
              balance: 85000,
              isDefault: true,
              userId: user.id,
            },
          });

          await tx.account.create({
            data: {
              name: "Equity & ETF Demat",
              type: "DEMAT",
              institution: "Zerodha Kite",
              balance: 245000,
              isDefault: false,
              userId: user.id,
            },
          });

          await tx.budget.upsert({
            where: { userId: user.id },
            update: {},
            create: {
              userId: user.id,
              amount: 45000,
              warningThreshold: 80,
              redZoneThreshold: 90,
            },
          });

          return primary;
        })
      );
    }

    const transactions = [];
    let netDelta = 0;

    for (let i = 90; i >= 0; i--) {
      const date = subDays(new Date(), i);
      const transactionsPerDay = i % 3 === 0 ? 2 : 1;

      for (let j = 0; j < transactionsPerDay; j++) {
        const isSalaryDay = date.getDate() === 1 && j === 0;
        const type = isSalaryDay
          ? "INCOME"
          : Math.random() < 0.22
            ? "INCOME"
            : "EXPENSE";
        const { category, amount } = getRandomCategory(type);

        transactions.push({
          id: crypto.randomUUID(),
          type,
          amount,
          description: `${type === "INCOME" ? "Credit:" : "Spend:"} ${category}`,
          date,
          category,
          status: "COMPLETED",
          userId: user.id,
          accountId: account.id,
          createdAt: date,
          updatedAt: date,
        });

        netDelta += type === "INCOME" ? amount : -amount;
      }
    }

    await withDbRetry(() =>
      db.$transaction(async (tx) => {
        await tx.transaction.deleteMany({
          where: { accountId: account.id, userId: user.id },
        });

        await tx.transaction.createMany({
          data: transactions,
        });

        await tx.account.update({
          where: { id: account.id, userId: user.id },
          data: { balance: Math.max(15000, Number(account.balance) + netDelta) },
        });
      })
    );

    revalidatePath("/dashboard");
    revalidatePath("/insights");
    revalidatePath(`/account/${account.id}`);

    return {
      success: true,
      message: `Loaded ${transactions.length} sample transactions into ${account.name}`,
    };
  } catch (error) {
    console.error("[seedTransactions] Error:", error?.message);
    return { success: false, error: error.message || "Failed to seed transactions" };
  }
}
