-- AlterTable: Add multi-channel tracking to budget_alert_logs
ALTER TABLE "budget_alert_logs"
ADD COLUMN IF NOT EXISTS "channel" TEXT NOT NULL DEFAULT 'EMAIL';

-- CreateTable: Multi-channel guardrail notification preferences
CREATE TABLE IF NOT EXISTS "alert_channel_configs" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "emailEnabled" BOOLEAN NOT NULL DEFAULT true,
    "whatsappEnabled" BOOLEAN NOT NULL DEFAULT false,
    "whatsappPhone" TEXT,
    "telegramEnabled" BOOLEAN NOT NULL DEFAULT false,
    "telegramChatId" TEXT,
    "webPushEnabled" BOOLEAN NOT NULL DEFAULT false,
    "webPushEndpoint" TEXT,
    "webPushKeysJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alert_channel_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable: Idempotent anomaly detection alerts
CREATE TABLE IF NOT EXISTS "anomaly_alerts" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accountId" TEXT,
    "transactionId" TEXT,
    "type" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "amountImpact" DECIMAL(14,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "anomaly_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "alert_channel_configs_userId_key" ON "alert_channel_configs"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "anomaly_alerts_fingerprint_key" ON "anomaly_alerts"("fingerprint");
CREATE INDEX IF NOT EXISTS "anomaly_alerts_userId_status_idx" ON "anomaly_alerts"("userId", "status");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'alert_channel_configs_userId_fkey'
    ) THEN
        ALTER TABLE "alert_channel_configs" ADD CONSTRAINT "alert_channel_configs_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'anomaly_alerts_userId_fkey'
    ) THEN
        ALTER TABLE "anomaly_alerts" ADD CONSTRAINT "anomaly_alerts_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
