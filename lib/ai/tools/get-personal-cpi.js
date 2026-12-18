import { z } from "zod";
import { db, withDbRetry } from "../../prisma.js";
import { computePersonalInflationSnapshot } from "../../finance/inflation.js";

export const getPersonalCpiInputSchema = z.object({
  window: z.enum(["3M", "6M", "YOY"]).default("3M"),
});

export async function getPersonalCpiTool({ userId, args = {} }) {
  const { window } = getPersonalCpiInputSchema.parse(args);
  const lookbackStart = new Date();
  lookbackStart.setDate(lookbackStart.getDate() - 365);

  const [user, accounts, transactions] = await Promise.all([
    withDbRetry(() =>
      db.user.findUnique({
        where: { id: userId },
        select: { inflationBenchmark: true, currency: true },
      })
    ),
    withDbRetry(() => db.account.findMany({ where: { userId } })),
    withDbRetry(() =>
      db.transaction.findMany({
        where: {
          userId,
          date: { gte: lookbackStart },
        },
        orderBy: { date: "desc" },
      })
    ),
  ]);

  const snap = computePersonalInflationSnapshot({
    accounts: accounts.map((a) => ({ ...a, balance: a.balance.toString() })),
    transactions: transactions.map((t) => ({
      ...t,
      amount: t.amount.toString(),
    })),
    headlineCpi: user?.inflationBenchmark ?? 5.5,
  });

  const selectedWindow = snap.windows[window] || snap.windows["3M"];

  return {
    currency: user?.currency || "INR",
    selectedWindow: window,
    personalInflationRate: selectedWindow.personalCpi,
    headlineCpi: snap.headlineCpi,
    inflationSpread: Number(
      (selectedWindow.personalCpi - snap.headlineCpi).toFixed(2)
    ),
    historyStatus: selectedWindow.historyStatus,
    historyDays: snap.historyDays,
    idleCashBalance: snap.idleCashBalance,
    assumedSavingsYield: snap.assumedSavingsYield,
    monthlyCashDrag: snap.monthlyPurchasingPowerLoss,
    annualCashDrag: snap.annualPurchasingPowerLoss,
    dailyCashDrag: snap.dailyCashDrag,
    recurringAttribution: snap.recurringAttribution,
    topDrivers: selectedWindow.breakdown.slice(0, 5),
  };
}
