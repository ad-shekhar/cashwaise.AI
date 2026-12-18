import { mockTspAdapter } from "./mock-tsp.js";

const REQUIRED_METHODS = [
  "createConsent",
  "fetchConsentStatus",
  "fetchFinancialData",
  "revokeConsent",
];

function createLiveTspStub(providerName) {
  const notConfigured = async () => {
    throw new Error(
      `${providerName} live TSP credentials are not configured yet. Use Sandbox (MOCK_TSP) or configure TSP keys in environment variables.`
    );
  };
  return {
    provider: providerName,
    createConsent: notConfigured,
    fetchConsentStatus: notConfigured,
    fetchFinancialData: notConfigured,
    revokeConsent: notConfigured,
  };
}

/**
 * Returns the RBI Account Aggregator TSP adapter for the requested provider.
 * Live providers plug into the exact same interface (`createConsent`,
 * `fetchConsentStatus`, `fetchFinancialData`, `revokeConsent`).
 */
export function getAaAdapter(provider = "MOCK_TSP") {
  const normalized = String(provider || "MOCK_TSP").toUpperCase();

  let adapter;
  switch (normalized) {
    case "MOCK_TSP":
      adapter = mockTspAdapter;
      break;
    case "SETU":
      adapter = process.env.AA_SETU_CLIENT_SECRET
        ? createLiveTspStub("SETU")
        : mockTspAdapter;
      break;
    case "FINVU":
    case "ANUMATI":
    case "ONEMONEY":
      adapter = mockTspAdapter;
      break;
    default:
      adapter = mockTspAdapter;
  }

  for (const method of REQUIRED_METHODS) {
    if (typeof adapter[method] !== "function") {
      throw new Error(`AA adapter for ${normalized} missing method ${method}`);
    }
  }

  return adapter;
}
