import { sendEmail } from "@/actions/send-email";
import { sendTelegramAlert } from "./telegram";
import { sendWhatsAppAlert } from "./whatsapp";
import { sendWebPushAlert } from "./web-push";

/**
 * Dispatches spending guardrail alerts across all enabled user channels
 * (Resend Email + Telegram + WhatsApp + PWA Web Push) concurrently.
 */
export async function dispatchMultiChannelAlert({
  user,
  subject,
  textSummary,
  reactEmail,
  channelConfig = null,
  metadata = {},
}) {
  const config = channelConfig || {
    emailEnabled: true,
    telegramEnabled: false,
    whatsappEnabled: false,
    webPushEnabled: false,
  };

  const tasks = [];

  if (config.emailEnabled !== false) {
    tasks.push(
      sendEmail({
        to: user.email,
        subject,
        react: reactEmail,
      }).then((res) => ({
        channel: "EMAIL",
        success: Boolean(res?.success),
        providerId: res?.id || null,
        error: res?.success ? null : String(res?.error || "Email failed"),
      }))
    );
  }

  if (config.telegramEnabled) {
    tasks.push(
      sendTelegramAlert({
        chatId: config.telegramChatId,
        text: `*${subject}*\n\n${textSummary}`,
      })
    );
  }

  if (config.whatsappEnabled) {
    tasks.push(
      sendWhatsAppAlert({
        phone: config.whatsappPhone,
        title: subject,
        message: textSummary,
        metadata,
      })
    );
  }

  if (config.webPushEnabled) {
    tasks.push(
      sendWebPushAlert({
        endpoint: config.webPushEndpoint,
        title: subject,
        body: textSummary,
      })
    );
  }

  const settled = await Promise.allSettled(tasks);
  const deliveries = settled.map((entry) =>
    entry.status === "fulfilled"
      ? entry.value
      : {
          channel: "UNKNOWN",
          success: false,
          error: entry.reason?.message || "Channel adapter exception",
        }
  );

  const anySucceeded = deliveries.some((d) => d.success);
  const primaryResult =
    deliveries.find((d) => d.channel === "EMAIL") || deliveries[0] || null;

  return {
    anySucceeded,
    primaryResult,
    deliveries,
  };
}
