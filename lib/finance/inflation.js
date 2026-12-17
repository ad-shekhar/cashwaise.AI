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

const ASSUMED_SAVINGS_YIELD = 3.0; // Typical bank savings interest %

export function computePersonalInflationSnapshot({
  accounts = [],
  transactions = [],
  headlineCpi = 5.5,
}) {
  const now = new Date();
  const ninetyDaysAgo = new Date(now);
  ninetyDaysAgo.setDate(now.getDate() - 90);

  const recentExpenses = transactions.filter(
    (t) => t.type === "EXPENSE" && new Date(t.date) >= ninetyDaysAgo
  );

  const categoryTotals = recentExpenses.reduce((acc, txn) => {
    const cat = txn.category || "other-expense";
    acc[cat] = (acc[cat] || 0) + Number(txn.amount || 0);
    return acc;
  }, {});

  const totalRecentExpense = Object.values(categoryTotals).reduce(
    (sum, v) => sum + v,
    0
  );

  let weightedInflation = 0;
  const basketBreakdown = Object.entries(categoryTotals)
    .map(([category, amount]) => {
      const weight = totalRecentExpense > 0 ? amount / totalRecentExpense : 0;
      const rate = CATEGORY_INFLATION_RATES[category] ?? headlineCpi;
      weightedInflation += weight * rate;
      return {
        category,
        amount: Number(amount.toFixed(2)),
        sharePercent: Number((weight * 100).toFixed(1)),
        inflationRate: rate,
        weightedContribution: Number((weight * rate).toFixed(2)),
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const personalInflationRate =
    totalRecentExpense > 0
      ? Number(weightedInflation.toFixed(2))
      : Number(headlineCpi.toFixed(2));

  const idleCashBalance = accounts
    .filter((a) => a.type === "CURRENT" || a.type === "SAVINGS")
    .reduce((sum, a) => sum + Number(a.balance || 0), 0);

  const investedBalance = accounts
    .filter((a) => a.type === "DEMAT" || a.type === "INVESTMENT")
    .reduce((sum, a) => sum + Number(a.balance || 0), 0);

  const creditBalance = accounts
    .filter((a) => a.type === "CREDIT")
    .reduce((sum, a) => sum + Number(a.balance || 0), 0);

  const totalNetWorth = idleCashBalance + investedBalance - creditBalance;

  // Real drag on idle cash = (Personal CPI - Savings Yield)
  const netCashErosionRate = Math.max(
    0,
    personalInflationRate - ASSUMED_SAVINGS_YIELD
  );
  const annualPurchasingPowerLoss = Number(
    ((idleCashBalance * netCashErosionRate) / 100).toFixed(2)
  );
  const monthlyPurchasingPowerLoss = Number(
    (annualPurchasingPowerLoss / 12).toFixed(2)
  );

  // 10-year purchasing power simulation on idle cash
  const baseCapital = Math.max(idleCashBalance, 100000);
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
    headlineCpi: Number(headlineCpi.toFixed(2)),
    inflationSpread: Number((personalInflationRate - headlineCpi).toFixed(2)),
    idleCashBalance: Number(idleCashBalance.toFixed(2)),
    investedBalance: Number(investedBalance.toFixed(2)),
    totalNetWorth: Number(totalNetWorth.toFixed(2)),
    annualPurchasingPowerLoss,
    monthlyPurchasingPowerLoss,
    netCashErosionRate: Number(netCashErosionRate.toFixed(2)),
    basketBreakdown,
    topCategory: basketBreakdown[0] || null,
    projection,
    baseCapital,
  };
}
