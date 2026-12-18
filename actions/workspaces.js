"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { request } from "@arcjet/next";
import { db, serializeRecord, withDbRetry } from "@/lib/prisma";
import { requireAuthUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/arcjet";
import {
  toggleBusinessTagSchema,
  workspaceAccountAssignSchema,
  workspaceBudgetSchema,
  workspaceCreateSchema,
  workspaceMemberInviteSchema,
} from "@/app/lib/schema";
import {
  ensurePersonalWorkspace,
  requireWorkspaceAccess,
} from "@/lib/workspaces";
import { estimateFreelancerTaxes } from "@/lib/finance/tax-estimator";
import { assertEntitlement } from "@/lib/billing/entitlements";
import { getMonthBounds } from "@/lib/format";
import { getFriendlyErrorMessage } from "@/lib/errors";

export async function getWorkspacesAndTaxOverview() {
  const { user } = await requireAuthUser();
  await ensurePersonalWorkspace(user.id);

  const { startOfMonth, endOfMonth } = getMonthBounds(new Date());

  const [memberships, accounts, transactions] = await Promise.all([
    withDbRetry(() =>
      db.workspaceMember.findMany({
        where: { userId: user.id },
        include: {
          workspace: {
            include: {
              members: {
                include: {
                  user: { select: { id: true, name: true, email: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      })
    ),
    withDbRetry(() =>
      db.account.findMany({
        where: { userId: user.id },
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      })
    ),
    withDbRetry(() =>
      db.transaction.findMany({
        where: { userId: user.id },
        orderBy: { date: "desc" },
        take: 400,
      })
    ),
  ]);

  const workspaceIds = memberships.map((m) => m.workspace.id);
  const sharedSpendRows = workspaceIds.length
    ? await withDbRetry(() =>
        db.transaction.groupBy({
          by: ["workspaceId"],
          where: {
            workspaceId: { in: workspaceIds },
            type: "EXPENSE",
            date: { gte: startOfMonth, lte: endOfMonth },
          },
          _sum: { amount: true },
        })
      )
    : [];

  const spendByWorkspace = new Map(
    sharedSpendRows.map((row) => [
      row.workspaceId,
      row._sum.amount ? Number(row._sum.amount) : 0,
    ])
  );

  const workspaces = memberships.map((m) => ({
    ...serializeRecord(m.workspace),
    myRole: m.role,
    currentMonthSharedSpend: spendByWorkspace.get(m.workspace.id) || 0,
    members: (m.workspace.members || []).map((mem) => ({
      id: mem.id,
      role: mem.role,
      userId: mem.userId,
      name: mem.user?.name || mem.user?.email || "Member",
      email: mem.user?.email || "",
    })),
  }));

  const serializedTxns = transactions.map(serializeRecord);
  const taxEstimate = estimateFreelancerTaxes({
    transactions: serializedTxns,
    usePresumptive44Ada: true,
  });

  return {
    currency: user.currency || "INR",
    workspaces,
    accounts: accounts.map(serializeRecord),
    recentTransactions: serializedTxns.slice(0, 25),
    taxEstimate,
  };
}

export async function createWorkspace(rawData) {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const parsed = workspaceCreateSchema.parse(rawData);

    if (parsed.type === "HOUSEHOLD") {
      const check = await assertEntitlement({
        userId: user.id,
        feature: "householdWorkspaces",
      });
      if (!check.allowed) {
        return { success: false, error: check.upgradeMessage };
      }
    }

    const capDec =
      parsed.sharedMonthlyCap !== undefined && parsed.sharedMonthlyCap > 0
        ? new Prisma.Decimal(parsed.sharedMonthlyCap.toFixed(2))
        : null;

    const workspace = await withDbRetry(() =>
      db.$transaction(async (tx) => {
        return await tx.workspace.create({
          data: {
            name: parsed.name,
            type: parsed.type,
            sharedMonthlyCap: capDec,
            ownerId: user.id,
            members: {
              create: {
                userId: user.id,
                role: "OWNER",
              },
            },
          },
        });
      })
    );

    revalidatePath("/settings/workspaces");
    revalidatePath("/dashboard");
    return { success: true, data: serializeRecord(workspace) };
  } catch (error) {
    console.error("[createWorkspace] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to create workspace"),
    };
  }
}

export async function inviteWorkspaceMember(rawData) {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const parsed = workspaceMemberInviteSchema.parse(rawData);
    await requireWorkspaceAccess({
      userId: user.id,
      workspaceId: parsed.workspaceId,
      minRole: "OWNER",
    });

    const invitee = await withDbRetry(() =>
      db.user.findUnique({
        where: { email: parsed.email.toLowerCase() },
        select: { id: true, email: true, name: true },
      })
    );

    if (!invitee) {
      return {
        success: false,
        error:
          "No CashWise account found for that email. Ask them to sign up first.",
      };
    }

    if (invitee.id === user.id) {
      return {
        success: false,
        error: "You are already the owner of this workspace.",
      };
    }

    await withDbRetry(() =>
      db.workspaceMember.upsert({
        where: {
          workspaceId_userId: {
            workspaceId: parsed.workspaceId,
            userId: invitee.id,
          },
        },
        update: { role: parsed.role },
        create: {
          workspaceId: parsed.workspaceId,
          userId: invitee.id,
          role: parsed.role,
        },
      })
    );

    revalidatePath("/settings/workspaces");
    return { success: true };
  } catch (error) {
    console.error("[inviteWorkspaceMember] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to add workspace member"),
    };
  }
}

export async function updateWorkspaceSharedCap(rawData) {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const parsed = workspaceBudgetSchema.parse(rawData);
    await requireWorkspaceAccess({
      userId: user.id,
      workspaceId: parsed.workspaceId,
      minRole: "EDITOR",
    });

    const capDec =
      parsed.sharedMonthlyCap > 0
        ? new Prisma.Decimal(parsed.sharedMonthlyCap.toFixed(2))
        : null;

    await withDbRetry(() =>
      db.workspace.update({
        where: { id: parsed.workspaceId },
        data: { sharedMonthlyCap: capDec },
      })
    );

    revalidatePath("/settings/workspaces");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    console.error("[updateWorkspaceSharedCap] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to update shared budget"),
    };
  }
}

export async function assignAccountToWorkspace(rawData) {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const parsed = workspaceAccountAssignSchema.parse(rawData);

    if (parsed.workspaceId) {
      await requireWorkspaceAccess({
        userId: user.id,
        workspaceId: parsed.workspaceId,
        minRole: "EDITOR",
      });
    }

    await withDbRetry(() =>
      db.$transaction(async (tx) => {
        const account = await tx.account.findFirst({
          where: { id: parsed.accountId, userId: user.id },
          select: { id: true },
        });
        if (!account) {
          throw new Error("Account not found.");
        }

        await tx.account.update({
          where: { id: account.id, userId: user.id },
          data: {
            workspaceId: parsed.workspaceId || null,
            isBusiness: parsed.isBusiness,
          },
        });

        await tx.transaction.updateMany({
          where: { accountId: account.id, userId: user.id },
          data: {
            workspaceId: parsed.workspaceId || null,
            isBusiness: parsed.isBusiness,
          },
        });
      })
    );

    revalidatePath("/settings/workspaces");
    revalidatePath("/dashboard");
    revalidatePath("/insights");
    return { success: true };
  } catch (error) {
    console.error("[assignAccountToWorkspace] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to update account tag"),
    };
  }
}

export async function toggleTransactionBusinessTag(rawData) {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const parsed = toggleBusinessTagSchema.parse(rawData);

    const res = await withDbRetry(() =>
      db.transaction.updateMany({
        where: { id: parsed.transactionId, userId: user.id },
        data: { isBusiness: parsed.isBusiness },
      })
    );

    if (res.count === 0) {
      return { success: false, error: "Transaction not found." };
    }

    revalidatePath("/settings/workspaces");
    revalidatePath("/insights");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    console.error("[toggleTransactionBusinessTag] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to update business tag"),
    };
  }
}
