import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { db, serializeRecord, withDbRetry } from "@/lib/prisma";
import { computePersonalInflationSnapshot } from "@/lib/finance/inflation";
import { evaluateWealthAndMarketHealth } from "@/lib/finance/market";
import { askFinancialCopilot } from "@/lib/ai/gemini";
import { getMonthBounds } from "@/lib/format";

export async function POST(req) {
  try {
    const { user } = await requireAuthUser();
    const body = await req.json();
    const question = String(body?.question || "").trim();

    if (!question || question.length > 1000) {
      return NextResponse.json(
        { error: "Please provide a valid question under 1000 characters." },
        { status: 400 }
      );
    }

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
    return NextResponse.json(
      { error: error?.message || "Failed to generate AI response" },
      { status: 500 }
    );
  }
}
