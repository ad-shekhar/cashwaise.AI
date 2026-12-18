/**
 * Converts Zod validation errors, Prisma/database faults, and runtime errors into
 * plain-English client-safe messages without leaking SQL, keys, or stack traces.
 */
export function getFriendlyErrorMessage(
  error,
  fallback = "Something went wrong. Please try again."
) {
  if (!error) return fallback;

  if (Array.isArray(error?.issues) && error.issues.length > 0) {
    return error.issues[0]?.message || fallback;
  }

  const name = String(error?.name || "");
  const message = String(error?.message || "");

  if (
    name.startsWith("Prisma") ||
    /ConnectorError|PostgresError|prepared statement|Invalid `|prisma\./i.test(
      message
    )
  ) {
    return "Unable to complete the request right now. Please try again in a moment.";
  }

  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|fetch failed/i.test(message)) {
    return "A connected service timed out. Please try again shortly.";
  }

  if (!message || message.startsWith("[") || message.length > 220) {
    return fallback;
  }

  return message;
}
