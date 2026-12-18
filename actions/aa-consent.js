"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { request } from "@arcjet/next";
import { db, serializeRecord, withDbRetry } from "@/lib/prisma";
import { requireAuthUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/arcjet";
import { aaConsentCreateSchema, aaConsentIdSchema } from "@/app/lib/schema";
import { getAaAdapter } from "@/lib/integrations/aa/adapter";
import { computeTransactionFingerprint } from "@/lib/ingestion/fingerprint";
import { getFriendlyErrorMessage } from "@/lib/errors";

/**
 * Fetches all RBI Account Aggregator consent records for the authenticated user.
 */
export async function getConsents() {
  const { user } = await requireAuthUser();

  const records = await withDbRetry(() =>
    db.consentRecord.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    })
  );

  return records.map(serializeRecord);
}

/**
 * Runs an idempotent transactional sync against the AA adapter for an ACTIVE consent.
 * Deduplicates imported entries with SHA-256 fingerprints and updates account balances atomically.
 */
export async function executeConsentSync({ userId, consent }) {
  if (!consent || consent.userId !== userId) {
    throw new Error("Consent record not found.");
  }
  if (consent.status !== "ACTIVE") {
    throw new Error("Only ACTIVE consents can be synced.");
  }
  if (new Date(consent.expiresAt) < new Date()) {
    await db.consentRecord.update({
      where: { id: consent.id },
      data: { status: "EXPIRED" },
    });
    throw new Error("Consent has expired. Create a new connection to sync.");
  }

  const adapter = getAaAdapter(consent.provider);
  const payload = await adapter.fetchFinancialData({
    consentHandle: consent.consentHandle,
    scope: consent.scope,
    fromDate: consent.dataRangeFrom,
    toDate: consent.dataRangeTo,
  });

  const syncOutcome = await withDbRetry(() =>
    db.$transaction(async (tx) => {
      const userAccounts = await tx.account.findMany({
        where: { userId },
      });

      const hasExistingDefault = userAccounts.some((a) => a.isDefault);
      const accountMap = new Map();

      for (const spec of payload.accounts || []) {
        let matched = userAccounts.find(
          (a) =>
            a.name === spec.name &&
            (a.institution || "") === (spec.institution || "")
        );

        if (!matched) {
          const makeDefault = !hasExistingDefault && accountMap.size === 0;
          matched = await tx.account.create({
            data: {
              name: spec.name,
              type: spec.type || "SAVINGS",
              institution: spec.institution || null,
              balance: new Prisma.Decimal(
                Number(spec.initialBalance || 0).toFixed(2)
              ),
              isDefault: makeDefault,
              userId,
            },
          });
        }
        accountMap.set(spec.key, matched.id);
      }

      const stamped = [];
      for (const row of payload.transactions || []) {
        const accountId = accountMap.get(row.accountKey);
        if (!accountId) continue;

        const fp = computeTransactionFingerprint({
          userId,
          accountId,
          date: row.date,
          amount: row.amount,
          merchant: row.merchantName || row.description,
        });

        stamped.push({
          ...row,
          accountId,
          fingerprint: fp,
        });
      }

      const existing = stamped.length
        ? await tx.transaction.findMany({
            where: {
              userId,
              fingerprint: { in: stamped.map((r) => r.fingerprint) },
            },
            select: { fingerprint: true },
          })
        : [];

      const existingSet = new Set(existing.map((e) => e.fingerprint));
      const seenInBatch = new Set();
      const toInsert = [];
      const deltasByAccount = new Map();

      for (const row of stamped) {
        if (existingSet.has(row.fingerprint) || seenInBatch.has(row.fingerprint)) {
          continue;
        }
        seenInBatch.add(row.fingerprint);

        const amtDec = new Prisma.Decimal(Number(row.amount).toFixed(2));
        const delta = row.type === "INCOME" ? amtDec : amtDec.negated();
        deltasByAccount.set(
          row.accountId,
          (deltasByAccount.get(row.accountId) || new Prisma.Decimal(0)).plus(delta)
        );

        toInsert.push({
          type: row.type,
          amount: amtDec,
          description: row.description || null,
          merchantName: row.merchantName || null,
          date: new Date(row.date),
          category: row.category || "other-expense",
          isRecurring: Boolean(row.isRecurring),
          fingerprint: row.fingerprint,
          source: "AA_SYNC",
          status: "COMPLETED",
          userId,
          accountId: row.accountId,
        });
      }

      if (toInsert.length > 0) {
        await tx.transaction.createMany({
          data: toInsert,
          skipDuplicates: true,
        });

        for (const [accId, deltaDec] of deltasByAccount.entries()) {
          if (!deltaDec.isZero()) {
            await tx.account.update({
              where: { id: accId, userId },
              data: { balance: { increment: deltaDec } },
            });
          }
        }
      }

      await tx.consentRecord.update({
        where: { id: consent.id },
        data: { lastSyncedAt: new Date() },
      });

      return {
        accountsSynced: accountMap.size,
        insertedCount: toInsert.length,
        skippedDuplicates: stamped.length - toInsert.length,
      };
    })
  );

  return syncOutcome;
}

export async function createAaConsent(rawData) {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const parsed = aaConsentCreateSchema.parse(rawData || {});
    const now = new Date();
    const dataRangeFrom = new Date(now);
    dataRangeFrom.setDate(now.getDate() - 90);
    const expiresAt = new Date(now);
    expiresAt.setDate(now.getDate() + parsed.expiryDays);

    const adapter = getAaAdapter(parsed.provider);
    const consentResponse = await adapter.createConsent({
      userId: user.id,
      fiTypes: parsed.fiTypes,
      dataRangeFrom,
      dataRangeTo: now,
      expiresAt,
    });

    const record = await withDbRetry(() =>
      db.consentRecord.create({
        data: {
          userId: user.id,
          provider: parsed.provider,
          consentHandle: consentResponse.consentHandle,
          status: consentResponse.status || "ACTIVE",
          scope: {
            fiTypes: parsed.fiTypes,
            frequency: "DAILY",
            mode: consentResponse.mode || "SANDBOX",
          },
          dataRangeFrom,
          dataRangeTo: now,
          expiresAt,
        },
      })
    );

    let syncStats = null;
    if (record.status === "ACTIVE") {
      syncStats = await executeConsentSync({ userId: user.id, consent: record });
    }

    revalidatePath("/settings/connections");
    revalidatePath("/dashboard");
    revalidatePath("/insights");

    return {
      success: true,
      data: serializeRecord(record),
      syncStats,
    };
  } catch (error) {
    console.error("[createAaConsent] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to create AA consent"),
    };
  }
}

export async function syncAaConsent(rawData) {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const { consentId } = aaConsentIdSchema.parse(rawData);
    const consent = await withDbRetry(() =>
      db.consentRecord.findFirst({
        where: { id: consentId, userId: user.id },
      })
    );

    if (!consent) {
      return { success: false, error: "Connection not found." };
    }

    const syncStats = await executeConsentSync({ userId: user.id, consent });

    revalidatePath("/settings/connections");
    revalidatePath("/dashboard");
    revalidatePath("/insights");

    return { success: true, syncStats };
  } catch (error) {
    console.error("[syncAaConsent] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to sync connection"),
    };
  }
}

export async function revokeAaConsent(rawData) {
  try {
    const { clerkUserId, user } = await requireAuthUser();
    const req = await request();
    await enforceRateLimit(req, clerkUserId, 1);

    const { consentId } = aaConsentIdSchema.parse(rawData);
    const consent = await withDbRetry(() =>
      db.consentRecord.findFirst({
        where: { id: consentId, userId: user.id },
      })
    );

    if (!consent) {
      return { success: false, error: "Connection not found." };
    }

    const adapter = getAaAdapter(consent.provider);
    await adapter.revokeConsent({ consentHandle: consent.consentHandle });

    await withDbRetry(() =>
      db.consentRecord.updateMany({
        where: { id: consentId, userId: user.id },
        data: {
          status: "REVOKED",
          revokedAt: new Date(),
        },
      })
    );

    revalidatePath("/settings/connections");
    return { success: true };
  } catch (error) {
    console.error("[revokeAaConsent] Error:", error?.message);
    return {
      success: false,
      error: getFriendlyErrorMessage(error, "Failed to revoke access"),
    };
  }
}
