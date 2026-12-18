"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { request } from "@arcjet/next";
import { db, serializeRecord, withDbRetry } from "@/lib/prisma";
import { requireAuthUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/arcjet";
import {
  alertChannelConfigSchema,
  anomalyStatusUpdateSchema,
} from "@/app/lib/schema";
import { detectAnomaliesFromTransactions } from "@/lib/finance/anomalies";
import { assertEntitlement } from "@/lib/billing/entitlements";
import { getFriendlyErrorMessage } from "@/lib/errors";

export async function getGuardrailsOverview() {
  const { user } = await requireAuthUser();

  const [channelConfig, anomalies] = await Promise.all([
    withDbRetry(() =>
      db.alertChannelConfig.findUnique({ where: { userId: user.id } })
    ),
    withDbRetry(() =>
      db.anomalyAlert.findMany({
        where: { userId: user.id, status: "OPEN" },
        orderBy: { createdAt: "desc" },
        take: 10,
      })
    ),
  ]);

  return {
    channelConfig: channelConfig || {
      emailEnabled: true,
      whatsappEnabled: false,
      whatsappPhone: "",
      telegramEnabled: false,
      telegramChatId: "",
      webPushEnabled: false,
      webPushEndpoint: "",
    },
    anomalies: anomalies.map(serializeRecord),
  };
}

export async function runAnomalyScanNow() {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 180);

    const transactions = await withDbRetry(() =>
      db.transaction.findMany({
        where: {
          userId: user.id,
          type: "EXPENSE",
          date: { gte: cutoff },
        },
        orderBy: { date: "asc" },
      })
    );

    const findings = detectAnomaliesFromTransactions({
      userId: user.id,
      transactions: transactions.map((t) => ({
        ...t,
        amount: t.amount.toString(),
      })),
    });

    let newlyDetected = 0;
    if (findings.length > 0) {
      const res = await withDbRetry(() =>
        db.anomalyAlert.createMany({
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
        })
      );
      newlyDetected = res.count;
    }

    const openCount = await withDbRetry(() =>
      db.anomalyAlert.count({ where: { userId: user.id, status: "OPEN" } })
    );

    revalidatePath("/dashboard");
    return { success: true, newlyDetected, openCount };
  } catch (error) {
    console.error("[runAnomalyScanNow] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to scan for anomalies"),
    };
  }
}

export async function updateAlertChannels(rawData) {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const parsed = alertChannelConfigSchema.parse(rawData);

    if (
      parsed.whatsappEnabled ||
      parsed.telegramEnabled ||
      parsed.webPushEnabled
    ) {
      const check = await assertEntitlement({
        userId: user.id,
        feature: "multiChannelAlerts",
      });
      if (!check.allowed) {
        return { success: false, error: check.upgradeMessage };
      }
    }

    const config = await withDbRetry(() =>
      db.alertChannelConfig.upsert({
        where: { userId: user.id },
        update: {
          emailEnabled: parsed.emailEnabled,
          whatsappEnabled: parsed.whatsappEnabled,
          whatsappPhone: parsed.whatsappPhone || null,
          telegramEnabled: parsed.telegramEnabled,
          telegramChatId: parsed.telegramChatId || null,
          webPushEnabled: parsed.webPushEnabled,
          webPushEndpoint: parsed.webPushEndpoint || null,
        },
        create: {
          userId: user.id,
          emailEnabled: parsed.emailEnabled,
          whatsappEnabled: parsed.whatsappEnabled,
          whatsappPhone: parsed.whatsappPhone || null,
          telegramEnabled: parsed.telegramEnabled,
          telegramChatId: parsed.telegramChatId || null,
          webPushEnabled: parsed.webPushEnabled,
          webPushEndpoint: parsed.webPushEndpoint || null,
        },
      })
    );

    revalidatePath("/dashboard");
    return { success: true, data: config };
  } catch (error) {
    console.error("[updateAlertChannels] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to save notification channels"),
    };
  }
}

export async function updateAnomalyStatus(rawData) {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const parsed = anomalyStatusUpdateSchema.parse(rawData);

    const res = await withDbRetry(() =>
      db.anomalyAlert.updateMany({
        where: { id: parsed.id, userId: user.id },
        data: { status: parsed.status },
      })
    );

    if (res.count === 0) {
      return { success: false, error: "Anomaly record not found." };
    }

    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    console.error("[updateAnomalyStatus] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to update anomaly status"),
    };
  }
}
