import { db, withDbRetry } from "@/lib/prisma";
import EmailTemplate from "@/emails/template";
import { getMonthBounds, getMonthKey, formatCurrency } from "@/lib/format";
import { dispatchMultiChannelAlert } from "./channels/dispatcher";

const TIER_RANK = {
  WARNING: 1,
  CRITICAL: 2,
  EXHAUSTED: 3,
};

function determineAlertLevel(
  percentageUsed,
  warningThreshold = 80,
  redZoneThreshold = 90
) {
  if (percentageUsed >= 100) return "EXHAUSTED";
  if (percentageUsed >= redZoneThreshold) return "CRITICAL";
  if (percentageUsed >= warningThreshold) return "WARNING";
  return null;
}

/**
 * Evaluates a user's current month expenses against their monthly budget cap
 * and dispatches tiered multi-channel alerts (Email, Telegram, WhatsApp, Web Push)
 * when entering Warning (80%+), Red-Zone Critical (90%+), or Exhausted (100%+).
 */
export async function evaluateBudgetAlert({
  userId,
  accountId = null,
  forceTest = false,
}) {
  const budget = await withDbRetry(() =>
    db.budget.findUnique({
      where: { userId },
      include: {
        user: {
          include: {
            accounts: true,
            alertChannelConfig: true,
          },
        },
      },
    })
  );

  if (!budget || !budget.user) {
    return { triggered: false, reason: "No budget configured" };
  }

  const budgetAmount = Number(budget.amount);
  if (!Number.isFinite(budgetAmount) || budgetAmount <= 0) {
    return { triggered: false, reason: "Invalid budget amount" };
  }

  const targetAccount =
    (accountId && budget.user.accounts.find((a) => a.id === accountId)) ||
    budget.user.accounts.find((a) => a.isDefault) ||
    budget.user.accounts[0];

  const now = new Date();
  const { startOfMonth, endOfMonth } = getMonthBounds(now);
  const monthKey = getMonthKey(now);

  const expensesAgg = await withDbRetry(() =>
    db.transaction.aggregate({
      where: {
        userId,
        type: "EXPENSE",
        ...(targetAccount ? { accountId: targetAccount.id } : {}),
        date: {
          gte: startOfMonth,
          lte: endOfMonth,
        },
      },
      _sum: {
        amount: true,
      },
    })
  );

  const totalExpenses = expensesAgg._sum.amount
    ? Number(expensesAgg._sum.amount)
    : 0;
  const percentageUsed = (totalExpenses / budgetAmount) * 100;

  const warningThreshold = budget.warningThreshold ?? 80;
  const redZoneThreshold = budget.redZoneThreshold ?? 90;

  let level = determineAlertLevel(
    percentageUsed,
    warningThreshold,
    redZoneThreshold
  );

  if (forceTest && !level) {
    level = percentageUsed >= 50 ? "CRITICAL" : "WARNING";
  }

  if (!level) {
    return {
      triggered: false,
      percentageUsed,
      reason: "Budget utilization is within safe zone",
    };
  }

  const alreadySentThisMonth = budget.lastAlertMonth === monthKey;
  const previousRank = TIER_RANK[budget.lastAlertLevel] || 0;
  const currentRank = TIER_RANK[level] || 0;

  if (!forceTest && alreadySentThisMonth && currentRank <= previousRank) {
    return {
      triggered: false,
      percentageUsed,
      level,
      reason: `Alert for tier ${level} already dispatched this month`,
    };
  }

  if (!forceTest) {
    const existingSentLog = await withDbRetry(() =>
      db.budgetAlertLog.findFirst({
        where: {
          budgetId: budget.id,
          monthKey,
          level,
          status: "SENT",
        },
        select: { id: true },
      })
    );
    if (existingSentLog) {
      return {
        triggered: false,
        percentageUsed,
        level,
        reason: `Alert for tier ${level} already dispatched this month`,
      };
    }
  }

  const daysInMonth = endOfMonth.getDate();
  const dayOfMonth = Math.max(1, now.getDate());
  const daysRemaining = Math.max(0, daysInMonth - dayOfMonth);
  const projectedSpend = (totalExpenses / dayOfMonth) * daysInMonth;
  const currency = budget.user.currency || "INR";

  const subjectPrefix =
    level === "EXHAUSTED"
      ? "CRITICAL: Monthly Budget Exhausted"
      : level === "CRITICAL"
        ? "RED ZONE ALERT: Monthly Budget Almost Exhausted"
        : "Budget Warning: 80%+ Cap Utilized";

  const subject = `${forceTest ? "[TEST] " : ""}${subjectPrefix} (${percentageUsed.toFixed(1)}%)`;
  const textSummary = `Account: ${targetAccount?.name || "All Accounts"}\nSpent: ${formatCurrency(totalExpenses, currency)} / ${formatCurrency(budgetAmount, currency)}\nProjected Month-End: ${formatCurrency(projectedSpend, currency)}`;

  const dispatchResult = await dispatchMultiChannelAlert({
    user: budget.user,
    subject,
    textSummary,
    channelConfig: budget.user.alertChannelConfig,
    metadata: { level, percentageUsed, monthKey },
    reactEmail: EmailTemplate({
      userName: budget.user.name || "there",
      type: "budget-alert",
      data: {
        level,
        percentageUsed,
        budgetAmount,
        totalExpenses,
        accountName: targetAccount?.name || "All Accounts",
        projectedSpend,
        daysRemaining,
        currency,
      },
    }),
  });

  // Persist audit log for every attempted channel
  await withDbRetry(() =>
    db.budgetAlertLog.createMany({
      data: dispatchResult.deliveries.map((delivery) => ({
        budgetId: budget.id,
        userId,
        level,
        channel: delivery.channel || "EMAIL",
        percentage: Number(percentageUsed.toFixed(2)),
        spentAmount: totalExpenses,
        budgetAmount,
        status: delivery.success
          ? "SENT"
          : delivery.skipped
            ? "SKIPPED"
            : "FAILED",
        providerId: delivery.providerId || null,
        errorMessage: delivery.success
          ? null
          : String(delivery.error || "Unknown error"),
        monthKey,
      })),
    })
  );

  // Advance alert state if at least one active channel succeeded
  if (dispatchResult.anySucceeded && !forceTest) {
    await withDbRetry(() =>
      db.budget.update({
        where: { id: budget.id },
        data: {
          lastAlertSent: now,
          lastAlertLevel: level,
          lastAlertMonth: monthKey,
        },
      })
    );
  }

  return {
    triggered: dispatchResult.anySucceeded,
    level,
    percentageUsed,
    deliveries: dispatchResult.deliveries,
    emailResult: dispatchResult.primaryResult,
  };
}
