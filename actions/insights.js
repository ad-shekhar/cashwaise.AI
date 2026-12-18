"use server";

import { request } from "@arcjet/next";
import { db, serializeRecord, withDbRetry } from "@/lib/prisma";
import { requireAuthUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/arcjet";
import { computePersonalInflationSnapshot } from "@/lib/finance/inflation";
import { evaluateWealthAndMarketHealth } from "@/lib/finance/market";
import { generateMonthlyAIInsights } from "@/lib/ai/gemini";

export async function getFinancialIntelligence() {
  const { clerkUserId, user } = await requireAuthUser();

  try {
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);
  } catch (error) {
    // Allow page load telemetry if rate-limit request context isn't available during RSC prefetch,
    // while strictly propagating actual Arcjet rate-limit denials.
    if (/too many requests|blocked/i.test(error?.message || "")) {
      throw error;
    }
  }

  const [accountsRaw, transactionsRaw, budgetRaw, cpiSnapshotsRaw] =
    await Promise.all([
      withDbRetry(() =>
        db.account.findMany({
          where: { userId: user.id },
          orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        })
      ),
      withDbRetry(() =>
        db.transaction.findMany({
          where: { userId: user.id },
          orderBy: { date: "desc" },
        })
      ),
      withDbRetry(() =>
        db.budget.findUnique({
          where: { userId: user.id },
          include: {
            alertLogs: {
              orderBy: { createdAt: "desc" },
              take: 8,
            },
          },
        })
      ),
      withDbRetry(() =>
        db.cPISnapshot.findMany({
          where: { userId: user.id },
          orderBy: { monthKey: "desc" },
          take: 6,
        })
      ),
    ]);

  const accounts = accountsRaw.map(serializeRecord);
  const transactions = transactionsRaw.map(serializeRecord);
  const cpiSnapshots = cpiSnapshotsRaw.map(serializeRecord);
  const budget = budgetRaw
    ? {
        ...serializeRecord(budgetRaw),
        alertLogs: (budgetRaw.alertLogs || []).map(serializeRecord),
      }
    : null;

  const inflation = computePersonalInflationSnapshot({
    accounts,
    transactions,
    headlineCpi: user.inflationBenchmark || 5.5,
  });

  const marketHealth = evaluateWealthAndMarketHealth({
    accounts,
    transactions,
    budget,
    personalInflationRate: inflation.personalInflationRate,
  });

  const currentMonth = new Date().toLocaleString("default", {
    month: "long",
    year: "numeric",
  });

  const byCategory = transactions
    .filter((t) => {
      const d = new Date(t.date);
      const now = new Date();
      return (
        t.type === "EXPENSE" &&
        d.getMonth() === now.getMonth() &&
        d.getFullYear() === now.getFullYear()
      );
    })
    .reduce((acc, t) => {
      acc[t.category] = (acc[t.category] || 0) + t.amount;
      return acc;
    }, {});

  const aiInsights = await generateMonthlyAIInsights({
    stats: {
      totalIncome: marketHealth.monthlyIncome,
      totalExpenses: marketHealth.currentMonthExpenses,
      byCategory,
    },
    month: currentMonth,
    personalInflationRate: inflation.personalInflationRate,
    currency: user.currency || "INR",
  });

  return {
    user: {
      name: user.name,
      email: user.email,
      currency: user.currency || "INR",
      inflationBenchmark: user.inflationBenchmark || 5.5,
    },
    accounts,
    transactions,
    budget,
    cpiSnapshots,
    inflation,
    marketHealth,
    aiInsights,
  };
}
