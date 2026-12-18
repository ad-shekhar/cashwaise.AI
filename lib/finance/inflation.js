import { Prisma } from "@prisma/client";

const Decimal = Prisma.Decimal;

/**
 * Category-level annualized CPI inflation benchmarks (% YoY) reflecting typical
 * household cost-of-living drift across essential & discretionary baskets.
 */
export const CATEGORY_INFLATION_RATES = {
  housing: 5.4,
  groceries: 7.4,
  food: 6.9,
  utilities: 6.2,
  transportation: 5.9,
  healthcare: 8.8,
  education: 7.8,
  insurance: 7.1,
  travel: 6.5,
  shopping: 4.5,
  entertainment: 4.8,
  personal: 5.5,
  bills: 5.0,
  gifts: 4.2,
  "other-expense": 5.5,
};

export const CATEGORY_ATTRIBUTE_LABELS = {
  housing: "Rent & Housing",
  food: "Dining & Delivery",
  groceries: "Groceries & Staples",
  travel: "Travel & Commute",
  transportation: "Fuel & Transit",
  utilities: "Bills & Subscriptions",
  entertainment: "Media & Subscriptions",
  healthcare: "Healthcare & Pharma",
  education: "Education & Upskilling",
  insurance: "Insurance Premiums",
  shopping: "Retail & Lifestyle",
};

const ASSUMED_SAVINGS_YIELD = new Decimal("3.0");
const ZERO = new Decimal(0);
const HUNDRED = new Decimal(100);

function toDecimal(val) {
  if (val instanceof Decimal) return val;
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return ZERO;
  return new Decimal(num.toFixed(2));
}

function computeWindowCpi({
  expenses = [],
  windowDays,
  minHistoryDays,
  historyDays,
  safeHeadline,
  now,
}) {
  const cutoff = new Date(now);
  cutoff.setDate(now.getDate() - windowDays);

  const windowExpenses = expenses.filter((t) => new Date(t.date) >= cutoff);

  const totalsByCategory = {};
  let totalSpend = ZERO;
  let recurringSpend = ZERO;
  let recurringWeightedSum = ZERO;

  for (const txn of windowExpenses) {
    const amt = toDecimal(txn.amount);
    if (amt.lessThanOrEqualTo(ZERO)) continue;

    const cat = txn.category || "other-expense";
    totalsByCategory[cat] = (totalsByCategory[cat] || ZERO).plus(amt);
    totalSpend = totalSpend.plus(amt);

    if (txn.isRecurring) {
      recurringSpend = recurringSpend.plus(amt);
      const rateDec = new Decimal(
        String(CATEGORY_INFLATION_RATES[cat] ?? safeHeadline)
      );
      recurringWeightedSum = recurringWeightedSum.plus(amt.times(rateDec));
    }
  }

  let weightedSum = ZERO;
  const breakdown = Object.entries(totalsByCategory)
    .map(([category, amtDec]) => {
      const weight = totalSpend.greaterThan(ZERO)
        ? amtDec.div(totalSpend)
        : ZERO;
      const rateDec = new Decimal(
        String(CATEGORY_INFLATION_RATES[category] ?? safeHeadline)
      );
      const contribution = weight.times(rateDec);
      weightedSum = weightedSum.plus(contribution);

      return {
        category,
        label: CATEGORY_ATTRIBUTE_LABELS[category] || category,
        amount: Number(amtDec.toFixed(2)),
        sharePercent: Number(weight.times(HUNDRED).toFixed(1)),
        inflationRate: Number(rateDec.toFixed(2)),
        weightedContribution: Number(contribution.toFixed(2)),
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const hasData = totalSpend.greaterThan(ZERO);
  const personalCpi = hasData
    ? Number(weightedSum.toFixed(2))
    : Number(safeHeadline.toFixed(2));

  const windowStatus =
    hasData && historyDays >= minHistoryDays
      ? "SUFFICIENT"
      : "INSUFFICIENT_HISTORY";

  const recurringSharePercent =
    hasData && recurringSpend.greaterThan(ZERO)
      ? Number(recurringSpend.div(totalSpend).times(HUNDRED).toFixed(1))
      : 0;

  const recurringInflationRate = recurringSpend.greaterThan(ZERO)
    ? Number(recurringWeightedSum.div(recurringSpend).toFixed(2))
    : personalCpi;

  return {
    windowDays,
    personalCpi,
    totalSpend: Number(totalSpend.toFixed(2)),
    historyStatus: windowStatus,
    breakdown,
    recurringAttribution: {
      spend: Number(recurringSpend.toFixed(2)),
      sharePercent: recurringSharePercent,
      inflationRate: recurringInflationRate,
    },
  };
}

/**
 * Pure Decimal Personal CPI & Silent Cash-Drag Engine v2.
 * Computes rolling 3M, 6M, and YoY basket-weighted inflation plus exact
 * purchasing power erosion on idle bank cash.
 */
export function computePersonalInflationSnapshot({
  accounts = [],
  transactions = [],
  headlineCpi = 5.5,
  referenceDate = new Date(),
}) {
  const safeHeadlineNum = Number.isFinite(Number(headlineCpi))
    ? Number(headlineCpi)
    : 5.5;
  const safeHeadlineDec = new Decimal(safeHeadlineNum.toFixed(2));

  const now = new Date(referenceDate);
  const validTxns = transactions.filter(
    (t) => !Number.isNaN(new Date(t.date).getTime())
  );

  const sortedDates = validTxns
    .map((t) => new Date(t.date))
    .sort((a, b) => a - b);

  const historyDays =
    sortedDates.length >= 2
      ? Math.max(0, Math.round((now.getTime() - sortedDates[0].getTime()) / 86400000))
      : 0;

  // Exclude business-tagged expenses so Freelancer/Creator burn never distorts Personal CPI
  const allExpenses = validTxns.filter(
    (t) => t.type === "EXPENSE" && !t.isBusiness
  );

  const win3m = computeWindowCpi({
    expenses: allExpenses,
    windowDays: 90,
    minHistoryDays: 60,
    historyDays,
    safeHeadline: safeHeadlineNum,
    now,
  });

  const win6m = computeWindowCpi({
    expenses: allExpenses,
    windowDays: 180,
    minHistoryDays: 120,
    historyDays,
    safeHeadline: safeHeadlineNum,
    now,
  });

  const winYoy = computeWindowCpi({
    expenses: allExpenses,
    windowDays: 365,
    minHistoryDays: 240,
    historyDays,
    safeHeadline: safeHeadlineNum,
    now,
  });

  const personalInflationRate = win3m.personalCpi;
  const personalInflationDec = new Decimal(personalInflationRate.toFixed(2));

  // Exact Decimal account rollups
  let idleCashDec = ZERO;
  let investedDec = ZERO;
  let creditDec = ZERO;

  for (const acc of accounts) {
    const bal = toDecimal(acc.balance);
    if (acc.type === "CURRENT" || acc.type === "SAVINGS") {
      idleCashDec = idleCashDec.plus(bal);
    } else if (acc.type === "DEMAT" || acc.type === "INVESTMENT") {
      investedDec = investedDec.plus(bal);
    } else if (acc.type === "CREDIT") {
      creditDec = creditDec.plus(bal);
    }
  }

  const totalNetWorthDec = idleCashDec.plus(investedDec).minus(creditDec);
  const positiveIdleCashDec = idleCashDec.greaterThan(ZERO) ? idleCashDec : ZERO;

  const rawErosionRate = personalInflationDec.minus(ASSUMED_SAVINGS_YIELD);
  const netCashErosionRateDec = rawErosionRate.greaterThan(ZERO)
    ? rawErosionRate
    : ZERO;

  const annualCashDragDec = positiveIdleCashDec
    .times(netCashErosionRateDec)
    .div(HUNDRED);
  const monthlyCashDragDec = annualCashDragDec.div(12);
  const dailyCashDragDec = annualCashDragDec.div(365);

  const inflationSpread = Number(
    personalInflationDec.minus(safeHeadlineDec).toFixed(2)
  );

  // 10-year purchasing power simulation
  const baseCapital = Math.max(Number(positiveIdleCashDec.toFixed(2)), 100000);
  const projection = Array.from({ length: 11 }, (_, year) => {
    const infFactor = Math.pow(1 + personalInflationRate / 100, year);
    return {
      year: `Yr ${year}`,
      idleCashReal: Math.round(baseCapital / infFactor),
      savingsAccountReal: Math.round(
        (baseCapital * Math.pow(1 + 0.035, year)) / infFactor
      ),
      balancedDebtGoldReal: Math.round(
        (baseCapital * Math.pow(1 + 0.085, year)) / infFactor
      ),
      equityIndexReal: Math.round(
        (baseCapital * Math.pow(1 + 0.125, year)) / infFactor
      ),
    };
  });

  return {
    personalInflationRate,
    headlineCpi: Number(safeHeadlineDec.toFixed(2)),
    inflationSpread,
    historyStatus: win3m.historyStatus,
    historyDays,
    windows: {
      "3M": win3m,
      "6M": win6m,
      YOY: winYoy,
    },
    recurringAttribution: win3m.recurringAttribution,
    idleCashBalance: Number(idleCashDec.toFixed(2)),
    investedBalance: Number(investedDec.toFixed(2)),
    totalNetWorth: Number(totalNetWorthDec.toFixed(2)),
    annualPurchasingPowerLoss: Number(annualCashDragDec.toFixed(2)),
    monthlyPurchasingPowerLoss: Number(monthlyCashDragDec.toFixed(2)),
    dailyCashDrag: Number(dailyCashDragDec.toFixed(2)),
    netCashErosionRate: Number(netCashErosionRateDec.toFixed(2)),
    assumedSavingsYield: Number(ASSUMED_SAVINGS_YIELD.toFixed(2)),
    basketBreakdown: win3m.breakdown,
    topCategory: win3m.breakdown[0] || null,
    projection,
    baseCapital,
  };
}
