import arcjet, { tokenBucket } from "@arcjet/next";

const aj = process.env.ARCJET_KEY
  ? arcjet({
      key: process.env.ARCJET_KEY,
      characteristics: ["userId"],
      rules: [
        tokenBucket({
          mode: "LIVE",
          refillRate: 20,
          interval: 3600,
          capacity: 25,
        }),
      ],
    })
  : null;

/**
 * Fault-tolerant rate limit guard. Enforces Arcjet token bucket when configured,
 * and degrades gracefully if ARCJET_KEY is missing or the edge check fails.
 */
export async function enforceRateLimit(req, userId, requested = 1) {
  if (!aj) {
    return { allowed: true, skipped: true };
  }

  let decision;
  try {
    decision = await aj.protect(req, { userId, requested });
  } catch (error) {
    console.warn("[Arcjet] Rate limit check failed open:", error?.message);
    return { allowed: true, degraded: true };
  }

  if (decision.isDenied()) {
    if (decision.reason.isRateLimit()) {
      const { remaining, reset } = decision.reason;
      console.warn("[Arcjet] Rate limit exceeded", {
        userId,
        remaining,
        resetInSeconds: reset,
      });
      throw new Error("Too many requests. Please wait a moment and try again.");
    }
    throw new Error("Request blocked by security policy.");
  }

  return { allowed: true };
}

export default aj;
