import { Prisma } from "@prisma/client";
import { inngest } from "./client";
import { db } from "@/lib/prisma";
import EmailTemplate from "@/emails/template";
import { sendEmail } from "@/actions/send-email";
import { generateMonthlyAIInsights } from "@/lib/ai/gemini";
import { evaluateBudgetAlert } from "@/lib/services/budget-alert";
import { computePersonalInflationSnapshot } from "@/lib/finance/inflation";
import { detectAnomaliesFromTransactions } from "@/lib/finance/anomalies";
import { getMonthKey } from "@/lib/format";

// 1. Recurring Transaction Processing with Throttling
export const processRecurringTransaction = inngest.createFunction(
  {
    id: "process-recurring-transaction",
    name: "Process Recurring Transaction",
    throttle: {
      limit: 10,
      period: "1m",
      key: "event.data.userId",
    },
  },
  { event: "transaction.recurring.process" },
  async ({ event, step }) => {
    if (!event?.data?.transactionId || !event?.data?.userId) {
      return { error: "Missing required event data" };
    }

    await step.run("process-transaction", async () => {
      const transaction = await db.transaction.findUnique({
        where: {
          id: event.data.transactionId,
          userId: event.data.userId,
        },
        include: {
          account: true,
        },
      });

      if (!transaction || !isTransactionDue(transaction)) return;

      await db.$transaction(async (tx) => {
        const amountDec = new Prisma.Decimal(transaction.amount);

        await tx.transaction.create({
          data: {
            type: transaction.type,
            amount: amountDec,
            description: `${transaction.description || transaction.category} (Recurring)`,
            merchantName: transaction.merchantName,
            date: new Date(),
            category: transaction.category,
            source: "MANUAL",
            userId: transaction.userId,
            accountId: transaction.accountId,
            isRecurring: false,
          },
        });

        const balanceChange =
          transaction.type === "EXPENSE" ? amountDec.negated() : amountDec;

        await tx.account.update({
          where: { id: transaction.accountId, userId: transaction.userId },
          data: { balance: { increment: balanceChange } },
        });

        await tx.transaction.update({
          where: { id: transaction.id, userId: transaction.userId },
          data: {
            lastProcessed: new Date(),
            nextRecurringDate: calculateNextRecurringDate(
              new Date(),
              transaction.recurringInterval
            ),
          },
        });
      });

      if (transaction.type === "EXPENSE") {
        await evaluateBudgetAlert({
          userId: transaction.userId,
          accountId: transaction.accountId,
        });
      }
    });
  }
);

// 2. Trigger Due Recurring Transactions Daily
export const triggerRecurringTransactions = inngest.createFunction(
  {
    id: "trigger-recurring-transactions",
    name: "Trigger Recurring Transactions",
  },
  { cron: "0 0 * * *" },
  async ({ step }) => {
    const recurringTransactions = await step.run(
      "fetch-recurring-transactions",
      async () => {
        return await db.transaction.findMany({
          where: {
            isRecurring: true,
            status: "COMPLETED",
            OR: [
              { lastProcessed: null },
              {
                nextRecurringDate: {
                  lte: new Date(),
                },
              },
            ],
          },
        });
      }
    );

    if (recurringTransactions.length > 0) {
      const events = recurringTransactions.map((transaction) => ({
        name: "transaction.recurring.process",
        data: {
          transactionId: transaction.id,
          userId: transaction.userId,
        },
      }));

      await inngest.send(events);
    }

    return { triggered: recurringTransactions.length };
  }
);

// 3. Monthly Executive Report Generation
export const generateMonthlyReports = inngest.createFunction(
  {
    id: "generate-monthly-reports",
    name: "Generate Monthly Reports",
  },
  { cron: "0 0 1 * *" },
  async ({ step }) => {
    const users = await step.run("fetch-users", async () => {
      return await db.user.findMany({
        include: { accounts: true },
      });
    });

    for (const user of users) {
      await step.run(`generate-report-${user.id}`, async () => {
        const lastMonth = new Date();
        lastMonth.setMonth(lastMonth.getMonth() - 1);

        const stats = await getMonthlyStats(user.id, lastMonth);
        const monthName = lastMonth.toLocaleString("default", {
          month: "long",
          year: "numeric",
        });

        const inflationSnapshot = computePersonalInflationSnapshot({
          accounts: user.accounts.map((a) => ({
            ...a,
            balance: Number(a.balance),
          })),
          transactions: stats.rawTransactions,
          headlineCpi: user.inflationBenchmark || 5.5,
        });

        const insights = await generateMonthlyAIInsights({
          stats,
          month: monthName,
          personalInflationRate: inflationSnapshot.personalInflationRate,
          currency: user.currency || "INR",
        });

        await sendEmail({
          to: user.email,
          subject: `CashWise.AI Monthly Wealth & Inflation Brief — ${monthName}`,
          react: EmailTemplate({
            userName: user.name || "there",
            type: "monthly-report",
            data: {
              stats: {
                totalExpenses: stats.totalExpenses,
                totalIncome: stats.totalIncome,
                byCategory: stats.byCategory,
              },
              month: monthName,
              insights,
              currency: user.currency || "INR",
            },
          }),
        });
      });
    }

    return { processed: users.length };
  }
);

// 4. Scheduled Budget Red-Zone Safety Net
export const checkBudgetAlerts = inngest.createFunction(
  {
    id: "check-budget-alerts",
    name: "Check Budget Alerts",
  },
  { cron: "0 */6 * * *" },
  async ({ step }) => {
    const budgets = await step.run("fetch-budgets", async () => {
      return await db.budget.findMany({
        include: {
          user: {
            include: {
              accounts: {
                where: { isDefault: true },
              },
            },
          },
        },
      });
    });

    const results = [];
    for (const budget of budgets) {
      const defaultAccount = budget.user?.accounts?.[0];
      const res = await step.run(`check-budget-${budget.id}`, async () => {
        return await evaluateBudgetAlert({
          userId: budget.userId,
          accountId: defaultAccount?.id || null,
        });
      });
      results.push({ budgetId: budget.id, ...res });
    }

    return { checked: budgets.length, results };
  }
);

// 5. Idempotent Monthly Personal CPI & Cash-Drag Snapshot Job
export const captureMonthlyCpiSnapshots = inngest.createFunction(
  {
    id: "capture-monthly-cpi-snapshots",
    name: "Capture Monthly CPI Snapshots",
  },
  { cron: "5 0 1 * *" },
  async ({ step }) => {
    const users = await step.run("fetch-users-for-cpi", async () => {
      return await db.user.findMany({
        include: { accounts: true },
      });
    });

    const now = new Date();
    const lookbackStart = new Date(now);
    lookbackStart.setDate(now.getDate() - 365);
    const monthKey = getMonthKey(now);

    for (const user of users) {
      await step.run(`snapshot-cpi-${user.id}-${monthKey}`, async () => {
        const transactions = await db.transaction.findMany({
          where: {
            userId: user.id,
            date: { gte: lookbackStart },
          },
          orderBy: { date: "desc" },
        });

        const snapshot = computePersonalInflationSnapshot({
          accounts: user.accounts.map((a) => ({
            ...a,
            balance: a.balance.toString(),
          })),
          transactions: transactions.map((t) => ({
            ...t,
            amount: t.amount.toString(),
          })),
          headlineCpi: user.inflationBenchmark || 5.5,
          referenceDate: now,
        });

        await db.cPISnapshot.upsert({
          where: {
            userId_monthKey: {
              userId: user.id,
              monthKey,
            },
          },
          update: {
            personalCpi: snapshot.personalInflationRate,
            rolling3mCpi: snapshot.windows["3M"].personalCpi,
            rolling6mCpi: snapshot.windows["6M"].personalCpi,
            rollingYoyCpi: snapshot.windows.YOY.personalCpi,
            headlineCpi: snapshot.headlineCpi,
            idleCashBalance: new Prisma.Decimal(
              snapshot.idleCashBalance.toFixed(2)
            ),
            cashDragMonthly: new Prisma.Decimal(
              snapshot.monthlyPurchasingPowerLoss.toFixed(2)
            ),
            cashDragAnnual: new Prisma.Decimal(
              snapshot.annualPurchasingPowerLoss.toFixed(2)
            ),
            categoryWeightsJson: snapshot.basketBreakdown,
            historyStatus: snapshot.historyStatus,
          },
          create: {
            userId: user.id,
            monthKey,
            personalCpi: snapshot.personalInflationRate,
            rolling3mCpi: snapshot.windows["3M"].personalCpi,
            rolling6mCpi: snapshot.windows["6M"].personalCpi,
            rollingYoyCpi: snapshot.windows.YOY.personalCpi,
            headlineCpi: snapshot.headlineCpi,
            idleCashBalance: new Prisma.Decimal(
              snapshot.idleCashBalance.toFixed(2)
            ),
            cashDragMonthly: new Prisma.Decimal(
              snapshot.monthlyPurchasingPowerLoss.toFixed(2)
            ),
            cashDragAnnual: new Prisma.Decimal(
              snapshot.annualPurchasingPowerLoss.toFixed(2)
            ),
            categoryWeightsJson: snapshot.basketBreakdown,
            historyStatus: snapshot.historyStatus,
          },
        });
      });
    }

    return { snapshotsCaptured: users.length, monthKey };
  }
);

// 6. Idempotent Account Anomaly Detection Cron
export const detectAccountAnomalies = inngest.createFunction(
  {
    id: "detect-account-anomalies",
    name: "Detect Account Anomalies",
  },
  { cron: "0 */12 * * *" },
  async ({ step }) => {
    const users = await step.run("fetch-users-for-anomalies", async () => {
      return await db.user.findMany({
        select: { id: true },
      });
    });

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 180);

    let totalCreated = 0;
    for (const user of users) {
      const createdCount = await step.run(
        `scan-anomalies-${user.id}`,
        async () => {
          const transactions = await db.transaction.findMany({
            where: {
              userId: user.id,
              type: "EXPENSE",
              date: { gte: cutoff },
            },
            orderBy: { date: "asc" },
          });

          const findings = detectAnomaliesFromTransactions({
            userId: user.id,
            transactions: transactions.map((t) => ({
              ...t,
              amount: t.amount.toString(),
            })),
          });

          if (findings.length === 0) return 0;

          const res = await db.anomalyAlert.createMany({
            data: findings.map((f) => ({
              userId: f.userId,
              accountId: f.accountId,
              transactionId: f.transactionId,
              type: f.type,
              severity: f.severity,
              fingerprint: f.fingerprint,
              title: f.title,
              summary: f.summary,
              amountImpact: new Prisma.Decimal(f.amountImpact.toFixed(2)),
              status: "OPEN",
            })),
            skipDuplicates: true,
          });

          return res.count;
        }
      );
      totalCreated += createdCount;
    }

    return { scannedUsers: users.length, newlyDetected: totalCreated };
  }
);

function isTransactionDue(transaction) {
  if (!transaction.lastProcessed) return true;
  const today = new Date();
  const nextDue = new Date(transaction.nextRecurringDate);
  return nextDue <= today;
}

function calculateNextRecurringDate(date, interval) {
  const next = new Date(date);
  switch (interval) {
    case "DAILY":
      next.setDate(next.getDate() + 1);
      break;
    case "WEEKLY":
      next.setDate(next.getDate() + 7);
      break;
    case "MONTHLY":
      next.setMonth(next.getMonth() + 1);
      break;
    case "YEARLY":
      next.setFullYear(next.getFullYear() + 1);
      break;
  }
  return next;
}

async function getMonthlyStats(userId, month) {
  const startDate = new Date(month.getFullYear(), month.getMonth(), 1, 0, 0, 0, 0);
  const endDate = new Date(
    month.getFullYear(),
    month.getMonth() + 1,
    0,
    23,
    59,
    59,
    999
  );

  const transactions = await db.transaction.findMany({
    where: {
      userId,
      date: {
        gte: startDate,
        lte: endDate,
      },
    },
  });

  const summary = transactions.reduce(
    (stats, t) => {
      const amount = Number(t.amount);
      if (t.type === "EXPENSE") {
        stats.totalExpenses += amount;
        stats.byCategory[t.category] =
          (stats.byCategory[t.category] || 0) + amount;
      } else {
        stats.totalIncome += amount;
      }
      return stats;
    },
    {
      totalExpenses: 0,
      totalIncome: 0,
      byCategory: {},
      transactionCount: transactions.length,
    }
  );

  return {
    ...summary,
    rawTransactions: transactions.map((t) => ({
      ...t,
      amount: Number(t.amount),
    })),
  };
}
