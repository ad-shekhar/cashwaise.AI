/**
 * PWA Web Push adapter hook.
 * Checks VAPID configuration + subscription endpoint and dispatches JSON push payload.
 */
export async function sendWebPushAlert({ endpoint, title, body, url = "/dashboard" }) {
  const vapidPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY;

  if (!vapidPublic || !vapidPrivate) {
    return {
      success: false,
      skipped: true,
      channel: "WEB_PUSH",
      error: "VAPID keys are not configured for Web Push.",
    };
  }

  if (!endpoint) {
    return {
      success: false,
      skipped: true,
      channel: "WEB_PUSH",
      error: "User has not registered a browser push subscription endpoint.",
    };
  }

  try {
    const parsedUrl = new URL(endpoint);
    if (parsedUrl.protocol !== "https:") {
      return {
        success: false,
        channel: "WEB_PUSH",
        error: "Invalid Web Push endpoint protocol (HTTPS required).",
      };
    }

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        TTL: "3600",
      },
      body: JSON.stringify({ title, body, url }),
    });

    if (!res.ok) {
      return {
        success: false,
        channel: "WEB_PUSH",
        error: `Push service returned HTTP ${res.status}`,
      };
    }

    return {
      success: true,
      channel: "WEB_PUSH",
      providerId: `push-${Date.now()}`,
    };
  } catch (error) {
    return {
      success: false,
      channel: "WEB_PUSH",
      error: error?.message || "Web Push dispatch failed",
    };
  }
}
