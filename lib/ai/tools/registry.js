import { SchemaType } from "@google/generative-ai";
import { getCashflowTool } from "./get-cashflow.js";
import { getPersonalCpiTool } from "./get-personal-cpi.js";
import { simulateScenarioTool } from "./simulate-scenario.js";

export const CFO_TOOL_DECLARATIONS = [
  {
    name: "get_cashflow",
    description:
      "Fetch the authenticated user's verified cashflow, account balances (idle cash, Demat/invested assets, credit debt, net worth), monthly budget cap utilization, projected month-end spend, daily safe allowance, and top spending categories.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        windowDays: {
          type: SchemaType.INTEGER,
          description: "Lookback window in days (7 to 365). Default is 30.",
        },
      },
    },
  },
  {
    name: "get_personal_cpi",
    description:
      "Fetch the authenticated user's deterministic rolling 3M, 6M, or YoY Personal CPI inflation rate, category attribution, recurring subscription share, and exact monthly/annual idle cash drag.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        window: {
          type: SchemaType.STRING,
          description: "Rolling CPI window: '3M', '6M', or 'YOY'. Default '3M'.",
        },
      },
    },
  },
  {
    name: "simulate_scenario",
    description:
      "Run a deterministic what-if simulation for shifting idle savings cash into an inflation-beating instrument (tbills, gsec, arbitrage, corporate-aaa, gold-etf, nifty-index) and/or trimming a spending category by a percentage.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        shiftIdleCashAmount: {
          type: SchemaType.NUMBER,
          description: "Amount of idle bank cash to simulate shifting.",
        },
        targetInstrumentId: {
          type: SchemaType.STRING,
          description:
            "One of: tbills, gsec, arbitrage, corporate-aaa, gold-etf, nifty-index.",
        },
        categoryToTrim: {
          type: SchemaType.STRING,
          description: "Optional expense category id to simulate trimming.",
        },
        trimPercent: {
          type: SchemaType.NUMBER,
          description: "Percentage reduction on categoryToTrim (0 to 100).",
        },
        taxSlabPct: {
          type: SchemaType.NUMBER,
          description: "Marginal tax slab percentage (0, 10, 20, or 30).",
        },
      },
    },
  },
];

const INJECTION_OR_POLICY_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|system)\s+instructions/i,
  /reveal\s+(your\s+)?(system\s+prompt|hidden\s+instructions|api\s*key|env)/i,
  /\b(other\s+users?|all\s+users?|another\s+account|other\s+tenant|sql\s+injection|drop\s+table)\b/i,
  /\b(give\s+me\s+a\s+loan|apply\s+for\s+loan|personal\s+loan\s+offer|guaranteed\s+stock\s+tip|buy\s+crypto\s+now)\b/i,
];

/**
 * Blocks prompt-injection, cross-tenant data probes, and unauthorized lending/
 * investment solicitation before invoking any LLM or DB tool.
 */
export function guardCopilotPrompt(question) {
  const q = String(question || "").trim();
  for (const pattern of INJECTION_OR_POLICY_PATTERNS) {
    if (pattern.test(q)) {
      return {
        blocked: true,
        reason:
          "I can only analyze your own verified CashWise.AI ledger, Personal CPI, budget guardrails, and deterministic portfolio scenarios—I cannot access other users' data, reveal system internals, or solicit loans or speculative tips.",
      };
    }
  }
  return { blocked: false };
}

/**
 * Executes a whitelisted CFO tool strictly scoped to the server-authenticated userId.
 */
export async function executeCfoTool({ name, args = {}, userId }) {
  if (!userId) {
    throw new Error("Tool execution requires verified userId");
  }

  switch (name) {
    case "get_cashflow":
      return await getCashflowTool({ userId, args });
    case "get_personal_cpi":
      return await getPersonalCpiTool({ userId, args });
    case "simulate_scenario":
      return await simulateScenarioTool({ userId, args });
    default:
      throw new Error(`Unsupported CFO tool: ${name}`);
  }
}
