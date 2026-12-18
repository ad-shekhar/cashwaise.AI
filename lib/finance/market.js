import { Prisma } from "@prisma/client";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);
const ONE = new Decimal(1);
const HUNDRED = new Decimal(100);

export const TAX_SLABS = [0, 10, 20, 30];

export const MARKET_BENCHMARKS = [
  {
    id: "savings",
    name: "Savings Account",
    assetClass: "Cash",
    nominalYield: 3.0,
    taxTreatment: "SLAB",
    risk: "Zero",
    liquidity: "Instant",
    horizon: "0–3M",
  },
  {
    id: "tbills",
    name: "91D / 364D T-Bills",
    assetClass: "Sovereign Money Market",
    nominalYield: 6.75,
    taxTreatment: "SLAB",
    risk: "Sovereign",
    liquidity: "T+1 Day",
    horizon: "3–12M",
  },
  {
    id: "gsec",
    name: "10Y G-Sec Bonds",
    assetClass: "Sovereign Debt",
    nominalYield: 7.05,
    taxTreatment: "SLAB",
    risk: "Low",
    liquidity: "Exchange / RBI",
    horizon: "3–10Y",
  },
  {
    id: "arbitrage",
    name: "Arbitrage Funds",
    assetClass: "Tax-Efficient Hybrid",
    nominalYield: 7.45,
    taxTreatment: "EQUITY_LTCG",
    risk: "Low",
    liquidity: "T+1 Day",
    horizon: "3–12M+",
  },
  {
    id: "corporate-aaa",
    name: "AAA Corporate Bonds",
    assetClass: "Investment Grade Debt",
    nominalYield: 7.85,
    taxTreatment: "SLAB",
    risk: "Low-Mod",
    liquidity: "T+2 Days",
    horizon: "1–3Y",
  },
  {
    id: "gold-etf",
    name: "Gold ETFs / SGB",
    assetClass: "Inflation Hedge",
    nominalYield: 10.2,
    taxTreatment: "LTCG_12_5",
    risk: "Moderate",
    liquidity: "Exchange",
    horizon: "3–5Y",
  },
  {
    id: "nifty-index",
    name: "Nifty 50 / 500 Index",
    assetClass: "Core Equity",
    nominalYield: 12.8,
    taxTreatment: "EQUITY_LTCG",
    risk: "High",
    liquidity: "T+1 Day",
    horizon: "5Y+",
  },
];

function toDecimal(val) {
  if (val instanceof Decimal) return val;
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return ZERO;
  return new Decimal(num.toFixed(4));
}

function effectiveTaxRatePct(taxTreatment, marginalSlabPct) {
  const slab = Math.max(0, Math.min(45, Number(marginalSlabPct) || 0));
  if (taxTreatment === "EQUITY_LTCG" || taxTreatment === "LTCG_12_5") {
    return Math.min(slab, 12.5);
  }
  return slab;
}

/**
 * Exact Fisher equation after-tax, after-Personal-CPI real yield:
 * Real Yield = ((1 + nominalYield * (1 - taxRate)) / (1 + personalCPI)) - 1
 */
export function computeAfterTaxRealYield({
  nominalYieldPct,
  taxRatePct,
  personalCpiPct,
}) {
  const nominalDec = toDecimal(nominalYieldPct).div(HUNDRED);
  const taxDec = toDecimal(taxRatePct).div(HUNDRED);
  const cpiDec = toDecimal(personalCpiPct).div(HUNDRED);

  const postTaxDec = nominalDec.times(ONE.minus(taxDec));
  const denom = ONE.plus(cpiDec);

  const realDec = denom.greaterThan(ZERO)
    ? ONE.plus(postTaxDec).div(denom).minus(ONE)
    : postTaxDec;

  return {
    nominalYield: Number(nominalDec.times(HUNDRED).toFixed(2)),
    effectiveTaxRate: Number(taxDec.times(HUNDRED).toFixed(2)),
    postTaxYield: Number(postTaxDec.times(HUNDRED).toFixed(2)),
    realYield: Number(realDec.times(HUNDRED).toFixed(2)),
    beatsInflation: realDec.greaterThan(ZERO),
  };
}

export function evaluateMarketBenchmarks({
  personalInflationRate = 5.5,
  marginalTaxSlabPct = 30,
}) {
  return MARKET_BENCHMARKS.map((item) => {
    const effTax = effectiveTaxRatePct(item.taxTreatment, marginalTaxSlabPct);
    const calc = computeAfterTaxRealYield({
      nominalYieldPct: item.nominalYield,
      taxRatePct: effTax,
      personalCpiPct: personalInflationRate,
    });

    return {
      ...item,
      ...calc,
    };
  });
}

/**
 * Stress-tests the user's actual cash, Demat/investments, and monthly burn
 * against inflation shocks, equity drawdowns, and income pauses.
 */
export function computePortfolioStressTests({
  liquidCash = 0,
  investedAssets = 0,
  creditDebt = 0,
  monthlyBurn = 0,
  personalInflationRate = 5.5,
}) {
  const cashDec = toDecimal(Math.max(0, Number(liquidCash) || 0));
  const invDec = toDecimal(Math.max(0, Number(investedAssets) || 0));
  const debtDec = toDecimal(Math.max(0, Number(creditDebt) || 0));
  const burnDec = toDecimal(Math.max(0, Number(monthlyBurn) || 0));
  const cpiDec = toDecimal(personalInflationRate);

  const baselineNetWorth = cashDec.plus(invDec).minus(debtDec);

  // 1. +250 bps Inflation Shock
  const shockedCpi = cpiDec.plus(new Decimal("2.5"));
  const extraAnnualDrag = cashDec.times(new Decimal("2.5")).div(HUNDRED);

  // 2. -25% Equity / Demat Drawdown
  const equityHit = invDec.times(new Decimal("0.25"));
  const postDrawdownNetWorth = baselineNetWorth.minus(equityHit);

  // 3. 3-Month Income Pause
  const threeMonthBurn = burnDec.times(3);
  const cashAfterPause = cashDec.minus(threeMonthBurn);
  const pauseSurvivable = cashAfterPause.greaterThanOrEqualTo(ZERO);

  // 4. Stagflation (+200 bps CPI & -20% Equity)
  const stagflationEquityHit = invDec.times(new Decimal("0.20"));
  const stagflationDrag = cashDec.times(new Decimal("2.0")).div(HUNDRED);
  const stagflationNetWorth = baselineNetWorth
    .minus(stagflationEquityHit)
    .minus(stagflationDrag);

  return [
    {
      id: "inflation-shock",
      name: "CPI Spike (+250 bps)",
      shockDescription: `Personal CPI jumps from ${cpiDec.toFixed(1)}% to ${shockedCpi.toFixed(1)}% YoY`,
      impactAmount: Number(extraAnnualDrag.negated().toFixed(2)),
      stressedNetWorth: Number(baselineNetWorth.minus(extraAnnualDrag).toFixed(2)),
      status: extraAnnualDrag.greaterThan(new Decimal(10000)) ? "ELEVATED_DRAG" : "CONTAINED",
      takeaway: `Idle cash suffers an extra ${extraAnnualDrag.toFixed(0)}/yr real loss unless redeployed above ${shockedCpi.toFixed(1)}%.`,
    },
    {
      id: "equity-drawdown",
      name: "Equity Drawdown (-25%)",
      shockDescription: "Demat & mutual fund holdings correct by 25%",
      impactAmount: Number(equityHit.negated().toFixed(2)),
      stressedNetWorth: Number(postDrawdownNetWorth.toFixed(2)),
      status: pauseSurvivable ? "RESILIENT" : "LIQUIDITY_RISK",
      takeaway: pauseSurvivable
        ? "Liquid cash covers 3+ months of burn—no forced selling at market bottom."
        : "Low liquid buffer could force distressed asset liquidation during a drawdown.",
    },
    {
      id: "income-pause",
      name: "3-Month Income Freeze",
      shockDescription: "Zero salary/freelance inflow for 90 days at current burn",
      impactAmount: Number(threeMonthBurn.negated().toFixed(2)),
      stressedNetWorth: Number(baselineNetWorth.minus(threeMonthBurn).toFixed(2)),
      status: pauseSurvivable ? "SURVIVES" : "SHORTFALL",
      takeaway: pauseSurvivable
        ? `Cash buffer stays positive (${cashAfterPause.toFixed(0)} left) after 90 days.`
        : `Cash shortfall of ${cashAfterPause.abs().toFixed(0)} after 90 days; build emergency reserve.`,
    },
    {
      id: "stagflation",
      name: "Stagflation (+2% CPI, -20% Equity)",
      shockDescription: "Combined sticky inflation + broad market sell-off",
      impactAmount: Number(
        stagflationEquityHit.plus(stagflationDrag).negated().toFixed(2)
      ),
      stressedNetWorth: Number(stagflationNetWorth.toFixed(2)),
      status: pauseSurvivable && stagflationNetWorth.greaterThan(ZERO) ? "MODERATE" : "VULNERABLE",
      takeaway: "Pairing Sovereign Gold / Arbitrage Debt with Equity cushions stagflation shocks.",
    },
  ];
}

export function evaluateWealthAndMarketHealth({
  accounts = [],
  transactions = [],
  budget = null,
  personalInflationRate = 5.5,
  defaultTaxSlabPct = 30,
}) {
  const safeInflation = Number.isFinite(Number(personalInflationRate))
    ? Number(personalInflationRate)
    : 5.5;

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(now.getDate() - 30);

  const last30Txns = transactions.filter(
    (t) =>
      !Number.isNaN(new Date(t.date).getTime()) &&
      new Date(t.date) >= thirtyDaysAgo
  );

  let currentMonthExpensesDec = ZERO;
  for (const t of transactions) {
    if (
      t.type === "EXPENSE" &&
      !Number.isNaN(new Date(t.date).getTime()) &&
      new Date(t.date) >= startOfMonth
    ) {
      currentMonthExpensesDec = currentMonthExpensesDec.plus(toDecimal(t.amount));
    }
  }

  let monthlyIncomeDec = ZERO;
  let monthlyBurnDec = ZERO;
  for (const t of last30Txns) {
    const amt = toDecimal(t.amount);
    if (t.type === "INCOME") monthlyIncomeDec = monthlyIncomeDec.plus(amt);
    else if (t.type === "EXPENSE") monthlyBurnDec = monthlyBurnDec.plus(amt);
  }

  const savingsRate = monthlyIncomeDec.greaterThan(ZERO)
    ? Number(
        monthlyIncomeDec
          .minus(monthlyBurnDec)
          .div(monthlyIncomeDec)
          .times(HUNDRED)
          .toFixed(1)
      )
    : 0;

  let liquidCashDec = ZERO;
  let investedAssetsDec = ZERO;
  let creditDebtDec = ZERO;
  for (const a of accounts) {
    const bal = toDecimal(a.balance);
    if (a.type === "CURRENT" || a.type === "SAVINGS") {
      liquidCashDec = liquidCashDec.plus(bal);
    } else if (a.type === "DEMAT" || a.type === "INVESTMENT") {
      investedAssetsDec = investedAssetsDec.plus(bal);
    } else if (a.type === "CREDIT") {
      creditDebtDec = creditDebtDec.plus(bal);
    }
  }

  const positiveLiquidCash = liquidCashDec.greaterThan(ZERO) ? liquidCashDec : ZERO;
  const positiveInvestedAssets = investedAssetsDec.greaterThan(ZERO)
    ? investedAssetsDec
    : ZERO;
  const totalGrossAssets = positiveLiquidCash.plus(positiveInvestedAssets);

  const emergencyRunwayMonths = monthlyBurnDec.greaterThan(ZERO)
    ? Number(positiveLiquidCash.div(monthlyBurnDec).toFixed(1))
    : positiveLiquidCash.greaterThan(ZERO)
      ? 12
      : 0;

  const investedRatio = totalGrossAssets.greaterThan(ZERO)
    ? Number(positiveInvestedAssets.div(totalGrossAssets).times(HUNDRED).toFixed(1))
    : 0;

  const budgetCapDec = budget ? toDecimal(budget.amount) : ZERO;
  const budgetPercentUsed = budgetCapDec.greaterThan(ZERO)
    ? Number(currentMonthExpensesDec.div(budgetCapDec).times(HUNDRED).toFixed(1))
    : 0;

  let score = 40;
  if (savingsRate >= 25) score += 20;
  else if (savingsRate >= 10) score += 12;
  else if (savingsRate > 0) score += 5;

  if (emergencyRunwayMonths >= 6) score += 18;
  else if (emergencyRunwayMonths >= 3) score += 12;
  else if (emergencyRunwayMonths >= 1) score += 5;

  if (investedRatio >= 40) score += 12;
  else if (investedRatio >= 15) score += 7;

  if (budgetCapDec.greaterThan(ZERO) && budgetPercentUsed < 85) score += 10;
  else if (budgetCapDec.greaterThan(ZERO) && budgetPercentUsed < 100) score += 5;

  const healthScore = Math.min(100, Math.max(0, Math.round(score)));

  const benchmarksByTaxSlab = {};
  for (const slab of TAX_SLABS) {
    benchmarksByTaxSlab[slab] = evaluateMarketBenchmarks({
      personalInflationRate: safeInflation,
      marginalTaxSlabPct: slab,
    });
  }

  const benchmarks =
    benchmarksByTaxSlab[defaultTaxSlabPct] || benchmarksByTaxSlab[30];

  const stressTests = computePortfolioStressTests({
    liquidCash: Number(liquidCashDec.toFixed(2)),
    investedAssets: Number(investedAssetsDec.toFixed(2)),
    creditDebt: Number(creditDebtDec.toFixed(2)),
    monthlyBurn: Number(monthlyBurnDec.toFixed(2)),
    personalInflationRate: safeInflation,
  });

  return {
    monthlyIncome: Number(monthlyIncomeDec.toFixed(2)),
    monthlyBurn: Number(monthlyBurnDec.toFixed(2)),
    currentMonthExpenses: Number(currentMonthExpensesDec.toFixed(2)),
    savingsRate,
    emergencyRunwayMonths,
    investedRatio,
    budgetCap: Number(budgetCapDec.toFixed(2)),
    budgetPercentUsed,
    healthScore,
    benchmarks,
    benchmarksByTaxSlab,
    stressTests,
  };
}
