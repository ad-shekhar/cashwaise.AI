"use server";

import { Resend } from "resend";

const DEFAULT_FROM =
  process.env.RESEND_FROM_EMAIL || "CashWise.AI Alerts <onboarding@resend.dev>";

/**
 * Fault-tolerant Resend dispatcher.
 * Inspects Resend's `{ data, error }` envelope explicitly and retries transient
 * network / 429 / 5xx failures with exponential backoff.
 */
export async function sendEmail({ to, subject, react, replyTo }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    const errorMsg = "RESEND_API_KEY is missing in environment configuration.";
    console.warn("[Resend]", errorMsg);
    return { success: false, error: errorMsg };
  }

  if (!to) {
    return { success: false, error: "Recipient email address is required." };
  }

  const resend = new Resend(apiKey);
  const maxAttempts = 3;
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await resend.emails.send({
        from: DEFAULT_FROM,
        to: Array.isArray(to) ? to : [to],
        subject,
        react,
        ...(replyTo ? { replyTo } : {}),
      });

      if (response?.error) {
        const msg = response.error.message || JSON.stringify(response.error);
        const statusCode = response.error.statusCode;
        const isRetryable = statusCode === 429 || (statusCode >= 500 && statusCode < 600);

        console.error(`[Resend] API error (attempt ${attempt}/${maxAttempts}):`, response.error);
        lastError = msg;

        if (!isRetryable || attempt === maxAttempts) {
          return { success: false, error: msg, statusCode };
        }
      } else {
        return {
          success: true,
          id: response?.data?.id || null,
          data: response?.data || response,
        };
      }
    } catch (error) {
      lastError = error?.message || "Unexpected Resend failure";
      console.error(`[Resend] Exception (attempt ${attempt}/${maxAttempts}):`, lastError);

      if (attempt === maxAttempts) {
        return { success: false, error: lastError };
      }
    }

    await new Promise((resolve) =>
      setTimeout(resolve, 400 * Math.pow(2, attempt - 1))
    );
  }

  return { success: false, error: lastError || "Failed to dispatch email" };
}
