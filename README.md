# CashWise.AI — Personal Inflation, Wealth & Finance Intelligence OS

An enterprise-grade Next.js 15 personal finance, Demat/investment tracking, and inflation intelligence platform powered by **Clerk**, **Prisma + PostgreSQL**, **Google Gemini AI**, **Resend**, **Inngest**, and **Arcjet**.

## Core Capabilities

- **Multi-Account & Demat Ledger**: Track `CURRENT`, `SAVINGS`, `DEMAT`, `INVESTMENT`, and `CREDIT` accounts with atomic Prisma transactions, CSV export, and cross-account edit reconciliation.
- **Personal Inflation (CPI) Engine**: Computes your expenditure-weighted personal inflation rate from real transactions, quantifies annual purchasing power erosion on idle bank cash, and simulates 10-year real wealth trajectories.
- **Real-Time Red-Zone Budget Guardrails (Resend + Inngest)**:
  - Evaluates monthly spend immediately on every expense transaction *and* via scheduled Inngest cron safety nets.
  - Escalation-aware 3-tier alerts (`WARNING` @ 80%+, `CRITICAL` Red Zone @ 90%+, `EXHAUSTED` @ 100%+).
  - Audits every Resend delivery in `budget_alert_logs` and only advances alert state on verified API acceptance.
- **Fault-Tolerant Gemini Vision Receipt OCR**: Multi-model fallback (`gemini-2.5-flash` -> `gemini-2.0-flash` -> `gemini-1.5-flash`), Zod schema validation, and automatic category/merchant extraction.
- **Conversational AI Finance & Inflation Buddy (`/insights`)**: Context-aware CFO assistant grounded in live PostgreSQL portfolio telemetry with deterministic quantitative fallback.

## Project Structure

```text
├── actions/           # Server Actions (accounts, budgets, transactions, insights, Resend email)
├── app/               # Next.js 15 App Router pages & API routes (/api/inngest, /api/ai, /api/seed)
├── components/        # Shadcn UI primitives & reusable fintech components
├── data/              # Category taxonomy & landing page copy
├── emails/            # React Email templates for Red-Zone alerts & monthly briefs
├── hooks/             # Client hooks (useFetch)
├── lib/               # Fault-tolerant Prisma, Clerk sync, Arcjet, Gemini AI, Inflation & Market engines
├── prisma/            # PostgreSQL schema & migrations
└── public/            # Static assets
```

## Setup

1. Copy `.env.example` to `.env` and fill in your PostgreSQL, Clerk, Gemini, Resend, Arcjet, and Inngest keys.
2. Install dependencies and generate Prisma client:
   ```bash
   npm install --legacy-peer-deps
   npx prisma generate
   npx prisma migrate deploy
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```

## Docker Deployment

### Build & Run Production Image

```bash
docker build \
  --build-arg NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..." \
  --build-arg NEXT_PUBLIC_APP_URL="http://localhost:3000" \
  -t cashwise-ai:latest .

docker run -p 3000:3000 --env-file .env cashwise-ai:latest
```

### Full Local Stack (App + PostgreSQL + Prisma Migrations)

```bash
docker compose up --build
```

Verify container readiness at `GET /api/health`.
