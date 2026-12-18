import crypto from "node:crypto";

export function normalizeMerchant(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Generates a deterministic SHA-256 fingerprint for idempotent bulk statement
 * and email-webhook transaction ingestion.
 */
export function computeTransactionFingerprint({
  userId,
  accountId,
  date,
  amount,
  merchant,
}) {
  const d = new Date(date);
  const dateKey = Number.isNaN(d.getTime())
    ? "1970-01-01"
    : d.toISOString().slice(0, 10);
  const numericAmount = Number(amount || 0);
  const amountKey = Number.isFinite(numericAmount)
    ? numericAmount.toFixed(2)
    : "0.00";
  const merchantKey = normalizeMerchant(merchant) || "unknown";

  const canonical = `${userId}|${accountId}|${dateKey}|${amountKey}|${merchantKey}`;
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

const EXPENSE_RULES = [
  { category: "groceries", pattern: /\b(zepto|blinkit|bigbasket|instamart|dmart|more retail|reliance fresh|nature.?s basket|grocery|supermarket|milk|dairy)\b/i },
  { category: "food", pattern: /\b(swiggy|zomato|eatsure|starbucks|mcdonald|kfc|domino|pizza|cafe|restaurant|bakery|biryani|dining|tea|coffee)\b/i },
  { category: "transportation", pattern: /\b(uber|ola|rapido|metro|irctc|fastag|hpcl|bpcl|iocl|petrol|diesel|fuel|parking|toll|indigo|air india|vistara|makemytrip)\b/i },
  { category: "utilities", pattern: /\b(bescom|tata power|adani electricity|mseb|airtel|jio|vi |vodafone|bsnl|broadband|act fibernet|electricity|water bill|gas bill|piped gas|recharge)\b/i },
  { category: "housing", pattern: /\b(rent|nobroker|mygate|society|maintenance|property tax|housing|home loan|emi)\b/i },
  { category: "healthcare", pattern: /\b(apollo|pharmeasy|1mg|tata 1mg|netmeds|medplus|hospital|clinic|diagnostic|lal path|pharmacy|medical|dental)\b/i },
  { category: "entertainment", pattern: /\b(netflix|spotify|prime video|hotstar|disney|youtube|bookmyshow|pvr|inox|gaming|steam|playstation)\b/i },
  { category: "shopping", pattern: /\b(amazon|flipkart|myntra|ajio|nykaa|croma|reliance digital|decathlon|ikea|zara|h&m|apple store)\b/i },
  { category: "education", pattern: /\b(udemy|coursera|school|college|tuition|university|upgrad|scaler|books|kindle)\b/i },
  { category: "insurance", pattern: /\b(lic|hdfc life|icici pru|max life|acko|digit|policybazaar|star health|insurance|premium)\b/i },
  { category: "travel", pattern: /\b(airbnb|oyo|marriott|taj|hotel|booking\.com|agoda|flight|yatra|cleartrip)\b/i },
  { category: "bills", pattern: /\b(gst|fee|late fee|surcharge|sms charge|bank charge|annual fee|card fee|tds)\b/i },
];

const INCOME_RULES = [
  { category: "salary", pattern: /\b(salary|payroll|stipend|wages|bonus)\b/i },
  { category: "investments", pattern: /\b(dividend|interest|redemption|zerodha|groww|cams|kfintech|mutual fund|coupon|maturity|payout)\b/i },
  { category: "freelance", pattern: /\b(freelance|consulting|invoice|upwork|fiverr|stripe|razorpay payout)\b/i },
  { category: "rental", pattern: /\b(rent received|tenant|rental income)\b/i },
];

export function inferTransactionCategory({
  description = "",
  merchantName = "",
  type = "EXPENSE",
}) {
  const haystack = `${merchantName} ${description}`.trim();
  const rules = type === "INCOME" ? INCOME_RULES : EXPENSE_RULES;

  for (const rule of rules) {
    if (rule.pattern.test(haystack)) {
      return rule.category;
    }
  }

  return type === "INCOME" ? "other-income" : "other-expense";
}
