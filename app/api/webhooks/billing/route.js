import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { db, withDbRetry } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/arcjet";
import { billingWebhookPayloadSchema } from "@/app/lib/schema";
import { getFriendlyErrorMessage } from "@/lib/errors";

function verifyBillingSignature({ rawBody, signatureHeader, secret }) {
  if (!signatureHeader || !secret) return false;

  const expectedHex = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  const provided = Buffer.from(String(signatureHeader).trim());
  const expected = Buffer.from(expectedHex);
  const directSecret = Buffer.from(String(secret));

  if (
    provided.length === expected.length &&
    crypto.timingSafeEqual(provided, expected)
  ) {
    return true;
  }

  return (
    provided.length === directSecret.length &&
    crypto.timingSafeEqual(provided, directSecret)
  );
}

const EVENT_TO_BILLING_STATE = {
  "subscription.activated": { plan: "PRO_CFO", status: "ACTIVE" },
  "subscription.charged": { plan: "PRO_CFO", status: "ACTIVE" },
  "subscription.pending": { plan: "PRO_CFO", status: "PAST_DUE" },
  "subscription.halted": { plan: "FREE", status: "EXPIRED" },
  "subscription.cancelled": { plan: "FREE", status: "CANCELLED" },
};

/**
 * Webhook endpoint for Razorpay / UPI Autopay recurring billing events.
 * Uses HMAC SHA-256 verification and lastWebhookEventId idempotency.
 */
export async function POST(req) {
  try {
    const secret = process.env.BILLING_WEBHOOK_SECRET;
    if (!secret) {
      return NextResponse.json(
        { error: "Billing webhook secret is not configured." },
        { status: 503 }
      );
    }

    const rawBody = await req.text();
    const signatureHeader =
      req.headers.get("x-razorpay-signature") ||
      req.headers.get("x-cashwise-billing-secret") ||
      "";

    if (!verifyBillingSignature({ rawBody, signatureHeader, secret })) {
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
    }

    let jsonBody;
    try {
      jsonBody = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const parsed = billingWebhookPayloadSchema.safeParse(jsonBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues?.[0]?.message || "Invalid billing payload",
        },
        { status: 400 }
      );
    }

    const { eventId, event, userId, providerSubId, currentPeriodEnd } =
      parsed.data;

    // Idempotent duplicate webhook check
    const duplicate = await withDbRetry(() =>
      db.subscription.findFirst({
        where: { lastWebhookEventId: eventId },
        select: { id: true, plan: true, status: true },
      })
    );
    if (duplicate) {
      return NextResponse.json({
        success: true,
        status: "duplicate",
        subscriptionId: duplicate.id,
      });
    }

    const existingSub = providerSubId
      ? await withDbRetry(() =>
          db.subscription.findUnique({ where: { providerSubId } })
        )
      : null;

    const targetUserId = userId || existingSub?.userId;
    if (!targetUserId) {
      return NextResponse.json(
        { error: "Unable to resolve target subscription user." },
        { status: 404 }
      );
    }

    await enforceRateLimit(req, `billing-webhook:${targetUserId}`, 1);

    const mapped = EVENT_TO_BILLING_STATE[event];
    const nextPeriodEnd = currentPeriodEnd
      ? new Date(currentPeriodEnd)
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const sub = await withDbRetry(() =>
      db.subscription.upsert({
        where: { userId: targetUserId },
        update: {
          plan: mapped.plan,
          status: mapped.status,
          provider: "RAZORPAY_UPI",
          ...(providerSubId ? { providerSubId } : {}),
          currentPeriodEnd: nextPeriodEnd,
          lastWebhookEventId: eventId,
        },
        create: {
          userId: targetUserId,
          plan: mapped.plan,
          status: mapped.status,
          provider: "RAZORPAY_UPI",
          providerSubId: providerSubId || null,
          currentPeriodEnd: nextPeriodEnd,
          lastWebhookEventId: eventId,
        },
      })
    );

    return NextResponse.json({
      success: true,
      subscriptionId: sub.id,
      plan: sub.plan,
      status: sub.status,
    });
  } catch (error) {
    console.error("[Billing Webhook] Error:", error?.message);
    return NextResponse.json(
      {
        error: getFriendlyErrorMessage(
          error,
          "Billing webhook processing failed"
        ),
      },
      { status: 500 }
    );
  }
}
