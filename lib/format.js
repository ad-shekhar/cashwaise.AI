const CURRENCY_CONFIG = {
  INR: { locale: "en-IN", currency: "INR", symbol: "₹" },
  USD: { locale: "en-US", currency: "USD", symbol: "$" },
  EUR: { locale: "de-DE", currency: "EUR", symbol: "€" },
  GBP: { locale: "en-GB", currency: "GBP", symbol: "£" },
};

export function formatCurrency(amount, currencyCode = "INR", options = {}) {
  const numeric = Number(amount || 0);
  const safeAmount = Number.isFinite(numeric) ? numeric : 0;
  const config = CURRENCY_CONFIG[currencyCode] || CURRENCY_CONFIG.INR;

  return new Intl.NumberFormat(config.locale, {
    style: "currency",
    currency: config.currency,
    minimumFractionDigits: options.decimals ?? 2,
    maximumFractionDigits: options.decimals ?? 2,
  }).format(safeAmount);
}

export function formatCompactCurrency(amount, currencyCode = "INR") {
  const numeric = Number(amount || 0);
  const safeAmount = Number.isFinite(numeric) ? numeric : 0;
  const config = CURRENCY_CONFIG[currencyCode] || CURRENCY_CONFIG.INR;

  return new Intl.NumberFormat(config.locale, {
    style: "currency",
    currency: config.currency,
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(safeAmount);
}

export function formatPercent(value, decimals = 1) {
  const numeric = Number(value || 0);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  return `${safe.toFixed(decimals)}%`;
}

export function getMonthKey(date = new Date()) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function getMonthBounds(date = new Date()) {
  const d = new Date(date);
  const startOfMonth = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
  const endOfMonth = new Date(
    d.getFullYear(),
    d.getMonth() + 1,
    0,
    23,
    59,
    59,
    999
  );
  return { startOfMonth, endOfMonth };
}
