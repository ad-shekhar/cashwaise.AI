import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db, withDbRetry } from "../../prisma.js";
import { getMonthBounds } from "../../format.js";

const Decimal = Prisma.Decimal;
const ZERO = new Decimal(0);
const HUNDRED = new Decimal(100);

export const getCashflowInputSchema = z.object({
  windowDays: z.coerce.number().int().min(7).max(365).default(30),
});

export async function getCashflowTool({ userId, args = {} }) {
  const { windowDays } = getCashflowInputSchema.parse(args);
  const now = new Date();
  const windowStart = new Date(now);
  windowStart.setDate(now.getDate() - windowDays);
  const { startOfMonth, endOfMonth } = getMonthBounds(now);

  const [accounts, transactions, budget] = await Promise.all([
    withDbRetry(() =>
      db.account.findMany({
        where: { userId },
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      })
    ),
    withDbRetry(() =>
      db.transaction.findMany({
        where: {
          userId,
          date: {
            gte: windowStart < startOfMonth ? windowStart : startOfMonth,
          },
        },
        orderBy: { date: "desc" },
      })
    ),
    withDbRetry(() => db.budget.findUnique({ where: { userId } })),
  ]);

  let totalInflow = ZERO;
  let totalOutflow = ZERO;
  let mtdSpend = ZERO;
  const categoryTotals = {};

  for (const txn of transactions) {
    const amt = new Decimal(txn.amount);
    const txnDate = new Date(txn.date);

    if (txnDate >= windowStart) {
      if (txn.type === "INCOME") {
        totalInflow = totalInflow.plus(amt);
      } else {
        totalOutflow = totalOutflow.plus(amt);
        const cat = txn.category || "other-expense";
        categoryTotals[cat] = (categoryTotals[cat] || ZERO).plus(amt);
      }
    }

    if (
      txn.type === "EXPENSE" &&
      txnDate >= startOfMonth &&
      txnDate <= endOfMonth
    ) {
      mtdSpend = mtdSpend.plus(amt);
    }
  }

  let idleCash = ZERO;
  let investedAssets = ZERO;
  let creditDebt = ZERO;

  for (const acc of accounts) {
    const bal = new Decimal(acc.balance);
    if (acc.type === "CURRENT" || acc.type === "SAVINGS") {
      idleCash = idleCash.plus(bal);
    } else if (acc.type === "DEMAT" || acc.type === "INVESTMENT") {
      investedAssets = investedAssets.plus(bal);
    } else if (acc.type === "CREDIT") {
      creditDebt = creditDebt.plus(bal);
    }
  }

  const netWorth = idleCash.plus(investedAssets).minus(creditDebt);
  const netCashflow = totalInflow.minus(totalOutflow);
  const savingsRate = totalInflow.greaterThan(ZERO)
    ? Number(netCashflow.div(totalInflow).times(HUNDRED).toFixed(1))
    : 0;

  const budgetCap = budget ? new Decimal(budget.amount) : ZERO;
  const budgetPercentUsed = budgetCap.greaterThan(ZERO)
    ? Number(mtdSpend.div(budgetCap).times(HUNDRED).toFixed(1))
    : 0;

  const daysInMonth = endOfMonth.getDate();
  const dayOfMonth = Math.max(1, now.getDate());
  const daysRemaining = Math.max(1, daysInMonth - dayOfMonth);
  const projectedMonthEndSpend = mtdSpend.div(dayOfMonth).times(daysInMonth);
  const remainingCap = budgetCap.minus(mtdSpend);
  const dailySafeAllowance = remainingCap.greaterThan(ZERO)
    ? remainingCap.div(daysRemaining)
    : ZERO;

  const topExpenseCategories = Object.entries(categoryTotals)
    .map(([category, dec]) => ({
      category,
      amount: Number(dec.toFixed(2)),
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 6);

  return {
    windowDays,
    totalInflow: Number(totalInflow.toFixed(2)),
    totalOutflow: Number(totalOutflow.toFixed(2)),
    netCashflow: Number(netCashflow.toFixed(2)),
    savingsRate,
    currentMonthSpend: Number(mtdSpend.toFixed(2)),
    budgetCap: Number(budgetCap.toFixed(2)),
    budgetPercentUsed,
    projectedMonthEndSpend: Number(projectedMonthEndSpend.toFixed(2)),
    dailySafeAllowance: Number(dailySafeAllowance.toFixed(2)),
    accountCount: accounts.length,
    idleCash: Number(idleCash.toFixed(2)),
    investedAssets: Number(investedAssets.toFixed(2)),
    creditDebt: Number(creditDebt.toFixed(2)),
    netWorth: Number(netWorth.toFixed(2)),
    topExpenseCategories,
  };
}
