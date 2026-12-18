import crypto from "node:crypto";

/**
 * WhatsApp webhook adapter (compatible with Meta Cloud / Twilio / gateway bridges).
 * Requires WHATSAPP_WEBHOOK_URL in env and a user's phone number.
 */
export async function sendWhatsAppAlert({ phone, title, message, metadata = {} }) {
  const webhookUrl = process.env.WHATSAPP_WEBHOOK_URL;
  if (!webhookUrl) {
    return {
      success: false,
      skipped: true,
      channel: "WHATSAPP",
      error: "WHATSAPP_WEBHOOK_URL is not configured.",
    };
  }
  if (!phone) {
    return {
      success: false,
      skipped: true,
      channel: "WHATSAPP",
      error: "WhatsApp phone number is missing.",
    };
  }

  const body = JSON.stringify({
    to: phone,
    title,
    message,
    metadata,
    timestamp: new Date().toISOString(),
  });

  const secret = process.env.WHATSAPP_WEBHOOK_SECRET || "";
  const signature = secret
    ? crypto.createHmac("sha256", secret).update(body).digest("hex")
    : "";

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(signature ? { "x-cashwise-signature": signature } : {}),
      },
      body,
    });

    if (!res.ok) {
      return {
        success: false,
        channel: "WHATSAPP",
        error: `WhatsApp gateway HTTP ${res.status}`,
      };
    }

    const data = await res.json().catch(() => ({}));
    return {
      success: true,
      channel: "WHATSAPP",
      providerId: String(data?.id || data?.messageId || "whatsapp-accepted"),
    };
  } catch (error) {
    return {
      success: false,
      channel: "WHATSAPP",
      error: error?.message || "WhatsApp webhook failed",
    };
  }
}
