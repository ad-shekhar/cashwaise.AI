import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { db, withDbRetry } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/arcjet";
import { aaWebhookPayloadSchema } from "@/app/lib/schema";
import { getFriendlyErrorMessage } from "@/lib/errors";

function timingSafeSecretEqual(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(expected));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const EVENT_TO_STATUS = {
  CONSENT_ACTIVE: "ACTIVE",
  CONSENT_PAUSED: "PAUSED",
  CONSENT_REVOKED: "REVOKED",
  CONSENT_EXPIRED: "EXPIRED",
  FI_DATA_READY: "ACTIVE",
};

/**
 * Webhook endpoint for RBI Account Aggregator TSP consent status & FI readiness events.
 */
export async function POST(req) {
  try {
    const expectedSecret = process.env.AA_WEBHOOK_SECRET;
    if (!expectedSecret) {
      return NextResponse.json(
        { error: "AA webhook secret is not configured." },
        { status: 503 }
      );
    }

    const headerSecret =
      req.headers.get("x-cashwise-aa-secret") ||
      req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

    if (!timingSafeSecretEqual(headerSecret, expectedSecret)) {
      return NextResponse.json({ error: "Unauthorized webhook" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = aaWebhookPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues?.[0]?.message || "Invalid AA webhook payload",
        },
        { status: 400 }
      );
    }

    const { consentHandle, eventType } = parsed.data;
    const consent = await withDbRetry(() =>
      db.consentRecord.findUnique({
        where: { consentHandle },
      })
    );

    if (!consent) {
      return NextResponse.json(
        { error: "Consent handle not found." },
        { status: 404 }
      );
    }

    await enforceRateLimit(req, `aa-webhook:${consent.userId}`, 1);

    const nextStatus = EVENT_TO_STATUS[eventType] || consent.status;
    const updated = await withDbRetry(() =>
      db.consentRecord.update({
        where: { id: consent.id },
        data: {
          status: nextStatus,
          ...(nextStatus === "REVOKED" ? { revokedAt: new Date() } : {}),
        },
      })
    );

    return NextResponse.json({
      success: true,
      consentId: updated.id,
      status: updated.status,
    });
  } catch (error) {
    console.error("[AA Webhook] Error:", error?.message);
    return NextResponse.json(
      { error: getFriendlyErrorMessage(error, "AA webhook processing failed") },
      { status: 500 }
    );
  }
}
