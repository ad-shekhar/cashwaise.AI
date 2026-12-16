import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis;

export const db =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}

const TRANSIENT_PRISMA_CODES = new Set([
  "P1001", // Can't reach database server
  "P1002", // Database server timed out
  "P1008", // Operations timed out
  "P1017", // Server has closed the connection
  "P2024", // Timed out fetching a new connection from the pool
]);

/**
 * Executes a database operation with automatic retry on transient serverless
 * PostgreSQL connection errors (e.g. cold starts / pooler resets).
 */
export async function withDbRetry(operation, { retries = 2, baseDelayMs = 200 } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const isTransient =
        TRANSIENT_PRISMA_CODES.has(error?.code) ||
        /connection|timeout|closed|ECONNRESET/i.test(error?.message || "");

      if (!isTransient || attempt === retries) {
        throw error;
      }

      await new Promise((resolve) =>
        setTimeout(resolve, baseDelayMs * Math.pow(2, attempt))
      );
    }
  }
  throw lastError;
}

/**
 * Safely converts Prisma Decimal / nested Account / Date objects into plain
 * JSON-serializable primitives for Next.js Client Components.
 */
export function serializeRecord(record) {
  if (!record || typeof record !== "object") return record;
  const serialized = { ...record };

  const decimalKeys = [
    "balance",
    "amount",
    "spentAmount",
    "budgetAmount",
  ];

  for (const key of decimalKeys) {
    if (serialized[key] !== undefined && serialized[key] !== null) {
      serialized[key] =
        typeof serialized[key]?.toNumber === "function"
          ? serialized[key].toNumber()
          : Number(serialized[key]);
    }
  }

  if (serialized.account && typeof serialized.account === "object") {
    serialized.account = serializeRecord(serialized.account);
  }

  return serialized;
}
