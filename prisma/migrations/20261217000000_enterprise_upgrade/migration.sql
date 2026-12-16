-- AlterEnum
ALTER TYPE "AccountType" ADD VALUE IF NOT EXISTS 'DEMAT';
ALTER TYPE "AccountType" ADD VALUE IF NOT EXISTS 'INVESTMENT';
ALTER TYPE "AccountType" ADD VALUE IF NOT EXISTS 'CREDIT';

-- AlterTable
ALTER TABLE "users"
ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'INR',
ADD COLUMN IF NOT EXISTS "inflationBenchmark" DOUBLE PRECISION NOT NULL DEFAULT 5.5;

-- AlterTable
ALTER TABLE "accounts"
ADD COLUMN IF NOT EXISTS "institution" TEXT;

-- AlterTable
ALTER TABLE "transactions"
ADD COLUMN IF NOT EXISTS "merchantName" TEXT;

-- AlterTable
ALTER TABLE "budgets"
ADD COLUMN IF NOT EXISTS "warningThreshold" INTEGER NOT NULL DEFAULT 80,
ADD COLUMN IF NOT EXISTS "redZoneThreshold" INTEGER NOT NULL DEFAULT 90,
ADD COLUMN IF NOT EXISTS "lastAlertLevel" TEXT,
ADD COLUMN IF NOT EXISTS "lastAlertMonth" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "budget_alert_logs" (
    "id" TEXT NOT NULL,
    "budgetId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "percentage" DOUBLE PRECISION NOT NULL,
    "spentAmount" DECIMAL(65,30) NOT NULL,
    "budgetAmount" DECIMAL(65,30) NOT NULL,
    "status" TEXT NOT NULL,
    "providerId" TEXT,
    "errorMessage" TEXT,
    "monthKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "budget_alert_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "transactions_userId_date_idx" ON "transactions"("userId", "date");
CREATE INDEX IF NOT EXISTS "budget_alert_logs_userId_idx" ON "budget_alert_logs"("userId");
CREATE INDEX IF NOT EXISTS "budget_alert_logs_budgetId_idx" ON "budget_alert_logs"("budgetId");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'budget_alert_logs_budgetId_fkey'
    ) THEN
        ALTER TABLE "budget_alert_logs" ADD CONSTRAINT "budget_alert_logs_budgetId_fkey"
        FOREIGN KEY ("budgetId") REFERENCES "budgets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'budget_alert_logs_userId_fkey'
    ) THEN
        ALTER TABLE "budget_alert_logs" ADD CONSTRAINT "budget_alert_logs_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
