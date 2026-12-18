-- CreateTable: Monthly Personal CPI & Cash-Drag Snapshots
CREATE TABLE IF NOT EXISTS "cpi_snapshots" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "monthKey" TEXT NOT NULL,
    "personalCpi" DOUBLE PRECISION NOT NULL,
    "rolling3mCpi" DOUBLE PRECISION NOT NULL,
    "rolling6mCpi" DOUBLE PRECISION NOT NULL,
    "rollingYoyCpi" DOUBLE PRECISION NOT NULL,
    "headlineCpi" DOUBLE PRECISION NOT NULL,
    "idleCashBalance" DECIMAL(14,2) NOT NULL,
    "cashDragMonthly" DECIMAL(14,2) NOT NULL,
    "cashDragAnnual" DECIMAL(14,2) NOT NULL,
    "categoryWeightsJson" JSONB NOT NULL,
    "historyStatus" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cpi_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "cpi_snapshots_userId_monthKey_key" ON "cpi_snapshots"("userId", "monthKey");
CREATE INDEX IF NOT EXISTS "cpi_snapshots_userId_idx" ON "cpi_snapshots"("userId");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'cpi_snapshots_userId_fkey'
    ) THEN
        ALTER TABLE "cpi_snapshots" ADD CONSTRAINT "cpi_snapshots_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
