-- AlterTable: Enforce exact DECIMAL(14, 2) ledger precision across all monetary columns
ALTER TABLE "accounts"
ALTER COLUMN "balance" TYPE DECIMAL(14, 2) USING ROUND("balance"::numeric, 2);

ALTER TABLE "transactions"
ALTER COLUMN "amount" TYPE DECIMAL(14, 2) USING ROUND("amount"::numeric, 2);

ALTER TABLE "budgets"
ALTER COLUMN "amount" TYPE DECIMAL(14, 2) USING ROUND("amount"::numeric, 2);

ALTER TABLE "budget_alert_logs"
ALTER COLUMN "spentAmount" TYPE DECIMAL(14, 2) USING ROUND("spentAmount"::numeric, 2),
ALTER COLUMN "budgetAmount" TYPE DECIMAL(14, 2) USING ROUND("budgetAmount"::numeric, 2);
