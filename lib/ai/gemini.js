import { GoogleGenerativeAI } from "@google/generative-ai";
import { z } from "zod";
import { defaultCategories } from "@/data/categories";
import { inferTransactionCategory } from "@/lib/ingestion/fingerprint";
import { parseFlexibleDate, parseMoneyString } from "@/lib/ingestion/statement-parser";
import { parsedAlertEmailSchema } from "@/app/lib/schema";

const MODEL_CHAIN = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-1.5-flash",
];

const EXPENSE_CATEGORY_IDS = defaultCategories
  .filter((c) => c.type === "EXPENSE")
  .map((c) => c.id);

const INCOME_CATEGORY_IDS = defaultCategories
  .filter((c) => c.type === "INCOME")
  .map((c) => c.id);

const receiptResultSchema = z.object({
  isReceipt: z.boolean().default(true),
  amount: z.coerce.number().nonnegative().optional(),
  date: z.string().optional(),
  description: z.string().optional(),
  merchantName: z.string().optional(),
  category: z.string().optional(),
  confidence: z.coerce.number().min(0).max(1).optional(),
});

const statementAiRowSchema = z.object({
  type: z.enum(["INCOME", "EXPENSE"]).default("EXPENSE"),
  amount: z.coerce.number().positive(),
  date: z.string(),
  merchantName: z.string().optional().default(""),
  description: z.string().optional().default(""),
  category: z.string().optional().default("other-expense"),
});

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenerativeAI(apiKey);
}

function extractJsonPayload(rawText) {
  if (!rawText) return null;
  const cleaned = rawText
    .replace(/```(?:json)?/gi, "")
    .replace(/```/g, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const objMatch = cleaned.match(/\{[\s\S]*\}/);
    if (objMatch) {
      return JSON.parse(objMatch[0]);
    }
    const arrMatch = cleaned.match(/\[[\s\S]*\]/);
    if (arrMatch) {
      return JSON.parse(arrMatch[0]);
    }
    throw new Error("Unable to parse structured JSON from AI response");
  }
}

async function generateWithFallback(parts, { timeoutMs = 20000 } = {}) {
  const client = getClient();
  if (!client) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  let lastError;
  for (const modelName of MODEL_CHAIN) {
    try {
      const model = client.getGenerativeModel({ model: modelName });
      const result = await Promise.race([
        model.generateContent(parts),
        new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error(`Model ${modelName} timed out`)),
            timeoutMs
          )
        ),
      ]);
      const text = result?.response?.text?.();
      if (text) {
        return { text, modelUsed: modelName };
      }
    } catch (error) {
      lastError = error;
      console.warn(`[Gemini] ${modelName} failed:`, error?.message);
    }
  }

  throw lastError || new Error("All Gemini models failed to respond");
}

function normalizeCategory(rawCategory, type = "EXPENSE", textFallback = "") {
  const normalized = (rawCategory || "").toLowerCase().trim();
  const validList =
    type === "INCOME" ? INCOME_CATEGORY_IDS : EXPENSE_CATEGORY_IDS;

  if (validList.includes(normalized)) {
    return normalized;
  }

  return inferTransactionCategory({
    description: `${normalized} ${textFallback}`,
    merchantName: normalized,
    type,
  });
}

function normalizeDate(rawDate) {
  if (!rawDate) return new Date().toISOString();
  const parsed = parseFlexibleDate(rawDate) || new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  if (parsed > new Date()) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

/**
 * Extracts structured transaction data from a receipt image with multi-model
 * fallback, schema validation, and safe defaults.
 */
export async function extractReceiptWithOCR({ base64Data, mimeType }) {
  const prompt = `
You are an enterprise financial OCR parser. Analyze the attached image.
Determine if it is a valid financial receipt, invoice, UPI slip, or bill.

Allowed expense categories: ${EXPENSE_CATEGORY_IDS.join(", ")}

Respond ONLY with valid JSON matching this exact structure:
{
  "isReceipt": boolean,
  "amount": number,
  "date": "YYYY-MM-DD",
  "description": "concise summary of items or service (max 100 chars)",
  "merchantName": "store or vendor name",
  "category": "one of the allowed expense categories",
  "confidence": number between 0 and 1
}

If the image is NOT a receipt/invoice/bill, respond with:
{"isReceipt": false, "confidence": 0}
`;

  const { text, modelUsed } = await generateWithFallback([
    {
      inlineData: {
        data: base64Data,
        mimeType,
      },
    },
    prompt,
  ]);

  const rawJson = extractJsonPayload(text);
  const parsed = receiptResultSchema.parse(rawJson);

  if (!parsed.isReceipt || !parsed.amount || parsed.amount <= 0) {
    return {
      isReceipt: false,
      error: "Could not detect a valid receipt amount in this image.",
      modelUsed,
    };
  }

  return {
    isReceipt: true,
    amount: Number(parsed.amount.toFixed(2)),
    date: normalizeDate(parsed.date),
    description:
      parsed.description?.trim() ||
      (parsed.merchantName ? `Purchase at ${parsed.merchantName}` : "Scanned Receipt"),
    merchantName: parsed.merchantName?.trim() || "Unknown Merchant",
    category: normalizeCategory(parsed.category, "EXPENSE", parsed.description),
    confidence: parsed.confidence ?? 0.85,
    modelUsed,
  };
}

/**
 * Extracts structured transactions from an uploaded Bank, Credit Card, or
 * CAMS/KFintech CAS PDF statement using Gemini PDF vision with strict Zod checks.
 */
export async function extractStatementFromPdf({ base64Data, fileName = "" }) {
  const allCategories = [...EXPENSE_CATEGORY_IDS, ...INCOME_CATEGORY_IDS].join(
    ", "
  );

  const prompt = `
You are a precision bank, credit card, and CAMS/KFintech CAS statement parser.
Extract all financial transactions from the attached PDF statement (${fileName}).
Ignore opening/closing balance lines, headers, and summary totals.

Allowed categories: ${allCategories}

Respond ONLY with a valid JSON object:
{
  "format": "CAS_MUTUAL_FUND" | "BANK_CARD_PDF",
  "transactions": [
    {
      "type": "INCOME" | "EXPENSE",
      "amount": positive number,
      "date": "YYYY-MM-DD",
      "merchantName": "merchant, UPI counterparty, or mutual fund scheme",
      "description": "narration (max 160 chars)",
      "category": "one of the allowed categories"
    }
  ]
}
`;

  const { text, modelUsed } = await generateWithFallback(
    [
      {
        inlineData: {
          data: base64Data,
          mimeType: "application/pdf",
        },
      },
      prompt,
    ],
    { timeoutMs: 30000 }
  );

  const payload = extractJsonPayload(text);
  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.transactions)
      ? payload.transactions
      : [];

  const rows = [];
  for (const item of rawList.slice(0, 300)) {
    const res = statementAiRowSchema.safeParse(item);
    if (!res.success) continue;
    const row = res.data;
    const source =
      payload?.format === "CAS_MUTUAL_FUND" ? "CAS" : "STATEMENT";
    rows.push({
      type: row.type,
      amount: Number(row.amount.toFixed(2)),
      date: normalizeDate(row.date),
      merchantName: (row.merchantName || row.description || "Statement Entry").slice(
        0,
        100
      ),
      description: (row.description || row.merchantName || "PDF Statement Entry").slice(
        0,
        240
      ),
      category: normalizeCategory(row.category, row.type, row.description),
      source,
    });
  }

  return {
    format: payload?.format || "BANK_CARD_PDF",
    rows,
    modelUsed,
  };
}

function deterministicBankAlertParse({ subject = "", bodyText = "" }) {
  const combined = `${subject}\n${bodyText}`;
  const amtMatch = combined.match(
    /(?:INR|Rs\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)/i
  );
  if (!amtMatch) {
    return { isFinancialAlert: false };
  }

  const amount = Math.abs(parseMoneyString(amtMatch[1]));
  if (amount <= 0) {
    return { isFinancialAlert: false };
  }

  const isCredit = /\b(credited|received|deposited|refund|cr\b)\b/i.test(
    combined
  );
  const isDebit = /\b(debited|spent|paid|withdrawn|dr\b|purchase)\b/i.test(
    combined
  );
  if (!isCredit && !isDebit) {
    return { isFinancialAlert: false };
  }

  const type = isCredit && !isDebit ? "INCOME" : "EXPENSE";
  const merchantMatch = combined.match(
    /(?:at|to|from|via|vpa|info[:\s]+)\s*([A-Za-z0-9@._\-\s]{3,45})/i
  );
  const merchantName = merchantMatch
    ? merchantMatch[1].split(/on\s+\d|ref|avl|bal/i)[0].trim()
    : "Bank Email Alert";

  const dateMatch = combined.match(
    /(\d{1,2}[-/][A-Za-z0-9]{2,3}[-/]\d{2,4}|\d{4}-\d{2}-\d{2})/
  );

  return {
    isFinancialAlert: true,
    type,
    amount: Number(amount.toFixed(2)),
    date: normalizeDate(dateMatch?.[1]),
    merchantName: merchantName.slice(0, 100),
    description: (subject || bodyText.slice(0, 140)).trim().slice(0, 240),
    category: inferTransactionCategory({
      description: combined,
      merchantName,
      type,
    }),
  };
}

/**
 * Parses forwarded bank/UPI transaction alert emails via Gemini with strict
 * Zod validation and deterministic regex fallback.
 */
export async function parseBankAlertEmail({ subject = "", bodyText = "" }) {
  const allCategories = [...EXPENSE_CATEGORY_IDS, ...INCOME_CATEGORY_IDS].join(
    ", "
  );

  const prompt = `
Extract a single bank, credit card, or UPI alert transaction from this forwarded email.
Allowed categories: ${allCategories}

Subject: ${subject}
Body:
${bodyText.slice(0, 6000)}

Respond ONLY with valid JSON:
{
  "isFinancialAlert": boolean,
  "type": "INCOME" | "EXPENSE",
  "amount": number,
  "date": "YYYY-MM-DD",
  "merchantName": "merchant or VPA",
  "description": "brief summary",
  "category": "one of allowed categories",
  "accountLast4": "last 4 digits if shown"
}
`;

  try {
    const { text, modelUsed } = await generateWithFallback([prompt], {
      timeoutMs: 15000,
    });
    const parsed = parsedAlertEmailSchema.parse(extractJsonPayload(text));
    if (!parsed.isFinancialAlert || parsed.amount <= 0) {
      return { isFinancialAlert: false, modelUsed };
    }

    return {
      isFinancialAlert: true,
      type: parsed.type,
      amount: Number(parsed.amount.toFixed(2)),
      date: normalizeDate(parsed.date),
      merchantName: (parsed.merchantName || "Bank Alert").slice(0, 100),
      description: (
        parsed.description ||
        subject ||
        `Alert: ${parsed.merchantName}`
      ).slice(0, 240),
      category: normalizeCategory(
        parsed.category,
        parsed.type,
        `${subject} ${parsed.merchantName}`
      ),
      accountLast4: parsed.accountLast4 || "",
      modelUsed,
    };
  } catch (error) {
    console.warn("[Gemini] Email alert fallback parser used:", error?.message);
    return deterministicBankAlertParse({ subject, bodyText });
  }
}

/**
 * Generates concise CFO-grade monthly insights grounded in spend & inflation.
 */
export async function generateMonthlyAIInsights({
  stats,
  month,
  personalInflationRate = 5.5,
  currency = "INR",
}) {
  const symbol = currency === "USD" ? "$" : "₹";
  const categorySummary = Object.entries(stats.byCategory || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([cat, amt]) => `${cat}: ${symbol}${Number(amt).toFixed(0)}`)
    .join(", ");

  const prompt = `
You are CashWise.AI, a sharp personal CFO & inflation strategist.
Analyze this monthly snapshot for ${month}:
- Total Income: ${symbol}${Number(stats.totalIncome || 0).toFixed(0)}
- Total Expenses: ${symbol}${Number(stats.totalExpenses || 0).toFixed(0)}
- Net Cashflow: ${symbol}${Number((stats.totalIncome || 0) - (stats.totalExpenses || 0)).toFixed(0)}
- Personal Inflation Exposure: ${personalInflationRate.toFixed(1)}% YoY
- Top Categories: ${categorySummary || "None recorded"}

Return a JSON array of exactly 3 concise, high-signal, actionable insights (under 25 words each).
Format: ["insight 1", "insight 2", "insight 3"]
`;

  try {
    const { text } = await generateWithFallback([prompt], { timeoutMs: 15000 });
    const parsed = extractJsonPayload(text);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.slice(0, 4).map((item) => String(item));
    }
  } catch (error) {
    console.warn("[Gemini] Monthly insights fallback used:", error?.message);
  }

  const net = (stats.totalIncome || 0) - (stats.totalExpenses || 0);
  const topCat = Object.entries(stats.byCategory || {}).sort(
    (a, b) => b[1] - a[1]
  )[0];

  return [
    topCat
      ? `${topCat[0]} led your spending at ${symbol}${topCat[1].toFixed(0)} — auditing recurring items here offers immediate margin.`
      : "Log more categorized expenses to unlock category-level inflation drift tracking.",
    net > 0
      ? `You retained ${symbol}${net.toFixed(0)} net cashflow; sweeping excess idle cash into inflation-beating assets protects purchasing power.`
      : "Monthly outflows exceeded inflows — tighten discretionary categories before next billing cycle.",
    `Your personal inflation rate is tracking at ${personalInflationRate.toFixed(1)}% YoY; aim for portfolio returns above this hurdle rate.`,
  ];
}

/**
 * Conversational AI Buddy grounded in the user's live Postgres financial state.
 */
export async function askFinancialCopilot({ question, context }) {
  const systemPrompt = `
You are CashWise.AI Buddy — an institutional-grade personal finance, inflation, and wealth allocation strategist.
You are speaking directly to the user about THEIR live financial telemetry.
Be crisp, quantitative, empathetic, and practical. Cite exact numbers from the context below.
Never fabricate account balances or market guarantees. Add a brief disclaimer only if giving specific asset allocation frameworks.

USER FINANCIAL TELEMETRY:
${JSON.stringify(context, null, 2)}

USER QUESTION:
"${question}"

Provide a structured, readable markdown response (max 220 words) with:
1. Direct quantitative diagnosis
2. Inflation / cash-drag or budget impact
3. 2-3 concrete next moves
`;

  try {
    const { text, modelUsed } = await generateWithFallback([systemPrompt], {
      timeoutMs: 20000,
    });
    return {
      reply: text.trim(),
      source: "gemini",
      modelUsed,
    };
  } catch (error) {
    console.warn("[Gemini] Copilot deterministic fallback used:", error?.message);
    return {
      reply: buildDeterministicCopilotReply(question, context),
      source: "quantitative-engine",
      modelUsed: "cashwise-quant-v1",
    };
  }
}

function buildDeterministicCopilotReply(question, ctx) {
  const q = (question || "").toLowerCase();
  const sym = ctx.currency === "USD" ? "$" : "₹";
  const fmt = (n) =>
    `${sym}${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

  if (q.includes("inflation") || q.includes("idle") || q.includes("cash")) {
    return `**Personal Inflation Diagnosis**\n\nYour basket-weighted **Personal Inflation** is **${ctx.personalInflationRate}% YoY** (vs. ${ctx.headlineCpi}% headline CPI).\n\n- **Idle Bank Cash:** ${fmt(ctx.idleCashBalance)} sitting in low-yield checking/savings loses ~**${fmt(ctx.annualPurchasingPowerLoss)}/year** in real purchasing power.\n- **Top Inflation Driver:** ${ctx.topCategory?.name || "Food & Essentials"} (${ctx.topCategory?.inflationRate || 6.8}% YoY).\n\n**Next Moves:**\n1. Retain **${fmt(ctx.monthlyBurn * 3)}–${fmt(ctx.monthlyBurn * 6)}** in liquid emergency reserves.\n2. Deploy surplus cash above your runway into inflation-beating instruments (Index SIPs, Short-Duration Debt, or Sovereign Gold) via your Demat/Investment account.`;
  }

  if (
    q.includes("budget") ||
    q.includes("red") ||
    q.includes("spend") ||
    q.includes("cut")
  ) {
    return `**Budget & Burn Rate Check**\n\nYou have spent **${fmt(ctx.monthlySpend)}** out of your **${fmt(ctx.budgetCap || 0)}** monthly cap (**${ctx.budgetPercentUsed?.toFixed(1) || 0}%** utilized).\n\n- **Projected Month-End Spend:** ${fmt(ctx.projectedMonthEndSpend)}\n- **Safe Daily Allowance:** ${fmt(ctx.dailySafeAllowance)}/day for the remainder of the month.\n\n**Next Moves:**\n1. Trim top discretionary category (**${ctx.topCategory?.name || "top category"}**: ${fmt(ctx.topCategory?.amount || 0)}) by 15% to reclaim **${fmt((ctx.topCategory?.amount || 0) * 0.15)}/mo**.\n2. Keep Red-Zone budget alerts enabled at 90% so cap breaches trigger instant notifications.`;
  }

  return `**CashWise Quantitative Brief**\n\n- **Total Net Liquidity:** ${fmt(ctx.totalBalance)} across ${ctx.accountCount} accounts\n- **Monthly Cashflow:** ${fmt(ctx.monthlyIncome)} in / ${fmt(ctx.monthlySpend)} out (**${ctx.savingsRate}%** savings rate)\n- **Personal Inflation Rate:** **${ctx.personalInflationRate}% YoY** | **Wealth Health Score:** **${ctx.healthScore}/100**\n\n**Recommended Actions:**\n1. Keep your monthly burn under **${fmt(ctx.budgetCap || ctx.monthlyIncome * 0.7)}** to protect your savings rate.\n2. Shift idle cash beyond 6 months of expenses into assets yielding above **${ctx.personalInflationRate}%** to earn positive real returns.`;
}
