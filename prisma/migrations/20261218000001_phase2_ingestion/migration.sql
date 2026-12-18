-- AlterTable: Add idempotent ingestion fingerprint & source tracking
ALTER TABLE "transactions"
ADD COLUMN IF NOT EXISTS "fingerprint" TEXT,
ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'MANUAL';

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "transactions_fingerprint_key" ON "transactions"("fingerprint");
