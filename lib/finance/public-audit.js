import { Prisma } from "@prisma/client";
import { computePersonalInflationSnapshot } from "./inflation.js";
import { detectAnomaliesFromTransactions } from "./anomalies.js";
import { normalizeMerchant } from "../ingestion/fingerprint.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);
const TWELVE = new Decimal(12);

const KNOWN_SUBSCRIPTION_REGEX =
  /\b(netflix|spotify|prime|hotstar|jiohotstar|youtube|apple|icloud|google one|adobe|chatgpt|openai|notion|figma|linkedin|swiggy one|zomato gold|cult\.?fit|zerodha|smallcase|airtel|jiofiber|act fibernet|tataplay)\b/i;

const VARIABLE_PUBLIC_CATEGORIES = new Set([
  "groceries",
  "food",
  "shopping",
  "healthcare",
  "travel",
  "transportation",
  "gifts",
  "personal",
]);

function round2(decimalVal) {
  return Number(decimalVal.toFixed(2));
}

function toSafeDecimal(value) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num) || num <= 0) return ZERO;
  return new Decimal(num.toFixed(2));
}

/**
 * Pure in-memory statement audit for the unauthenticated /audit tool.
 * Computes personal CPI, idle cash loss, recurring subscription drag, and
 * stealth fee / duplicate debit anomalies using Decimal arithmetic without
 * persisting any rows.
 */
export function runPublicStatementAudit({
  rows = [],
  assumedCashBalance = 250000,
  headlineCpi = 5.5,
  referenceDate,
}) {
  const sanitizedRows = (Array.isArray(rows) ? rows : [])
    .map((row, idx) => {
      const amount = Number(row?.amount ?? 0);
      const parsedDate = new Date(row?.date);
      if (!Number.isFinite(amount) || amount <= 0 || Number.isNaN(parsedDate.getTime())) {
        return null;
      }

      return {
        id: `ephemeral-${idx + 1}`,
        accountId: "ephemeral-account",
        type: row?.type === "INCOME" ? "INCOME" : "EXPENSE",
        amount: round2(new Decimal(amount.toFixed(2))),
        date: parsedDate.toISOString(),
        merchantName: String(row?.merchantName || "").trim().slice(0, 95),
        description: String(row?.description || "").trim().slice(0, 240),
        category: String(row?.category || "other-expense").trim().toLowerCase(),
        isRecurring: Boolean(row?.isRecurring),
      };
    })
    .filter(Boolean);

  const safeCashDec = toSafeDecimal(assumedCashBalance);

  if (sanitizedRows.length === 0) {
    return {
      hasData: false,
      transactionCount: 0,
      summary: {
        totalInflow: 0,
        totalOutflow: 0,
        netCashflow: 0,
        assumedCashBalance: round2(safeCashDec),
      },
      inflation: {
        personalCpi: Number(Number(headlineCpi || 5.5).toFixed(2)),
        headlineCpi: Number(Number(headlineCpi || 5.5).toFixed(2)),
        inflationSpread: 0,
        monthlyCashDrag: 0,
        annualCashDrag: 0,
        netCashErosionRate: 0,
        assumedSavingsYield: 3.0,
        topCategories: [],
      },
      subscriptions: {
        count: 0,
        monthlyTotal: 0,
        annualTotal: 0,
        items: [],
      },
      anomalies: [],
      recoverableImpact: 0,
    };
  }

  let totalInflowDec = ZERO;
  let totalOutflowDec = ZERO;
  const merchantGroups = new Map();

  for (const row of sanitizedRows) {
    const amtDec = new Decimal(row.amount.toFixed(2));
    if (row.type === "INCOME") {
      totalInflowDec = totalInflowDec.plus(amtDec);
      continue;
    }

    totalOutflowDec = totalOutflowDec.plus(amtDec);
    const label = `${row.merchantName} ${row.description}`.trim();
    const mKey = normalizeMerchant(row.merchantName || row.description);
    if (mKey && mKey !== "unknown") {
      if (!merchantGroups.has(mKey)) merchantGroups.set(mKey, []);
      merchantGroups.get(mKey).push({ row, label, amtDec });
    }
  }

  // Flag likely subscriptions across distinct months or known subscription brands
  const subscriptionItems = [];
  let monthlySubscriptionsDec = ZERO;

  for (const [mKey, entries] of merchantGroups.entries()) {
    const distinctMonths = new Set(
      entries.map((e) => e.row.date.slice(0, 7))
    );
    const matchesKnownSub = entries.some((e) =>
      KNOWN_SUBSCRIPTION_REGEX.test(e.label)
    );
    const category = String(entries[0]?.row?.category || "other-expense");
    const isFixedCategory = !VARIABLE_PUBLIC_CATEGORIES.has(category);
    const isLikelyRecurring =
      entries.some((e) => e.row.isRecurring) ||
      matchesKnownSub ||
      (distinctMonths.size >= 2 && isFixedCategory);

    if (!isLikelyRecurring) continue;

    for (const e of entries) {
      e.row.isRecurring = true;
    }

    let sumDec = ZERO;
    let latestAmtDec = ZERO;
    for (const e of entries) {
      sumDec = sumDec.plus(e.amtDec);
      latestAmtDec = e.amtDec;
    }

    const monthlyEstimateDec =
      distinctMonths.size >= 2
        ? sumDec.div(distinctMonths.size)
        : latestAmtDec;

    monthlySubscriptionsDec = monthlySubscriptionsDec.plus(monthlyEstimateDec);

    subscriptionItems.push({
      merchant:
        entries[entries.length - 1].row.merchantName ||
        mKey.toUpperCase(),
      chargesCount: entries.length,
      latestAmount: round2(latestAmtDec),
      monthlyEstimate: round2(monthlyEstimateDec),
      annualEstimate: round2(monthlyEstimateDec.times(TWELVE)),
      category: entries[0].row.category,
    });
  }

  subscriptionItems.sort((a, b) => b.annualEstimate - a.annualEstimate);

  const latestTxnDate = sanitizedRows.reduce((max, r) => {
    const d = new Date(r.date);
    return d > max ? d : max;
  }, new Date(sanitizedRows[0].date));

  const snapshot = computePersonalInflationSnapshot({
    accounts: [{ type: "SAVINGS", balance: round2(safeCashDec) }],
    transactions: sanitizedRows,
    headlineCpi,
    referenceDate: referenceDate || latestTxnDate,
  });

  const anomalies = detectAnomaliesFromTransactions({
    userId: "public-ephemeral",
    transactions: sanitizedRows,
  });

  let recoverableDec = ZERO;
  for (const item of anomalies) {
    recoverableDec = recoverableDec.plus(
      new Decimal(Number(item.amountImpact || 0).toFixed(2))
    );
  }

  const netCashflowDec = totalInflowDec.minus(totalOutflowDec);

  return {
    hasData: true,
    transactionCount: sanitizedRows.length,
    summary: {
      totalInflow: round2(totalInflowDec),
      totalOutflow: round2(totalOutflowDec),
      netCashflow: round2(netCashflowDec),
      assumedCashBalance: round2(safeCashDec),
    },
    // Anonymized basket & CPI metrics safe for public Real CPI sharing card
    inflation: {
      personalCpi: snapshot.personalInflationRate,
      headlineCpi: snapshot.headlineCpi,
      inflationSpread: snapshot.inflationSpread,
      monthlyCashDrag: snapshot.monthlyPurchasingPowerLoss,
      annualCashDrag: snapshot.annualPurchasingPowerLoss,
      netCashErosionRate: snapshot.netCashErosionRate,
      assumedSavingsYield: snapshot.assumedSavingsYield,
      topCategories: (snapshot.basketBreakdown || []).slice(0, 4).map((b) => ({
        category: b.category,
        label: b.label,
        sharePercent: b.sharePercent,
        inflationRate: b.inflationRate,
      })),
    },
    subscriptions: {
      count: subscriptionItems.length,
      monthlyTotal: round2(monthlySubscriptionsDec),
      annualTotal: round2(monthlySubscriptionsDec.times(TWELVE)),
      items: subscriptionItems.slice(0, 12),
    },
    anomalies: anomalies.slice(0, 12).map((a) => ({
      type: a.type,
      severity: a.severity,
      title: a.title,
      summary: a.summary,
      amountImpact: a.amountImpact,
    })),
    recoverableImpact: round2(recoverableDec),
  };
}
