import { db, withDbRetry } from "../prisma.js";

export const PLAN_ENTITLEMENTS = {
  FREE: {
    plan: "FREE",
    label: "Free Personal Ledger",
    priceMonthlyInr: 0,
    features: {
      coreLedger: true,
      csvImport: true,
      basicPersonalCpi: true,
      emailAlerts: true,
      aaLiveSync: false,
      aiCfoScenarios: false,
      multiChannelAlerts: false,
      householdWorkspaces: false,
      unlimitedOcr: false,
    },
    monthlyOcrLimit: 10,
  },
  PRO_CFO: {
    plan: "PRO_CFO",
    label: "Pro CFO (UPI Autopay)",
    priceMonthlyInr: 149,
    features: {
      coreLedger: true,
      csvImport: true,
      basicPersonalCpi: true,
      emailAlerts: true,
      aaLiveSync: true,
      aiCfoScenarios: true,
      multiChannelAlerts: true,
      householdWorkspaces: true,
      unlimitedOcr: true,
    },
    monthlyOcrLimit: Infinity,
  },
};

const FEATURE_LABELS = {
  aaLiveSync: "live RBI Account Aggregator sync",
  aiCfoScenarios: "AI CFO scenario simulator",
  multiChannelAlerts: "WhatsApp, Telegram, and Web Push alerts",
  householdWorkspaces: "shared Household workspaces",
  unlimitedOcr: "unlimited receipt OCR scans",
};

/**
 * Resolves the effective billing tier from a Subscription record cleanly,
 * ensuring expired or cancelled subscriptions fall back immediately to FREE.
 */
export function resolveEffectivePlan(subscription, now = new Date()) {
  if (!subscription) return "FREE";

  const isActiveStatus =
    subscription.status === "ACTIVE" || subscription.status === "TRIALING";
  const periodValid =
    !subscription.currentPeriodEnd ||
    new Date(subscription.currentPeriodEnd) > now;

  if (subscription.plan === "PRO_CFO" && isActiveStatus && periodValid) {
    return "PRO_CFO";
  }

  return "FREE";
}

export function canAccessFeature({ subscription, feature, now = new Date() }) {
  const effectivePlan = resolveEffectivePlan(subscription, now);
  const policy = PLAN_ENTITLEMENTS[effectivePlan] || PLAN_ENTITLEMENTS.FREE;
  const allowed = Boolean(policy.features[feature]);

  return {
    allowed,
    effectivePlan,
    policy,
    upgradeMessage: allowed
      ? null
      : `Upgrade to Pro CFO (₹149/mo via UPI Autopay) in Billing & Privacy to unlock ${FEATURE_LABELS[feature] || "this Pro feature"}.`,
  };
}

export async function getUserEntitlements(userId) {
  const subscription = await withDbRetry(() =>
    db.subscription.findUnique({
      where: { userId },
    })
  );

  const effectivePlan = resolveEffectivePlan(subscription);
  return {
    subscription,
    effectivePlan,
    policy: PLAN_ENTITLEMENTS[effectivePlan],
  };
}

export async function assertEntitlement({ userId, feature }) {
  const subscription = await withDbRetry(() =>
    db.subscription.findUnique({
      where: { userId },
    })
  );
  return canAccessFeature({ subscription, feature });
}
