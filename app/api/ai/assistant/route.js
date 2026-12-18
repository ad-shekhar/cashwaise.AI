import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/arcjet";
import { db, serializeRecord, withDbRetry } from "@/lib/prisma";
import { computePersonalInflationSnapshot } from "@/lib/finance/inflation";
import { evaluateWealthAndMarketHealth } from "@/lib/finance/market";
import { askFinancialCopilot } from "@/lib/ai/gemini";
import { getMonthBounds } from "@/lib/format";
import { assistantQuestionSchema } from "@/app/lib/schema";

export async function POST(req) {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    await enforceRateLimit(req, clerkUserId, 1);

    const body = await req.json();
    const parsedBody = assistantQuestionSchema.safeParse(body);
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: parsedBody.error.errors[0]?.message || "Invalid question." },
        { status: 400 }
      );
    }

    const { question } = parsedBody.data;

    const [accountsRaw, transactionsRaw, budgetRaw] = await Promise.all([
      withDbRetry(() => db.account.findMany({ where: { userId: user.id } })),
      withDbRetry(() =>
        db.transaction.findMany({
          where: { userId: user.id },
          orderBy: { date: "desc" },
          take: 250,
        })
      ),
      withDbRetry(() => db.budget.findUnique({ where: { userId: user.id } })),
    ]);

    const accounts = accountsRaw.map(serializeRecord);
    const transactions = transactionsRaw.map(serializeRecord);
    const budget = budgetRaw ? serializeRecord(budgetRaw) : null;

    const inflation = computePersonalInflationSnapshot({
      accounts,
      transactions,
      headlineCpi: user.inflationBenchmark || 5.5,
    });

    const market = evaluateWealthAndMarketHealth({
      accounts,
      transactions,
      budget,
      personalInflationRate: inflation.personalInflationRate,
    });

    const now = new Date();
    const { endOfMonth } = getMonthBounds(now);
    const dayOfMonth = Math.max(1, now.getDate());
    const daysRemaining = Math.max(1, endOfMonth.getDate() - dayOfMonth);
    const projectedMonthEndSpend =
      (market.currentMonthExpenses / dayOfMonth) * endOfMonth.getDate();
    const remainingBudget = Math.max(
      0,
      market.budgetCap - market.currentMonthExpenses
    );

    const context = {
      currency: user.currency || "INR",
      accountCount: accounts.length,
      totalBalance: inflation.totalNetWorth,
      idleCashBalance: inflation.idleCashBalance,
      investedBalance: inflation.investedBalance,
      monthlyIncome: market.monthlyIncome,
      monthlyBurn: market.monthlyBurn,
      monthlySpend: market.currentMonthExpenses,
      savingsRate: market.savingsRate,
      emergencyRunwayMonths: market.emergencyRunwayMonths,
      personalInflationRate: inflation.personalInflationRate,
      headlineCpi: inflation.headlineCpi,
      annualPurchasingPowerLoss: inflation.annualPurchasingPowerLoss,
      budgetCap: market.budgetCap,
      budgetPercentUsed: market.budgetPercentUsed,
      projectedMonthEndSpend: Number(projectedMonthEndSpend.toFixed(0)),
      dailySafeAllowance: Number((remainingBudget / daysRemaining).toFixed(0)),
      healthScore: market.healthScore,
      historyStatus: inflation.historyStatus,
      topCategory: inflation.topCategory
        ? {
            name: inflation.topCategory.category,
            amount: inflation.topCategory.amount,
            inflationRate: inflation.topCategory.inflationRate,
          }
        : null,
    };

    const result = await askFinancialCopilot({ question, context });

    return NextResponse.json({
      success: true,
      reply: result.reply,
      source: result.source,
      modelUsed: result.modelUsed,
    });
  } catch (error) {
    console.error("[AI Assistant API] Error:", error?.message);
    const status = /unauthorized/i.test(error?.message || "")
      ? 401
      : /too many requests/i.test(error?.message || "")
        ? 429
        : 500;
    return NextResponse.json(
      { error: error?.message || "Failed to generate AI response" },
      { status }
    );
  }
}
