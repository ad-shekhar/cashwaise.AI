export const MARKET_BENCHMARKS = [
  {
    id: "savings",
    name: "Savings Account",
    assetClass: "Cash",
    nominalYield: 3.0,
    risk: "Zero",
    liquidity: "Instant",
    horizon: "0–3M",
  },
  {
    id: "liquid-tbill",
    name: "Liquid Funds & T-Bills",
    assetClass: "Fixed Income",
    nominalYield: 6.75,
    risk: "Low",
    liquidity: "T+1 Day",
    horizon: "3–12M",
  },
  {
    id: "corp-bonds",
    name: "Short-Term AAA Bonds",
    assetClass: "Debt",
    nominalYield: 7.6,
    risk: "Low-Mod",
    liquidity: "T+2 Days",
    horizon: "1–3Y",
  },
  {
    id: "gold-sgb",
    name: "Gold / Sovereign Gold",
    assetClass: "Inflation Hedge",
    nominalYield: 10.2,
    risk: "Moderate",
    liquidity: "Exchange",
    horizon: "3–5Y",
  },
  {
    id: "index-equity",
    name: "Nifty 50 / Broad Index",
    assetClass: "Equity",
    nominalYield: 12.8,
    risk: "High",
    liquidity: "T+1 Day",
    horizon: "5Y+",
  },
  {
    id: "flexi-growth",
    name: "Flexi-Cap / Mid-Cap SIP",
    assetClass: "Growth Equity",
    nominalYield: 14.2,
    risk: "High",
    liquidity: "T+2 Days",
    horizon: "7Y+",
  },
];

export function evaluateWealthAndMarketHealth({
  accounts = [],
  transactions = [],
  budget = null,
  personalInflationRate = 5.5,
}) {
  const safeInflation = Number.isFinite(Number(personalInflationRate))
    ? Number(personalInflationRate)
    : 5.5;

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(now.getDate() - 30);

  const last30Txns = transactions.filter(
    (t) => !Number.isNaN(new Date(t.date).getTime()) && new Date(t.date) >= thirtyDaysAgo
  );
  const currentMonthExpenses = transactions
    .filter(
      (t) =>
        t.type === "EXPENSE" &&
        !Number.isNaN(new Date(t.date).getTime()) &&
        new Date(t.date) >= startOfMonth
    )
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const monthlyIncome = last30Txns
    .filter((t) => t.type === "INCOME")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const monthlyBurn = last30Txns
    .filter((t) => t.type === "EXPENSE")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const savingsRate =
    monthlyIncome > 0
      ? Number((((monthlyIncome - monthlyBurn) / monthlyIncome) * 100).toFixed(1))
      : 0;

  const liquidCash = accounts
    .filter((a) => a.type === "CURRENT" || a.type === "SAVINGS")
    .reduce((sum, a) => sum + Number(a.balance || 0), 0);

  const investedAssets = accounts
    .filter((a) => a.type === "DEMAT" || a.type === "INVESTMENT")
    .reduce((sum, a) => sum + Number(a.balance || 0), 0);

  const positiveLiquidCash = Math.max(0, liquidCash);
  const positiveInvestedAssets = Math.max(0, investedAssets);
  const totalGrossAssets = positiveLiquidCash + positiveInvestedAssets;

  const emergencyRunwayMonths =
    monthlyBurn > 0
      ? Number((positiveLiquidCash / monthlyBurn).toFixed(1))
      : positiveLiquidCash > 0
        ? 12
        : 0;

  const investedRatio =
    totalGrossAssets > 0
      ? Number(((positiveInvestedAssets / totalGrossAssets) * 100).toFixed(1))
      : 0;

  const budgetCap = budget ? Number(budget.amount || 0) : 0;
  const budgetPercentUsed =
    budgetCap > 0 ? (currentMonthExpenses / budgetCap) * 100 : 0;

  // Composite Wealth Health Score (0-100)
  let score = 40;
  if (savingsRate >= 25) score += 20;
  else if (savingsRate >= 10) score += 12;
  else if (savingsRate > 0) score += 5;

  if (emergencyRunwayMonths >= 6) score += 18;
  else if (emergencyRunwayMonths >= 3) score += 12;
  else if (emergencyRunwayMonths >= 1) score += 5;

  if (investedRatio >= 40) score += 12;
  else if (investedRatio >= 15) score += 7;

  if (budgetCap > 0 && budgetPercentUsed < 85) score += 10;
  else if (budgetCap > 0 && budgetPercentUsed < 100) score += 5;

  const healthScore = Math.min(100, Math.max(0, Math.round(score)));

  const benchmarks = MARKET_BENCHMARKS.map((item) => {
    const realYield = Number((item.nominalYield - safeInflation).toFixed(2));
    return {
      ...item,
      realYield,
      beatsInflation: realYield > 0,
    };
  });

  return {
    monthlyIncome: Number(monthlyIncome.toFixed(2)),
    monthlyBurn: Number(monthlyBurn.toFixed(2)),
    currentMonthExpenses: Number(currentMonthExpenses.toFixed(2)),
    savingsRate,
    emergencyRunwayMonths,
    investedRatio,
    budgetCap,
    budgetPercentUsed: Number(budgetPercentUsed.toFixed(1)),
    healthScore,
    benchmarks,
  };
}
