import crypto from "node:crypto";
import { inferTransactionCategory } from "../../ingestion/fingerprint.js";

/**
 * Sandbox RBI Account Aggregator (AA) TSP adapter for local development and
 * deterministic multi-asset sync demos across BANK, MF, DEMAT, and NPS scopes.
 */
export const mockTspAdapter = {
  provider: "MOCK_TSP",

  async createConsent({ userId, fiTypes = ["BANK", "MF", "DEMAT"], expiresAt }) {
    const handleSeed = crypto
      .createHash("sha256")
      .update(`${userId}|${fiTypes.join(",")}|${Date.now()}`)
      .digest("hex")
      .slice(0, 16);

    const consentHandle = `aa_sandbox_${handleSeed}`;
    return {
      consentHandle,
      status: "ACTIVE",
      redirectUrl: null,
      expiresAt,
      mode: "SANDBOX",
    };
  },

  async fetchConsentStatus({ consentHandle, currentStatus = "ACTIVE" }) {
    return {
      consentHandle,
      status: currentStatus,
      syncedAt: new Date().toISOString(),
    };
  },

  async fetchFinancialData({ consentHandle, scope = {} }) {
    const fiTypes = Array.isArray(scope?.fiTypes)
      ? scope.fiTypes
      : ["BANK", "MF", "DEMAT"];

    const accounts = [];
    const transactions = [];

    const anchor = new Date("2026-12-10T09:00:00.000Z");
    const daysAgo = (d) => {
      const dt = new Date(anchor);
      dt.setUTCDate(dt.getUTCDate() - d);
      return dt.toISOString();
    };

    if (fiTypes.includes("BANK")) {
      accounts.push({
        key: "aa-bank-hdfc",
        name: "AA · HDFC Salary Savings",
        type: "SAVINGS",
        institution: "HDFC Bank (AA)",
        initialBalance: 142500.0,
      });

      transactions.push(
        {
          accountKey: "aa-bank-hdfc",
          type: "INCOME",
          amount: 145000.0,
          date: daysAgo(9),
          merchantName: "ACME TECH PAYROLL",
          description: `AA FI Sync (${consentHandle.slice(0, 12)}) NEFT Payroll`,
          category: "salary",
        },
        {
          accountKey: "aa-bank-hdfc",
          type: "EXPENSE",
          amount: 32000.0,
          date: daysAgo(7),
          merchantName: "KORAMANGALA HOUSING",
          description: "Monthly House Rent via UPI AutoPay",
          category: "housing",
          isRecurring: true,
        },
        {
          accountKey: "aa-bank-hdfc",
          type: "EXPENSE",
          amount: 4680.5,
          date: daysAgo(4),
          merchantName: "BIGBASKET GROCERIES",
          description: "AA Sync · UPI Grocery Order",
          category: inferTransactionCategory({
            merchantName: "BigBasket",
            type: "EXPENSE",
          }),
        }
      );
    }

    if (fiTypes.includes("MF")) {
      accounts.push({
        key: "aa-mf-cams",
        name: "AA · CAMS/KFin Mutual Funds",
        type: "INVESTMENT",
        institution: "CAMS / KFintech (AA)",
        initialBalance: 385000.0,
      });

      transactions.push({
        accountKey: "aa-mf-cams",
        type: "EXPENSE",
        amount: 25000.0,
        date: daysAgo(5),
        merchantName: "NIFTY 50 INDEX DIRECT SIP",
        description: "AA Mutual Fund Systematic Purchase",
        category: "investments",
        isRecurring: true,
      });
    }

    if (fiTypes.includes("DEMAT")) {
      accounts.push({
        key: "aa-demat-cdsl",
        name: "AA · CDSL Equity Demat",
        type: "DEMAT",
        institution: "CDSL / Zerodha (AA)",
        initialBalance: 510000.0,
      });

      transactions.push({
        accountKey: "aa-demat-cdsl",
        type: "INCOME",
        amount: 4250.0,
        date: daysAgo(2),
        merchantName: "EQUITY DIVIDEND CREDIT",
        description: "AA Demat Corporate Dividend Payout",
        category: "investments",
      });
    }

    if (fiTypes.includes("NPS")) {
      accounts.push({
        key: "aa-nps-protean",
        name: "AA · NPS Tier-I Corpus",
        type: "INVESTMENT",
        institution: "Protean CRA (AA)",
        initialBalance: 215000.0,
      });
    }

    return {
      consentHandle,
      fiTypes,
      accounts,
      transactions,
    };
  },

  async revokeConsent({ consentHandle }) {
    return {
      consentHandle,
      status: "REVOKED",
      revokedAt: new Date().toISOString(),
    };
  },
};
