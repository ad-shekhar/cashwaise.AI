import { Prisma } from "@prisma/client";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);
const HUNDRED = new Decimal(100);
const GST_THRESHOLD = new Decimal("2000000"); // ₹20L threshold for Indian services
const GST_RATE = new Decimal("0.18");
const TDS_194J_RATE = new Decimal("0.10");

function round2(dec) {
  return Number(dec.toFixed(2));
}

function toSafeDecimal(val) {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num) || num <= 0) return ZERO;
  return new Decimal(num.toFixed(2));
}

/**
 * Computes progressive directional Indian New Tax Regime liability (FY25-26/26-27
 * simplified slabs) purely using Decimal arithmetic.
 */
function estimateNewRegimeIncomeTax(taxableIncomeDec) {
  if (taxableIncomeDec.lessThanOrEqualTo(new Decimal("700000"))) {
    return ZERO; // Sec 87A rebate zone
  }

  const slabs = [
    { limit: new Decimal("400000"), rate: new Decimal("0") },
    { limit: new Decimal("800000"), rate: new Decimal("0.05") },
    { limit: new Decimal("1200000"), rate: new Decimal("0.10") },
    { limit: new Decimal("1600000"), rate: new Decimal("0.15") },
    { limit: new Decimal("2000000"), rate: new Decimal("0.20") },
    { limit: new Decimal("2400000"), rate: new Decimal("0.25") },
    { limit: null, rate: new Decimal("0.30") },
  ];

  let prevCap = ZERO;
  let tax = ZERO;

  for (const slab of slabs) {
    if (taxableIncomeDec.lessThanOrEqualTo(prevCap)) break;
    const slice = slab.limit
      ? Decimal.min(taxableIncomeDec, slab.limit).minus(prevCap)
      : taxableIncomeDec.minus(prevCap);
    if (slice.greaterThan(ZERO)) {
      tax = tax.plus(slice.times(slab.rate));
    }
    if (!slab.limit) break;
    prevCap = slab.limit;
  }

  // 4% Health & Education Cess
  return tax.times(new Decimal("1.04"));
}

/**
 * Pure Decimal Freelancer / Creator advance-tax, GST, and TDS reserve estimator.
 * Clearly labeled as a directional planning estimate, not formal tax advice.
 */
export function estimateFreelancerTaxes({
  transactions = [],
  usePresumptive44Ada = true,
  gstRegistered = false,
}) {
  const businessTxns = (Array.isArray(transactions) ? transactions : []).filter(
    (t) => Boolean(t?.isBusiness)
  );

  let grossReceiptsDec = ZERO;
  let businessExpensesDec = ZERO;

  for (const txn of businessTxns) {
    const amt = toSafeDecimal(txn.amount);
    if (amt.lessThanOrEqualTo(ZERO)) continue;
    if (txn.type === "INCOME") grossReceiptsDec = grossReceiptsDec.plus(amt);
    else if (txn.type === "EXPENSE") {
      businessExpensesDec = businessExpensesDec.plus(amt);
    }
  }

  const netProfitDec = grossReceiptsDec.minus(businessExpensesDec);
  const positiveProfitDec = netProfitDec.greaterThan(ZERO) ? netProfitDec : ZERO;

  // Section 44ADA allows 50% presumptive profit for eligible professionals up to ₹75L
  const canUse44Ada =
    usePresumptive44Ada &&
    grossReceiptsDec.lessThanOrEqualTo(new Decimal("7500000"));
  const presumptiveIncomeDec = grossReceiptsDec.times(new Decimal("0.50"));

  const taxableBaseDec = canUse44Ada
    ? Decimal.max(ZERO, Decimal.min(presumptiveIncomeDec, positiveProfitDec.greaterThan(ZERO) ? positiveProfitDec : presumptiveIncomeDec))
    : positiveProfitDec;

  const estimatedAnnualTaxDec = estimateNewRegimeIncomeTax(taxableBaseDec);
  const quarterlyAdvanceTaxDec = estimatedAnnualTaxDec.div(4);

  const gstApplicable =
    gstRegistered || grossReceiptsDec.greaterThanOrEqualTo(GST_THRESHOLD);
  const approachingGstThreshold =
    !gstRegistered &&
    grossReceiptsDec.greaterThanOrEqualTo(new Decimal("1800000")) &&
    grossReceiptsDec.lessThan(GST_THRESHOLD);

  const estimatedGstReserveDec = gstApplicable
    ? grossReceiptsDec.times(GST_RATE)
    : ZERO;

  const estimatedTds194JDec = grossReceiptsDec.times(TDS_194J_RATE);
  const totalRecommendedReserveDec = estimatedAnnualTaxDec.plus(
    estimatedGstReserveDec
  );

  const effectiveReservePct = grossReceiptsDec.greaterThan(ZERO)
    ? Number(totalRecommendedReserveDec.div(grossReceiptsDec).times(HUNDRED).toFixed(1))
    : 0;

  return {
    isEstimateOnly: true,
    disclaimer:
      "Directional tax planning estimate for Indian freelancers/creators—consult a CA before filing.",
    businessTxnCount: businessTxns.length,
    grossReceipts: round2(grossReceiptsDec),
    businessExpenses: round2(businessExpensesDec),
    netBusinessProfit: round2(netProfitDec),
    presumptive44AdaApplied: canUse44Ada && grossReceiptsDec.greaterThan(ZERO),
    estimatedTaxableBase: round2(taxableBaseDec),
    estimatedAnnualIncomeTax: round2(estimatedAnnualTaxDec),
    quarterlyAdvanceTax: round2(quarterlyAdvanceTaxDec),
    gstThresholdAlert: approachingGstThreshold || gstApplicable,
    gstReserve: round2(estimatedGstReserveDec),
    estimatedTds194J: round2(estimatedTds194JDec),
    totalTaxAndGstReserve: round2(totalRecommendedReserveDec),
    effectiveReservePercent: effectiveReservePct,
  };
}
