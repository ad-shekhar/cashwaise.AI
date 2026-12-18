/**
 * Telegram Bot alert adapter.
 * Requires TELEGRAM_BOT_TOKEN in env and a user's telegramChatId.
 */
export async function sendTelegramAlert({ chatId, text }) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return {
      success: false,
      skipped: true,
      channel: "TELEGRAM",
      error: "TELEGRAM_BOT_TOKEN is not configured.",
    };
  }
  if (!chatId) {
    return {
      success: false,
      skipped: true,
      channel: "TELEGRAM",
      error: "Telegram chat ID is missing.",
    };
  }

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: "Markdown",
        }),
      }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      return {
        success: false,
        channel: "TELEGRAM",
        error: data?.description || `Telegram HTTP ${res.status}`,
      };
    }

    return {
      success: true,
      channel: "TELEGRAM",
      providerId: String(data.result?.message_id || ""),
    };
  } catch (error) {
    return {
      success: false,
      channel: "TELEGRAM",
      error: error?.message || "Telegram delivery failed",
    };
  }
}
