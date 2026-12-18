import Link from "next/link";
import {
  ArrowRight,
  Flame,
  Plus,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { getCurrentBudget } from "@/actions/budget";
import { getGuardrailsOverview } from "@/actions/guardrails";
import { getFinancialIntelligence } from "@/actions/insights";
import { CreateAccountDrawer } from "@/components/create-account-drawer";
import { SeedDemoButton } from "@/components/seed-demo-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import { AccountCard } from "./_components/account-card";
import { AnomaliesGuardrailPanel } from "./_components/anomalies-guardrail-panel";
import { BudgetProgress } from "./_components/budget-progress";
import { CashDragTicker } from "./_components/cash-drag-ticker";
import { DashboardOverview } from "./_components/transaction-overview";

export default async function DashboardPage() {
  const [intel, guardrails] = await Promise.all([
    getFinancialIntelligence(),
    getGuardrailsOverview(),
  ]);
  const { user, accounts, transactions, inflation, marketHealth, aiInsights } =
    intel;
  const currency = user.currency || "INR";

  const defaultAccount = accounts.find((a) => a.isDefault) || accounts[0];
  const budgetData = defaultAccount
    ? await getCurrentBudget(defaultAccount.id)
    : await getCurrentBudget(null);

  const isEmptyState = accounts.length === 0 || transactions.length === 0;

  return (
    <div className="space-y-8">
      {/* Onboarding / Demo Data Prompt for New Workspaces */}
      {isEmptyState && (
        <Card className="border-blue-500/30 bg-blue-500/5">
          <CardContent className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge variant="secondary">Quickstart</Badge>
                <span className="font-semibold text-sm">
                  Populate your CashWise.AI terminal in one click
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Load 90 days of sample Bank + Demat transactions and a budget
                cap, or create your own account manually.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <SeedDemoButton variant="default" label="Load 90-Day Demo Data" />
              <CreateAccountDrawer>
                <Button variant="outline" size="sm">
                  Add Account
                </Button>
              </CreateAccountDrawer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 4-Card Institutional KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="fintech-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Net Portfolio Value
            </CardTitle>
            <Wallet className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono tabular-nums">
              {formatCurrency(inflation.totalNetWorth, currency)}
            </div>
            <p className="text-xs text-muted-foreground mt-1 font-mono tabular-nums">
              {marketHealth.investedRatio}% deployed in Demat/Inv
            </p>
          </CardContent>
        </Card>

        <Card className="fintech-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              30D Cashflow &amp; Savings
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono tabular-nums">
              {marketHealth.savingsRate}%{" "}
              <span className="text-xs font-sans font-normal text-muted-foreground">
                saved
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1 font-mono tabular-nums">
              In: {formatCurrency(marketHealth.monthlyIncome, currency)} • Out:{" "}
              {formatCurrency(marketHealth.monthlyBurn, currency)}
            </p>
          </CardContent>
        </Card>

        <Card className="fintech-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Personal Inflation (CPI)
            </CardTitle>
            <Flame className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
              {inflation.personalInflationRate}%{" "}
              <span className="text-xs font-sans font-normal text-muted-foreground">
                YoY
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1 font-mono tabular-nums">
              Cash drag: -{formatCurrency(inflation.annualPurchasingPowerLoss, currency)}/yr
            </p>
          </CardContent>
        </Card>

        <Card className="fintech-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Wealth Health Score
            </CardTitle>
            <ShieldCheck className="h-4 w-4 text-indigo-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono tabular-nums">
              {marketHealth.healthScore}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                / 100
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1 font-mono tabular-nums">
              {marketHealth.emergencyRunwayMonths} mo liquid emergency runway
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Silent Wealth Erosion (Cash Drag) Ticker */}
      <CashDragTicker inflation={inflation} currency={currency} />

      {/* Red-Zone Budget Guardrail */}
      <BudgetProgress
        initialBudget={budgetData?.budget}
        currentExpenses={budgetData?.currentExpenses || 0}
        currency={currency}
      />

      {/* Spending Anomalies & Multi-Channel Alerts */}
      <AnomaliesGuardrailPanel
        initialAnomalies={guardrails.anomalies}
        initialChannelConfig={guardrails.channelConfig}
        currency={currency}
      />

      {/* AI CFO & Inflation Brief Strip */}
      <Card className="fintech-card border-indigo-500/25 bg-gradient-to-r from-indigo-500/5 via-blue-500/5 to-emerald-500/5">
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-600" />
              CashWise AI CFO Brief
            </CardTitle>
            <CardDescription className="text-xs">
              Live spending, inflation hurdle &amp; capital deployment guidance
            </CardDescription>
          </div>
          <Link href="/insights">
            <Button variant="outline" size="sm" className="gap-1.5 h-8 text-xs">
              Open Copilot &amp; Simulator
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-3">
            {aiInsights.slice(0, 3).map((insight, idx) => (
              <div
                key={idx}
                className="rounded-lg border bg-card/80 p-3.5 text-xs leading-relaxed text-foreground"
              >
                <span className="font-mono text-[10px] font-bold text-blue-600 block mb-1">
                  SIGNAL 0{idx + 1}
                </span>
                {insight}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Cashflow Velocity + Monthly Allocation + Recent Ledger */}
      <DashboardOverview
        accounts={accounts}
        transactions={transactions}
        currency={currency}
      />

      {/* Accounts Portfolio Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              Connected Accounts &amp; Demat Ledgers
            </h2>
            <p className="text-xs text-muted-foreground">
              Manage bank checking, savings, brokerage Demat, and credit accounts
            </p>
          </div>
          {!isEmptyState && <SeedDemoButton label="Refresh Demo Data" />}
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <CreateAccountDrawer>
            <Card className="fintech-card hover:border-blue-500/50 hover:shadow-md cursor-pointer border-dashed min-h-[172px] flex items-center justify-center">
              <CardContent className="flex flex-col items-center justify-center text-muted-foreground p-6">
                <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center mb-2">
                  <Plus className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium text-foreground">
                  Add New Account
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Bank, Demat, MF, or Credit
                </p>
              </CardContent>
            </Card>
          </CreateAccountDrawer>

          {accounts.map((account) => (
            <AccountCard
              key={account.id}
              account={account}
              currency={currency}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
