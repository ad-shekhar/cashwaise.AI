import { db, withDbRetry } from "@/lib/prisma";
import { sendEmail } from "@/actions/send-email";
import EmailTemplate from "@/emails/template";
import { getMonthBounds, getMonthKey } from "@/lib/format";

const TIER_RANK = {
  WARNING: 1,
  CRITICAL: 2,
  EXHAUSTED: 3,
};

function determineAlertLevel(percentageUsed, warningThreshold = 80, redZoneThreshold = 90) {
  if (percentageUsed >= 100) return "EXHAUSTED";
  if (percentageUsed >= redZoneThreshold) return "CRITICAL";
  if (percentageUsed >= warningThreshold) return "WARNING";
  return null;
}

/**
 * Evaluates a user's current month expenses against their monthly budget cap
 * and dispatches a tiered Resend alert when entering Warning (80%+),
 * Red-Zone Critical (90%+), or Exhausted (100%+) tiers.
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

  const daysInMonth = endOfMonth.getDate();
  const dayOfMonth = Math.max(1, now.getDate());
  const daysRemaining = Math.max(0, daysInMonth - dayOfMonth);
  const projectedSpend = (totalExpenses / dayOfMonth) * daysInMonth;

  const subjectPrefix =
    level === "EXHAUSTED"
      ? "CRITICAL: Monthly Budget Exhausted"
      : level === "CRITICAL"
        ? "RED ZONE ALERT: Monthly Budget Almost Exhausted"
        : "Budget Warning: 80%+ Cap Utilized";

  const emailResult = await sendEmail({
    to: budget.user.email,
    subject: `${forceTest ? "[TEST] " : ""}${subjectPrefix} (${percentageUsed.toFixed(1)}%)`,
    react: EmailTemplate({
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
        currency: budget.user.currency || "INR",
      },
    }),
  });

  // Persist immutable delivery audit log
  await withDbRetry(() =>
    db.budgetAlertLog.create({
      data: {
        budgetId: budget.id,
        userId,
        level,
        percentage: Number(percentageUsed.toFixed(2)),
        spentAmount: totalExpenses,
        budgetAmount,
        status: emailResult.success ? "SENT" : "FAILED",
        providerId: emailResult.id || null,
        errorMessage: emailResult.success ? null : String(emailResult.error || "Unknown error"),
        monthKey,
      },
    })
  );

  // Only advance alert state if Resend actually accepted the email
  if (emailResult.success && !forceTest) {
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
    triggered: emailResult.success,
    level,
    percentageUsed,
    emailResult,
  };
}
