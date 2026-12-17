"use server";

import { revalidatePath } from "next/cache";
import { db, serializeRecord, withDbRetry } from "@/lib/prisma";
import { requireAuthUser } from "@/lib/auth";
import { budgetSchema } from "@/app/lib/schema";
import { getMonthBounds, getMonthKey } from "@/lib/format";
import { evaluateBudgetAlert } from "@/lib/services/budget-alert";

export async function getCurrentBudget(accountId = null) {
  try {
    const { user } = await requireAuthUser();

    const budget = await withDbRetry(() =>
      db.budget.findUnique({
        where: { userId: user.id },
        include: {
          alertLogs: {
            orderBy: { createdAt: "desc" },
            take: 5,
          },
        },
      })
    );

    const { startOfMonth, endOfMonth } = getMonthBounds(new Date());

    const expenses = await withDbRetry(() =>
      db.transaction.aggregate({
        where: {
          userId: user.id,
          type: "EXPENSE",
          date: {
            gte: startOfMonth,
            lte: endOfMonth,
          },
          ...(accountId ? { accountId } : {}),
        },
        _sum: {
          amount: true,
        },
      })
    );

    return {
      budget: budget
        ? {
            ...serializeRecord(budget),
            alertLogs: (budget.alertLogs || []).map(serializeRecord),
          }
        : null,
      currentExpenses: expenses._sum.amount
        ? Number(expenses._sum.amount)
        : 0,
    };
  } catch (error) {
    console.error("[getCurrentBudget] Error:", error?.message);
    throw error;
  }
}

export async function updateBudget(input) {
  try {
    const { user } = await requireAuthUser();

    const payload =
      typeof input === "number" || typeof input === "string"
        ? { amount: input, warningThreshold: 80, redZoneThreshold: 90 }
        : input;

    const parsed = budgetSchema.parse(payload);
    const monthKey = getMonthKey(new Date());

    const existing = await withDbRetry(() =>
      db.budget.findUnique({ where: { userId: user.id } })
    );

    const budget = await withDbRetry(() =>
      db.budget.upsert({
        where: { userId: user.id },
        update: {
          amount: parsed.amount,
          warningThreshold: parsed.warningThreshold,
          redZoneThreshold: parsed.redZoneThreshold,
          // Reset monthly alert tier if the user increased their cap
          ...(existing && parsed.amount > Number(existing.amount)
            ? { lastAlertLevel: null, lastAlertMonth: monthKey }
            : {}),
        },
        create: {
          userId: user.id,
          amount: parsed.amount,
          warningThreshold: parsed.warningThreshold,
          redZoneThreshold: parsed.redZoneThreshold,
        },
      })
    );

    let alertResult = null;
    try {
      alertResult = await evaluateBudgetAlert({ userId: user.id });
    } catch (alertErr) {
      console.warn("[updateBudget] Immediate alert evaluation failed:", alertErr?.message);
    }

    revalidatePath("/dashboard");
    revalidatePath("/insights");

    return {
      success: true,
      data: serializeRecord(budget),
      alertResult,
    };
  } catch (error) {
    console.error("[updateBudget] Error:", error?.message);
    return { success: false, error: error.message || "Failed to update budget" };
  }
}

export async function triggerTestBudgetAlert() {
  try {
    const { user } = await requireAuthUser();
    const result = await evaluateBudgetAlert({
      userId: user.id,
      forceTest: true,
    });

    revalidatePath("/dashboard");

    if (!result.triggered) {
      return {
        success: false,
        error:
          result.emailResult?.error ||
          result.reason ||
          "Could not dispatch test alert",
      };
    }

    return {
      success: true,
      level: result.level,
      percentageUsed: result.percentageUsed,
      message: `Test ${result.level} alert sent to ${user.email}`,
    };
  } catch (error) {
    console.error("[triggerTestBudgetAlert] Error:", error?.message);
    return { success: false, error: error.message || "Test alert failed" };
  }
}
