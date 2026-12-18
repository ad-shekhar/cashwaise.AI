import { inferTransactionCategory } from "./fingerprint.js";

const MONTHS = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

/**
 * RFC-4180 compliant CSV parser handling quoted fields, escaped quotes, and
 * embedded commas inside merchant/narration strings.
 */
export function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  const input = String(text || "").replace(/^\uFEFF/, "");

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((v) => v.length > 0)) {
    rows.push(row);
  }

  return rows;
}

export function parseFlexibleDate(raw) {
  const str = String(raw || "").trim();
  if (!str) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  m = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]) - 1;
    let year = Number(m[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    const d = new Date(Date.UTC(year, month, day));
    if (!Number.isNaN(d.getTime()) && d.getUTCMonth() === month) {
      return d;
    }
  }

  // DD-MMM-YYYY or DD MMM YYYY (e.g. 15-Dec-2026)
  m = str.match(/^(\d{1,2})[-\s]([A-Za-z]{3})[-\s](\d{2,4})/);
  if (m) {
    const month = MONTHS[m[2].toLowerCase()];
    if (month !== undefined) {
      let year = Number(m[3]);
      if (year < 100) year += 2000;
      const d = new Date(Date.UTC(year, month, Number(m[1])));
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }

  const fallback = new Date(str);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

export function parseMoneyString(raw) {
  const str = String(raw || "").trim();
  if (!str || str === "-" || str === "--") return 0;

  const isNegativeParen = /^\(.*\)$/.test(str);
  const cleaned = str
    .replace(/[₹$,\s]/g, "")
    .replace(/^(INR|RS\.?)/i, "")
    .replace(/(CR|DR)\.?$/i, "")
    .replace(/[()]/g, "");

  const val = Number(cleaned);
  if (!Number.isFinite(val)) return 0;
  return isNegativeParen ? -Math.abs(val) : val;
}

function extractMerchantFromNarration(narration) {
  const text = String(narration || "").trim();
  if (!text) return "Bank Entry";

  // Extract UPI handle/merchant if formatted like UPI/12345/SWIGGY/... or UPI-ZOMATO-...
  const upiParts = text.split(/[/-]/).map((s) => s.trim()).filter(Boolean);
  if (/^upi$/i.test(upiParts[0] || "") && upiParts.length >= 2) {
    const candidate = upiParts.find(
      (p) => !/^(upi|\d{6,}|ok[a-z]+|ybl|ibl|axl|paytm)$/i.test(p)
    );
    if (candidate) return candidate.slice(0, 80);
  }

  return text.slice(0, 80);
}

/**
 * Parses CAMS / KFintech CAS mutual fund CSV or plain-text statement lines.
 */
export function parseCasStatementText(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed = [];
  let currentScheme = "Mutual Fund Scheme";

  for (const line of lines) {
    // Capture Scheme / Folio header lines in CAS text
    if (
      /^[A-Z0-9].*(fund|equity|debt|liquid|arbitrage|index|nifty|sensex|direct|growth|elss)/i.test(
        line
      ) &&
      !/^\d{1,2}[-/][A-Za-z0-9]{2,3}[-/]\d{2,4}/.test(line)
    ) {
      const cleanScheme = line
        .replace(/^(ISIN|Folio No)\s*[:\-]?\s*/i, "")
        .split(/\s{2,}|\|/)[0]
        .trim();
      if (cleanScheme.length >= 5 && cleanScheme.length <= 100) {
        currentScheme = cleanScheme;
      }
    }

    // Match CAS transaction rows starting with date (DD-MMM-YYYY or DD/MM/YYYY)
    const dateMatch = line.match(
      /^(\d{1,2}[-/][A-Za-z]{3}[-/]\d{2,4}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})[\s,|]+(.+)$/
    );
    if (!dateMatch) continue;

    const date = parseFlexibleDate(dateMatch[1]);
    if (!date) continue;

    const rest = dateMatch[2];
    if (
      /opening balance|closing balance|valuation|stt paid|stamp duty/i.test(rest)
    ) {
      continue;
    }

    const nums = rest.match(/\(?\d[\d,]*\.\d{2}\)?/g);
    if (!nums || nums.length === 0) continue;

    const rawAmount = parseMoneyString(nums[0]);
    const amount = Math.abs(rawAmount);
    if (amount <= 0) continue;

    const isRedemptionOrDividend =
      /redemption|swp|dividend|payout|switch[\s-]?out/i.test(rest) ||
      rawAmount < 0;

    const type = isRedemptionOrDividend ? "INCOME" : "EXPENSE";
    const description = rest
      .replace(/\(?\d[\d,]*\.\d{2,4}\)?/g, "")
      .replace(/[,|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 180);

    parsed.push({
      type,
      amount: Number(amount.toFixed(2)),
      date: date.toISOString(),
      merchantName: currentScheme.slice(0, 95),
      description: description || `${currentScheme} CAS Transaction`,
      category: "investments",
      source: "CAS",
    });
  }

  return parsed;
}

/**
 * Parses Indian & global Bank / Credit Card CSV statements with auto header detection.
 */
export function parseBankCsvStatement(csvText) {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  let headerIdx = -1;
  let colMap = {};

  for (let i = 0; i < Math.min(rows.length, 25); i++) {
    const normalized = rows[i].map((c) => c.toLowerCase().trim());
    const dateCol = normalized.findIndex((c) =>
      /^(txn\s*date|transaction\s*date|value\s*date|date|posting\s*date)$/.test(c) ||
      c.includes("date")
    );
    const descCol = normalized.findIndex((c) =>
      /(narration|description|particulars|details|merchant|remarks|memo)/.test(c)
    );

    if (dateCol !== -1 && descCol !== -1) {
      headerIdx = i;
      colMap = {
        dateCol,
        descCol,
        debitCol: normalized.findIndex((c) =>
          /(debit|withdrawal|dr\s*amt|outflow)/.test(c)
        ),
        creditCol: normalized.findIndex((c) =>
          /(credit|deposit|cr\s*amt|inflow)/.test(c)
        ),
        amountCol: normalized.findIndex((c) =>
          /^(amount|txn\s*amount|transaction\s*amount|amt)$/.test(c)
        ),
        typeCol: normalized.findIndex((c) =>
          /^(type|cr\/dr|dr\/cr|txn\s*type)$/.test(c)
        ),
        categoryCol: normalized.findIndex((c) => /category/.test(c)),
      };
      break;
    }
  }

  if (headerIdx === -1) return [];

  const transactions = [];

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const rawDate = r[colMap.dateCol];
    const date = parseFlexibleDate(rawDate);
    if (!date) continue;

    const description = (r[colMap.descCol] || "").trim();
    if (!description || /opening balance|closing balance|statement summary/i.test(description)) {
      continue;
    }

    let type = "EXPENSE";
    let amount = 0;

    if (colMap.debitCol !== -1 || colMap.creditCol !== -1) {
      const debitRaw =
        colMap.debitCol !== -1 ? parseMoneyString(r[colMap.debitCol]) : 0;
      const creditRaw =
        colMap.creditCol !== -1 ? parseMoneyString(r[colMap.creditCol]) : 0;
      const debitVal = Math.abs(debitRaw);
      const creditVal = Math.abs(creditRaw);

      // Negative debit entries on bank/card CSVs represent refunds/reversals -> INCOME
      if (debitRaw < 0 && creditVal === 0) {
        type = "INCOME";
        amount = debitVal;
      } else if (creditRaw < 0 && debitVal === 0) {
        type = "EXPENSE";
        amount = creditVal;
      } else if (creditVal > 0 && debitVal === 0) {
        type = "INCOME";
        amount = creditVal;
      } else if (debitVal > 0) {
        type = "EXPENSE";
        amount = debitVal;
      }
    } else if (colMap.amountCol !== -1) {
      const rawAmtStr = r[colMap.amountCol] || "";
      const signedVal = parseMoneyString(rawAmtStr);
      const typeFlag =
        colMap.typeCol !== -1 ? String(r[colMap.typeCol] || "").toLowerCase() : "";

      if (
        /cr|credit|income|deposit/i.test(typeFlag) ||
        /\bcr\.?$/i.test(rawAmtStr)
      ) {
        type = "INCOME";
        amount = Math.abs(signedVal);
      } else if (
        /dr|debit|expense|withdrawal/i.test(typeFlag) ||
        /\bdr\.?$/i.test(rawAmtStr) ||
        signedVal < 0
      ) {
        type = "EXPENSE";
        amount = Math.abs(signedVal);
      } else {
        type = "EXPENSE";
        amount = Math.abs(signedVal);
      }
    }

    if (!Number.isFinite(amount) || amount <= 0) continue;

    const merchantName = extractMerchantFromNarration(description);
    const category =
      colMap.categoryCol !== -1 && r[colMap.categoryCol]
        ? r[colMap.categoryCol].toLowerCase().trim()
        : inferTransactionCategory({ description, merchantName, type });

    transactions.push({
      type,
      amount: Number(amount.toFixed(2)),
      date: date.toISOString(),
      merchantName,
      description: description.slice(0, 240),
      category,
      source: "STATEMENT",
    });
  }

  return transactions;
}

/**
 * Auto-detects CAMS/KFintech CAS vs Bank/Credit Card CSV statements.
 */
export function parseStatementText({ content, fileName = "" }) {
  const isCasHint =
    /cams|kfintech|karvy|cas|folio|isin/i.test(fileName) ||
    (/(folio\s*no|isin|nav|units)/i.test(content) &&
      /(purchase|sip|redemption|switch)/i.test(content));

  if (isCasHint) {
    const casRows = parseCasStatementText(content);
    if (casRows.length > 0) {
      return { format: "CAS_MUTUAL_FUND", rows: casRows };
    }
  }

  const csvRows = parseBankCsvStatement(content);
  return { format: "BANK_CARD_CSV", rows: csvRows };
}
