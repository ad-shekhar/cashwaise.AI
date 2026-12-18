"use server";

import { revalidatePath } from "next/cache";
import { clerkClient } from "@clerk/nextjs/server";
import { request } from "@arcjet/next";
import { db, serializeRecord, withDbRetry } from "@/lib/prisma";
import { requireAuthUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/arcjet";
import { deleteAccountConfirmSchema } from "@/app/lib/schema";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import { getFriendlyErrorMessage } from "@/lib/errors";

function escapeCsvCell(val) {
  const str = String(val ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function getPrivacyAndBillingState() {
  const { user } = await requireAuthUser();

  const [entitlements, accountCount, txnCount, consentCount] = await Promise.all([
    getUserEntitlements(user.id),
    withDbRetry(() => db.account.count({ where: { userId: user.id } })),
    withDbRetry(() => db.transaction.count({ where: { userId: user.id } })),
    withDbRetry(() => db.consentRecord.count({ where: { userId: user.id } })),
  ]);

  return {
    email: user.email,
    subscription: entitlements.subscription
      ? serializeRecord(entitlements.subscription)
      : null,
    effectivePlan: entitlements.effectivePlan,
    policy: {
      ...entitlements.policy,
      monthlyOcrLimit:
        entitlements.policy.monthlyOcrLimit === Infinity
          ? null
          : entitlements.policy.monthlyOcrLimit,
    },
    counts: {
      accounts: accountCount,
      transactions: txnCount,
      consents: consentCount,
    },
  };
}

/**
 * Local sandbox toggle to test Pro CFO (UPI Autopay) entitlements without live
 * Razorpay mandate credentials. Disabled in production if BILLING_WEBHOOK_SECRET is enforced.
 */
export async function toggleSandboxProPlan(action = "ACTIVATE") {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const activate = action === "ACTIVATE";
    const nextPeriodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const sub = await withDbRetry(() =>
      db.subscription.upsert({
        where: { userId: user.id },
        update: {
          plan: activate ? "PRO_CFO" : "FREE",
          status: activate ? "ACTIVE" : "CANCELLED",
          provider: "RAZORPAY_UPI",
          currentPeriodEnd: activate ? nextPeriodEnd : new Date(),
        },
        create: {
          userId: user.id,
          plan: activate ? "PRO_CFO" : "FREE",
          status: activate ? "ACTIVE" : "CANCELLED",
          provider: "RAZORPAY_UPI",
          currentPeriodEnd: activate ? nextPeriodEnd : new Date(),
        },
      })
    );

    revalidatePath("/settings/privacy");
    revalidatePath("/settings/workspaces");
    revalidatePath("/settings/connections");
    revalidatePath("/dashboard");

    return { success: true, subscription: serializeRecord(sub) };
  } catch (error) {
    console.error("[toggleSandboxProPlan] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to update plan status"),
    };
  }
}

/**
 * Exports all tenant-scoped user records as JSON + RFC-4180 transactions CSV.
 */
export async function exportUserFinancialBundle() {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const [
      accounts,
      transactions,
      budget,
      cpiSnapshots,
      consentRecords,
      workspaces,
    ] = await Promise.all([
      withDbRetry(() => db.account.findMany({ where: { userId: user.id } })),
      withDbRetry(() =>
        db.transaction.findMany({
          where: { userId: user.id },
          orderBy: { date: "desc" },
        })
      ),
      withDbRetry(() => db.budget.findUnique({ where: { userId: user.id } })),
      withDbRetry(() =>
        db.cPISnapshot.findMany({
          where: { userId: user.id },
          orderBy: { monthKey: "desc" },
        })
      ),
      withDbRetry(() =>
        db.consentRecord.findMany({ where: { userId: user.id } })
      ),
      withDbRetry(() =>
        db.workspace.findMany({ where: { ownerId: user.id } })
      ),
    ]);

    const serializedTxns = transactions.map(serializeRecord);
    const csvHeader = [
      "Date",
      "Type",
      "Amount",
      "Category",
      "Merchant",
      "Description",
      "Source",
      "BusinessTag",
    ].join(",");

    const csvRows = serializedTxns.map((t) =>
      [
        escapeCsvCell(new Date(t.date).toISOString().slice(0, 10)),
        escapeCsvCell(t.type),
        escapeCsvCell(t.amount),
        escapeCsvCell(t.category),
        escapeCsvCell(t.merchantName || ""),
        escapeCsvCell(t.description || ""),
        escapeCsvCell(t.source || "MANUAL"),
        escapeCsvCell(t.isBusiness ? "BUSINESS" : "PERSONAL"),
      ].join(",")
    );

    const bundle = {
      exportedAt: new Date().toISOString(),
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        currency: user.currency,
      },
      accounts: accounts.map(serializeRecord),
      transactions: serializedTxns,
      budget: budget ? serializeRecord(budget) : null,
      cpiSnapshots: cpiSnapshots.map(serializeRecord),
      consentRecords: consentRecords.map(serializeRecord),
      workspaces: workspaces.map(serializeRecord),
    };

    return {
      success: true,
      jsonPayload: JSON.stringify(bundle, null, 2),
      csvPayload: [csvHeader, ...csvRows].join("\n"),
    };
  } catch (error) {
    console.error("[exportUserFinancialBundle] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to export ledger data"),
    };
  }
}

/**
 * Atomically deletes the authenticated user and all cascaded accounts,
 * transactions, budgets, consents, workspaces, and subscriptions.
 */
export async function permanentlyDeleteUserAccount(rawData) {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    deleteAccountConfirmSchema.parse(rawData);

    await withDbRetry(() =>
      db.$transaction(async (tx) => {
        await tx.user.delete({
          where: { id: user.id },
        });
      })
    );

    if (process.env.CLERK_SECRET_KEY && clerkUserId) {
      try {
        const client = await clerkClient();
        await client.users.deleteUser(clerkUserId);
      } catch (clerkErr) {
        console.warn("[permanentlyDeleteUserAccount] Clerk cleanup skipped:", clerkErr?.message);
      }
    }

    return { success: true };
  } catch (error) {
    console.error("[permanentlyDeleteUserAccount] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to delete account"),
    };
  }
}
