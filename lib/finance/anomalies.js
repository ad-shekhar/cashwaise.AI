import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { normalizeMerchant } from "../ingestion/fingerprint.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);

const STEALTH_FEE_REGEX =
  /\b(convenience fee|late fee|sms charge|sms alert fee|penal|penalty|minimum balance|mab charge|forex markup|annual fee|surcharge|bounce charge|return charge|overlimit|service charge|interest charge)\b/i;

const VARIABLE_SPEND_CATEGORIES = new Set([
  "groceries",
  "food",
  "shopping",
  "healthcare",
  "travel",
  "transportation",
  "gifts",
  "personal",
]);

const KNOWN_SUBSCRIPTION_BRANDS_REGEX =
  /\b(netflix|spotify|prime|hotstar|jiohotstar|youtube|apple|icloud|google one|adobe|chatgpt|openai|notion|figma|linkedin|swiggy one|zomato gold|cult\.?fit|zerodha|smallcase|airtel|jiofiber|act fibernet|tataplay|broadband|electricity|rent)\b/i;

function makeAnomalyFingerprint({ userId, type, key }) {
  return crypto
    .createHash("sha256")
    .update(`${userId}|${type}|${key}`)
    .digest("hex");
}

/**
 * Deterministic financial anomaly detector.
 * Identifies:
 * 1. Subscription price hikes (>= 10% jump on recurring merchants)
 * 2. Duplicate UPI/card debits (same merchant + exact amount within 24h)
 * 3. Stealth bank/card fees & penalty surcharges
 */
export function detectAnomaliesFromTransactions({ userId, transactions = [] }) {
  if (!userId || !Array.isArray(transactions) || transactions.length === 0) {
    return [];
  }

  const expenses = transactions
    .filter(
      (t) =>
        t.type === "EXPENSE" && !Number.isNaN(new Date(t.date).getTime())
    )
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const anomalies = [];
  const seenFingerprints = new Set();

  const pushAnomaly = (item) => {
    if (seenFingerprints.has(item.fingerprint)) return;
    seenFingerprints.add(item.fingerprint);
    anomalies.push(item);
  };

  // 1. Stealth Bank / Card Fees
  for (const txn of expenses) {
    const label = `${txn.merchantName || ""} ${txn.description || ""}`.trim();
    if (STEALTH_FEE_REGEX.test(label) || txn.category === "bills") {
      const isStrongMatch = STEALTH_FEE_REGEX.test(label);
      if (!isStrongMatch) continue;

      const amtDec = new Decimal(txn.amount);
      if (amtDec.lessThanOrEqualTo(ZERO)) continue;

      const dateKey = new Date(txn.date).toISOString().slice(0, 10);
      const fp = makeAnomalyFingerprint({
        userId,
        type: "STEALTH_FEE",
        key: `${txn.id || dateKey}|${amtDec.toFixed(2)}|${normalizeMerchant(label)}`,
      });

      pushAnomaly({
        userId,
        accountId: txn.accountId || null,
        transactionId: txn.id || null,
        type: "STEALTH_FEE",
        severity: amtDec.greaterThanOrEqualTo(new Decimal("500"))
          ? "HIGH"
          : "MEDIUM",
        fingerprint: fp,
        title: `Stealth fee detected: ${txn.merchantName || "Bank/Card Fee"}`,
        summary: `${label.slice(0, 120)} charged ₹${amtDec.toFixed(2)} on ${dateKey}.`,
        amountImpact: Number(amtDec.toFixed(2)),
      });
    }
  }

  // 2. Duplicate Debits within 24 hours (same account, merchant, exact amount)
  for (let i = 0; i < expenses.length; i++) {
    const first = expenses[i];
    const firstMerchant = normalizeMerchant(
      first.merchantName || first.description
    );
    if (!firstMerchant || firstMerchant === "unknown") continue;

    const firstAmt = new Decimal(first.amount);
    const firstTime = new Date(first.date).getTime();

    for (let j = i + 1; j < expenses.length; j++) {
      const second = expenses[j];
      const secondTime = new Date(second.date).getTime();
      if (secondTime - firstTime > 24 * 60 * 60 * 1000) break;

      if (first.accountId !== second.accountId) continue;

      const secondAmt = new Decimal(second.amount);
      if (!firstAmt.equals(secondAmt)) continue;

      const secondMerchant = normalizeMerchant(
        second.merchantName || second.description
      );
      if (firstMerchant !== secondMerchant) continue;

      const dateKey = new Date(second.date).toISOString().slice(0, 10);
      const fp = makeAnomalyFingerprint({
        userId,
        type: "DUPLICATE_DEBIT",
        key: `${first.accountId}|${firstMerchant}|${firstAmt.toFixed(2)}|${dateKey}`,
      });

      pushAnomaly({
        userId,
        accountId: second.accountId || null,
        transactionId: second.id || null,
        type: "DUPLICATE_DEBIT",
        severity: "HIGH",
        fingerprint: fp,
        title: `Possible duplicate debit: ${second.merchantName || firstMerchant}`,
        summary: `Two identical charges of ₹${firstAmt.toFixed(2)} within 24 hours on ${dateKey}.`,
        amountImpact: Number(firstAmt.toFixed(2)),
      });
    }
  }

  // 3. Subscription / Recurring Merchant Price Hikes (>= 10% jump)
  const byMerchant = new Map();
  for (const txn of expenses) {
    const mKey = normalizeMerchant(txn.merchantName || txn.description);
    if (!mKey || mKey.length < 3) continue;
    if (!byMerchant.has(mKey)) byMerchant.set(mKey, []);
    byMerchant.get(mKey).push(txn);
  }

  for (const [mKey, list] of byMerchant.entries()) {
    if (list.length < 2) continue;

    // Avoid false positives on ordinary variable categories (groceries, dining, pharmacy, retail)
    // unless explicitly marked recurring or matching a known subscription/utility pattern.
    const distinctMonths = new Set(
      list.map((t) => new Date(t.date).toISOString().slice(0, 7))
    );
    const hasRecurring = list.some((t) => t.isRecurring);
    const matchesSubscriptionBrand = list.some((t) =>
      KNOWN_SUBSCRIPTION_BRANDS_REGEX.test(
        `${t.merchantName || ""} ${t.description || ""}`
      )
    );
    const primaryCategory = String(
      list[list.length - 1]?.category || "other-expense"
    ).toLowerCase();
    const isVariableCategory = VARIABLE_SPEND_CATEGORIES.has(primaryCategory);

    if (
      !hasRecurring &&
      (distinctMonths.size < 2 ||
        (isVariableCategory && !matchesSubscriptionBrand))
    ) {
      continue;
    }

    const latest = list[list.length - 1];
    const prior = list[list.length - 2];

    const latestAmt = new Decimal(latest.amount);
    const priorAmt = new Decimal(prior.amount);
    if (priorAmt.lessThanOrEqualTo(ZERO)) continue;

    const hikeRatio = latestAmt.minus(priorAmt).div(priorAmt);
    if (hikeRatio.greaterThanOrEqualTo(new Decimal("0.10"))) {
      const diff = latestAmt.minus(priorAmt);
      const pct = hikeRatio.times(100).toFixed(1);
      const monthKey = new Date(latest.date).toISOString().slice(0, 7);

      const fp = makeAnomalyFingerprint({
        userId,
        type: "SUBSCRIPTION_HIKE",
        key: `${mKey}|${monthKey}|${latestAmt.toFixed(2)}`,
      });

      pushAnomaly({
        userId,
        accountId: latest.accountId || null,
        transactionId: latest.id || null,
        type: "SUBSCRIPTION_HIKE",
        severity: hikeRatio.greaterThanOrEqualTo(new Decimal("0.25"))
          ? "HIGH"
          : "MEDIUM",
        fingerprint: fp,
        title: `Price hike on ${latest.merchantName || mKey} (+${pct}%)`,
        summary: `Charge rose from ₹${priorAmt.toFixed(2)} to ₹${latestAmt.toFixed(2)} (+₹${diff.toFixed(2)}/cycle).`,
        amountImpact: Number(diff.toFixed(2)),
      });
    }
  }

  return anomalies;
}
