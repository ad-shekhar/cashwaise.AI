import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db, withDbRetry } from "../../prisma.js";
import { computePersonalInflationSnapshot } from "../../finance/inflation.js";
import {
  computeAfterTaxRealYield,
  MARKET_BENCHMARKS,
} from "../../finance/market.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);
const HUNDRED = new Decimal(100);

export const simulateScenarioInputSchema = z.object({
  shiftIdleCashAmount: z.coerce.number().min(0).max(1000000000).default(0),
  targetInstrumentId: z
    .enum([
      "tbills",
      "gsec",
      "arbitrage",
      "corporate-aaa",
      "gold-etf",
      "nifty-index",
    ])
    .default("arbitrage"),
  categoryToTrim: z.string().trim().max(60).optional().default(""),
  trimPercent: z.coerce.number().min(0).max(100).default(15),
  taxSlabPct: z.coerce.number().min(0).max(45).default(30),
});

export async function simulateScenarioTool({ userId, args = {} }) {
  const input = simulateScenarioInputSchema.parse(args);
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const ninetyDaysAgo = new Date();
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

  const [user, accounts, transactions] = await Promise.all([
    withDbRetry(() =>
      db.user.findUnique({
        where: { id: userId },
        select: { inflationBenchmark: true, currency: true },
      })
    ),
    withDbRetry(() => db.account.findMany({ where: { userId } })),
    withDbRetry(() =>
      db.transaction.findMany({
        where: { userId, date: { gte: ninetyDaysAgo } },
      })
    ),
  ]);

  const inflation = computePersonalInflationSnapshot({
    accounts: accounts.map((a) => ({ ...a, balance: a.balance.toString() })),
    transactions: transactions.map((t) => ({
      ...t,
      amount: t.amount.toString(),
    })),
    headlineCpi: user?.inflationBenchmark ?? 5.5,
  });

  let monthlyBurnDec = ZERO;
  const recent30CatTotals = {};
  for (const t of transactions) {
    if (t.type === "EXPENSE" && new Date(t.date) >= thirtyDaysAgo) {
      const amt = new Decimal(t.amount);
      monthlyBurnDec = monthlyBurnDec.plus(amt);
      const cat = t.category || "other-expense";
      recent30CatTotals[cat] = (recent30CatTotals[cat] || ZERO).plus(amt);
    }
  }

  const positiveIdleCash = new Decimal(
    Math.max(0, inflation.idleCashBalance).toFixed(2)
  );
  const requestedShift = new Decimal(input.shiftIdleCashAmount.toFixed(2));
  const effectiveShift = requestedShift.greaterThan(positiveIdleCash)
    ? positiveIdleCash
    : requestedShift;

  const instrument =
    MARKET_BENCHMARKS.find((b) => b.id === input.targetInstrumentId) ||
    MARKET_BENCHMARKS.find((b) => b.id === "arbitrage");

  const savingsTax = input.taxSlabPct;
  const targetTax =
    instrument.taxTreatment === "EQUITY_LTCG" ||
    instrument.taxTreatment === "LTCG_12_5"
      ? Math.min(input.taxSlabPct, 12.5)
      : input.taxSlabPct;

  const savingsYield = computeAfterTaxRealYield({
    nominalYieldPct: 3.0,
    taxRatePct: savingsTax,
    personalCpiPct: inflation.personalInflationRate,
  });

  const targetYield = computeAfterTaxRealYield({
    nominalYieldPct: instrument.nominalYield,
    taxRatePct: targetTax,
    personalCpiPct: inflation.personalInflationRate,
  });

  const postTaxYieldGainPct = new Decimal(
    String(targetYield.postTaxYield - savingsYield.postTaxYield)
  );
  const annualNetIncomeGain = effectiveShift
    .times(postTaxYieldGainPct)
    .div(HUNDRED);
  const remainingCash = positiveIdleCash.minus(effectiveShift);
  const runwayAfterShiftMonths = monthlyBurnDec.greaterThan(ZERO)
    ? Number(remainingCash.div(monthlyBurnDec).toFixed(1))
    : remainingCash.greaterThan(ZERO)
      ? 12
      : 0;

  let categoryTrimResult = null;
  const targetCat = input.categoryToTrim
    ? input.categoryToTrim.toLowerCase()
    : Object.entries(recent30CatTotals).sort((a, b) =>
        b[1].minus(a[1]).toNumber()
      )[0]?.[0];

  if (targetCat && recent30CatTotals[targetCat]) {
    const catSpend = recent30CatTotals[targetCat];
    const monthlySaved = catSpend
      .times(new Decimal(String(input.trimPercent)))
      .div(HUNDRED);
    categoryTrimResult = {
      category: targetCat,
      currentMonthlySpend: Number(catSpend.toFixed(2)),
      trimPercent: input.trimPercent,
      monthlySavingsBoost: Number(monthlySaved.toFixed(2)),
      annualSavingsBoost: Number(monthlySaved.times(12).toFixed(2)),
    };
  }

  return {
    currency: user?.currency || "INR",
    personalInflationRate: inflation.personalInflationRate,
    taxSlabPct: input.taxSlabPct,
    cashDeploymentSimulation: {
      requestedShift: Number(requestedShift.toFixed(2)),
      feasibleShift: Number(effectiveShift.toFixed(2)),
      targetInstrument: instrument.name,
      targetNominalYield: targetYield.nominalYield,
      targetPostTaxYield: targetYield.postTaxYield,
      targetRealYield: targetYield.realYield,
      annualPostTaxGainOverSavings: Number(annualNetIncomeGain.toFixed(2)),
      remainingIdleCash: Number(remainingCash.toFixed(2)),
      runwayAfterShiftMonths,
      emergencyBufferWarning:
        monthlyBurnDec.greaterThan(ZERO) && runwayAfterShiftMonths < 3,
    },
    categoryTrimSimulation: categoryTrimResult,
  };
}
