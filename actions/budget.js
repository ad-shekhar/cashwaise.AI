"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { request } from "@arcjet/next";
import { db, serializeRecord, withDbRetry } from "@/lib/prisma";
import { requireAuthUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/arcjet";
import { budgetSchema, uuidSchema } from "@/app/lib/schema";
import { getMonthBounds, getMonthKey } from "@/lib/format";
import { evaluateBudgetAlert } from "@/lib/services/budget-alert";
import { getFriendlyErrorMessage } from "@/lib/errors";

export async function getCurrentBudget(accountId = null) {
  try {
    const { user } = await requireAuthUser();

    let scopedAccountId = null;
    if (accountId) {
      const parsedId = uuidSchema.parse(accountId);
      const owned = await withDbRetry(() =>
        db.account.findFirst({
          where: { id: parsedId, userId: user.id },
          select: { id: true },
        })
      );
      if (owned) {
        scopedAccountId = owned.id;
      }
    }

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
          ...(scopedAccountId ? { accountId: scopedAccountId } : {}),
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
    const { clerkUserId, user } = await requireAuthUser();

    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const payload =
      typeof input === "number" || typeof input === "string"
        ? { amount: input, warningThreshold: 80, redZoneThreshold: 90 }
        : input;

    const parsed = budgetSchema.parse(payload);
    const amountDec = new Prisma.Decimal(parsed.amount.toFixed(2));
    const monthKey = getMonthKey(new Date());

    const budget = await withDbRetry(() =>
      db.$transaction(async (tx) => {
        const existing = await tx.budget.findUnique({
          where: { userId: user.id },
        });

        const capRaised =
          existing && amountDec.greaterThan(new Prisma.Decimal(existing.amount));

        return await tx.budget.upsert({
          where: { userId: user.id },
          update: {
            amount: amountDec,
            warningThreshold: parsed.warningThreshold,
            redZoneThreshold: parsed.redZoneThreshold,
            ...(capRaised
              ? { lastAlertLevel: null, lastAlertMonth: monthKey }
              : {}),
          },
          create: {
            userId: user.id,
            amount: amountDec,
            warningThreshold: parsed.warningThreshold,
            redZoneThreshold: parsed.redZoneThreshold,
          },
        });
      })
    );

    let alertResult = null;
    try {
      alertResult = await evaluateBudgetAlert({ userId: user.id });
    } catch (alertErr) {
      console.error("[updateBudget] Immediate alert evaluation failed:", alertErr?.message);
      alertResult = {
        triggered: false,
        degraded: true,
        error: alertErr?.message || "Alert check failed",
      };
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
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to update budget"),
    };
  }
}

export async function triggerTestBudgetAlert() {
  try {
    const { clerkUserId, user } = await requireAuthUser();

    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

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
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Test alert failed"),
    };
  }
}
