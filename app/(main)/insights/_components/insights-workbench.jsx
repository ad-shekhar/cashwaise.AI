"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Bot,
  Flame,
  LineChart as LineChartIcon,
  Loader2,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/format";
import { RealCpiCard } from "@/components/real-cpi-card";

const QUICK_PROMPTS = [
  "How much purchasing power am I losing to inflation on idle cash?",
  "Am I on track to breach my monthly budget cap this cycle?",
  "Where can I cut 15% of spending without lifestyle shock?",
  "How should I deploy surplus cash across debt, gold, and equity?",
];

export function InsightsWorkbench({ intel }) {
  const { user, inflation, marketHealth, aiInsights, cpiSnapshots = [] } = intel;
  const currency = user.currency || "INR";
  const [cpiWindow, setCpiWindow] = useState("3M");
  const [taxSlab, setTaxSlab] = useState(30);

  const activeBenchmarks =
    marketHealth.benchmarksByTaxSlab?.[taxSlab] || marketHealth.benchmarks || [];
  const stressTests = marketHealth.stressTests || [];

  const activeWindow =
    inflation.windows?.[cpiWindow] || {
      personalCpi: inflation.personalInflationRate,
      breakdown: inflation.basketBreakdown || [],
      historyStatus: inflation.historyStatus,
      totalSpend: 0,
    };

  const [messages, setMessages] = useState([
    {
      role: "assistant",
      source: "telemetry",
      content: `Hi ${user.name || "there"} — I'm plugged into your live CashWise.AI ledger. Your personal CPI is tracking at ${inflation.personalInflationRate}% YoY, your wealth health score is ${marketHealth.healthScore}/100, and your 30-day savings rate is ${marketHealth.savingsRate}%. Ask me anything about your budget, inflation drag, or capital allocation.`,
    },
  ]);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);

  const sendQuestion = async (promptText) => {
    const trimmed = (promptText ?? question).trim();
    if (!trimmed || asking) return;

    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    if (!promptText) setQuestion("");
    setAsking(true);

    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed }),
      });

      const payload = await res.json();
      if (!res.ok || !payload.success) {
        throw new Error(payload.error || "Failed to reach CashWise AI Buddy");
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          source: payload.source,
          modelUsed: payload.modelUsed,
          toolsInvoked: payload.toolsInvoked || [],
          refused: Boolean(payload.refused),
          content: payload.reply,
        },
      ]);
    } catch (error) {
      toast.error(error?.message || "AI Buddy could not respond");
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          source: "error",
          content:
            "I encountered a temporary issue analyzing your request. Please retry in a moment.",
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Macro Telemetry Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="fintech-card">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase">
              Personal Inflation
            </CardTitle>
            <Flame className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono tabular-nums">
              {inflation.personalInflationRate}%
            </div>
            <p className="text-xs text-muted-foreground mt-1 font-mono">
              {inflation.inflationSpread >= 0 ? "+" : ""}
              {inflation.inflationSpread}% vs {inflation.headlineCpi}% CPI
            </p>
          </CardContent>
        </Card>

        <Card className="fintech-card">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase">
              Idle Cash Erosion
            </CardTitle>
            <ShieldAlert className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
              -{formatCurrency(inflation.annualPurchasingPowerLoss, currency)}
            </div>
            <p className="text-xs text-muted-foreground mt-1 font-mono">
              /year on {formatCurrency(inflation.idleCashBalance, currency)} bank cash
            </p>
          </CardContent>
        </Card>

        <Card className="fintech-card">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase">
              Demat &amp; Invested
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono tabular-nums">
              {formatCurrency(inflation.investedBalance, currency)}
            </div>
            <p className="text-xs text-muted-foreground mt-1 font-mono">
              {marketHealth.investedRatio}% of gross assets
            </p>
          </CardContent>
        </Card>

        <Card className="fintech-card">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase">
              Emergency Runway
            </CardTitle>
            <ShieldCheck className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono tabular-nums">
              {marketHealth.emergencyRunwayMonths} mo
            </div>
            <p className="text-xs text-muted-foreground mt-1 font-mono">
              Health Score: {marketHealth.healthScore}/100
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Workbench Tabs */}
      <Tabs defaultValue="buddy" className="w-full">
        <TabsList className="grid w-full grid-cols-3 lg:w-[540px]">
          <TabsTrigger value="buddy" className="gap-1.5">
            <Bot className="h-4 w-4" />
            AI Finance Buddy
          </TabsTrigger>
          <TabsTrigger value="inflation" className="gap-1.5">
            <Flame className="h-4 w-4" />
            Inflation Lab
          </TabsTrigger>
          <TabsTrigger value="markets" className="gap-1.5">
            <LineChartIcon className="h-4 w-4" />
            Market Yields
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: AI FINANCE & INFLATION BUDDY */}
        <TabsContent value="buddy" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="fintech-card lg:col-span-2 flex flex-col">
              <CardHeader className="border-b pb-4">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-semibold flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-blue-600" />
                      CashWise Conversational CFO
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Grounded in your real account balances, burn rate, and
                      personal CPI basket
                    </CardDescription>
                  </div>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    LIVE CONTEXT
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="p-4 flex-1 flex flex-col gap-4">
                <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                  {messages.map((msg, i) => (
                    <div
                      key={i}
                      className={`flex ${
                        msg.role === "user" ? "justify-end" : "justify-start"
                      }`}
                    >
                      <div
                        className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                          msg.role === "user"
                            ? "bg-primary text-primary-foreground"
                            : "border bg-muted/40 text-foreground"
                        }`}
                      >
                        {msg.content}
                        {(msg.modelUsed || msg.toolsInvoked?.length > 0) && (
                          <div className="mt-2 pt-2 border-t border-border/40 flex flex-wrap items-center gap-1.5 text-[10px] font-mono opacity-75">
                            {msg.modelUsed && <span>engine: {msg.modelUsed}</span>}
                            {msg.toolsInvoked?.map((t, idx) => (
                              <Badge
                                key={`${t.name}-${idx}`}
                                variant="secondary"
                                className="text-[9px] px-1.5 py-0 font-mono"
                              >
                                {t.name}()
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {asking && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground px-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Computing cashflow &amp; inflation scenario...
                    </div>
                  )}
                </div>

                {/* Quick Prompts */}
                <div className="flex flex-wrap gap-2 pt-2 border-t">
                  {QUICK_PROMPTS.map((qp) => (
                    <button
                      key={qp}
                      type="button"
                      onClick={() => sendQuestion(qp)}
                      disabled={asking}
                      className="text-xs px-2.5 py-1.5 rounded-lg border bg-card hover:bg-muted transition-colors text-left"
                    >
                      {qp}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendQuestion();
                  }}
                  className="flex gap-2"
                >
                  <Input
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Ask about your budget runway, inflation impact, or surplus allocation..."
                    disabled={asking}
                  />
                  <Button type="submit" disabled={asking || !question.trim()}>
                    <Send className="h-4 w-4" />
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* CFO Signal Cards */}
            <Card className="fintech-card">
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  Automated Executive Signals
                </CardTitle>
                <CardDescription className="text-xs">
                  Monthly audit generated from your transaction history
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {aiInsights.map((insight, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border bg-muted/30 p-3.5 text-xs leading-relaxed"
                  >
                    <div className="font-mono text-[10px] font-bold text-blue-600 mb-1">
                      INSIGHT 0{idx + 1}
                    </div>
                    {insight}
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 2: PERSONAL INFLATION LAB */}
        <TabsContent value="inflation" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* 10-Year Purchasing Power Simulator */}
            <Card className="fintech-card">
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  10-Year Real Purchasing Power Simulator
                </CardTitle>
                <CardDescription className="text-xs">
                  Real inflation-adjusted value of{" "}
                  <span className="font-mono font-semibold">
                    {formatCurrency(inflation.baseCapital, currency)}
                  </span>{" "}
                  at your {inflation.personalInflationRate}% personal CPI
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[310px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={inflation.projection}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="hsl(var(--border))"
                      />
                      <XAxis
                        dataKey="year"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                        width={62}
                        tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
                      />
                      <Tooltip
                        formatter={(val) => formatCurrency(val, currency)}
                        contentStyle={{
                          backgroundColor: "hsl(var(--popover))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: "var(--radius)",
                          fontSize: "12px",
                        }}
                      />
                      <Legend />
                      <Area
                        type="monotone"
                        dataKey="equityIndexReal"
                        name="Index Equity (12.5%)"
                        stroke="#10b981"
                        fill="#10b981"
                        fillOpacity={0.14}
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="balancedDebtGoldReal"
                        name="Debt + Gold (8.5%)"
                        stroke="#3b82f6"
                        fill="#3b82f6"
                        fillOpacity={0.12}
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="idleCashReal"
                        name="Idle Cash (0%)"
                        stroke="#f43f5e"
                        fill="#f43f5e"
                        fillOpacity={0.12}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Category Inflation Basket */}
            <Card className="fintech-card">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base font-semibold">
                    Personal CPI Basket ({cpiWindow} Rolling:{" "}
                    {activeWindow.personalCpi}%)
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {activeWindow.historyStatus === "INSUFFICIENT_HISTORY"
                      ? "Early estimate (<60d window) • Category weights & attribution"
                      : "Verified spending weights & category attribution"}
                  </CardDescription>
                </div>

                <div className="inline-flex rounded-lg border p-0.5 bg-muted/40 self-start">
                  {["3M", "6M", "YOY"].map((win) => (
                    <Button
                      key={win}
                      type="button"
                      size="sm"
                      variant={cpiWindow === win ? "secondary" : "ghost"}
                      className="h-7 px-2.5 text-xs font-mono"
                      onClick={() => setCpiWindow(win)}
                    >
                      {win}
                    </Button>
                  ))}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {activeWindow.breakdown.length === 0 ? (
                  <div className="h-[260px] flex items-center justify-center text-sm text-muted-foreground">
                    Record categorized expenses to build your CPI basket
                  </div>
                ) : (
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={activeWindow.breakdown.slice(0, 7)}
                        layout="vertical"
                        margin={{ left: 20, right: 16 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          horizontal={false}
                          stroke="hsl(var(--border))"
                        />
                        <XAxis
                          type="number"
                          fontSize={11}
                          tickFormatter={(v) => `${v}%`}
                        />
                        <YAxis
                          type="category"
                          dataKey="category"
                          fontSize={11}
                          width={95}
                          tickLine={false}
                          axisLine={false}
                        />
                        <Tooltip
                          formatter={(val) => [`${val}% YoY`, "Category CPI"]}
                          contentStyle={{
                            backgroundColor: "hsl(var(--popover))",
                            border: "1px solid hsl(var(--border))",
                            borderRadius: "var(--radius)",
                            fontSize: "12px",
                          }}
                        />
                        <Bar
                          dataKey="inflationRate"
                          name="Inflation Rate %"
                          fill="#f59e0b"
                          radius={[0, 4, 4, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {inflation.recurringAttribution && (
                  <div className="rounded-lg border bg-muted/20 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-muted-foreground">
                      Recurring &amp; Subscriptions Share:
                    </span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatCurrency(inflation.recurringAttribution.spend, currency)} (
                      {inflation.recurringAttribution.sharePercent}% @{" "}
                      {inflation.recurringAttribution.inflationRate}% CPI)
                    </span>
                  </div>
                )}

                {cpiSnapshots.length > 0 && (
                  <div className="pt-2 border-t flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-muted-foreground">Saved Monthly Snapshots:</span>
                    {cpiSnapshots.slice(0, 4).map((snap) => (
                      <Badge key={snap.id} variant="outline" className="font-mono text-[10px]">
                        {snap.monthKey}: {snap.personalCpi}%
                      </Badge>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <RealCpiCard
            personalCpi={activeWindow.personalCpi}
            headlineCpi={inflation.headlineCpi}
            inflationSpread={Number(
              (activeWindow.personalCpi - inflation.headlineCpi).toFixed(2)
            )}
            topCategories={activeWindow.breakdown || []}
            periodLabel={`${cpiWindow} personal spending basket`}
          />
        </TabsContent>

        {/* TAB 3: MARKET & DEMAT YIELD MATRIX */}
        <TabsContent value="markets" className="space-y-6">
          <Card className="fintech-card">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-semibold">
                  After-Tax, After-CPI Real Yield Matrix ({inflation.personalInflationRate}% Personal CPI)
                </CardTitle>
                <CardDescription className="text-xs">
                  Fisher Real Yield = ((1 + Nominal × (1 − Tax)) / (1 + Personal CPI)) − 1
                </CardDescription>
              </div>

              <div className="flex items-center gap-2 self-start">
                <span className="text-xs text-muted-foreground">Tax Slab:</span>
                <div className="inline-flex rounded-lg border p-0.5 bg-muted/40">
                  {[0, 10, 20, 30].map((slab) => (
                    <Button
                      key={slab}
                      type="button"
                      size="sm"
                      variant={taxSlab === slab ? "secondary" : "ghost"}
                      className="h-7 px-2.5 text-xs font-mono"
                      onClick={() => setTaxSlab(slab)}
                    >
                      {slab}%
                    </Button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-xs text-muted-foreground text-left">
                      <th className="py-3 pr-4 font-medium">Instrument</th>
                      <th className="py-3 px-3 font-medium">Asset Class</th>
                      <th className="py-3 px-3 font-medium text-right">
                        Nominal
                      </th>
                      <th className="py-3 px-3 font-medium text-right">
                        Eff. Tax
                      </th>
                      <th className="py-3 px-3 font-medium text-right">
                        Post-Tax
                      </th>
                      <th className="py-3 px-3 font-medium text-right">
                        Real Yield
                      </th>
                      <th className="py-3 px-3 font-medium">Liquidity</th>
                      <th className="py-3 pl-3 font-medium text-right">
                        Verdict
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {activeBenchmarks.map((row) => (
                      <tr key={row.id}>
                        <td className="py-3.5 pr-4 font-medium">{row.name}</td>
                        <td className="py-3.5 px-3 text-muted-foreground text-xs">
                          {row.assetClass}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          {row.nominalYield.toFixed(2)}%
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs text-muted-foreground">
                          {row.effectiveTaxRate?.toFixed(1) ?? "0.0"}%
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          {row.postTaxYield?.toFixed(2) ?? row.nominalYield.toFixed(2)}%
                        </td>
                        <td
                          className={`py-3.5 px-3 text-right font-mono tabular-nums font-semibold ${
                            row.beatsInflation
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {row.realYield >= 0 ? "+" : ""}
                          {row.realYield.toFixed(2)}%
                        </td>
                        <td className="py-3.5 px-3 text-xs text-muted-foreground">
                          {row.liquidity} • {row.horizon}
                        </td>
                        <td className="py-3.5 pl-3 text-right">
                          <Badge
                            variant="outline"
                            className={
                              row.beatsInflation
                                ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30"
                                : "bg-rose-500/10 text-rose-600 border-rose-500/30"
                            }
                          >
                            {row.beatsInflation ? "Beats CPI" : "Loses Value"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Portfolio Stress Testing */}
          <Card className="fintech-card">
            <CardHeader>
              <CardTitle className="text-base font-semibold">
                Portfolio Stress Testing
              </CardTitle>
              <CardDescription className="text-xs">
                Deterministic shock simulations across your current cash, Demat,
                and monthly burn rate
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                {stressTests.map((scenario) => {
                  const isHealthy =
                    scenario.status === "RESILIENT" ||
                    scenario.status === "SURVIVES" ||
                    scenario.status === "CONTAINED";
                  return (
                    <div
                      key={scenario.id}
                      className="rounded-xl border bg-muted/20 p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm">
                          {scenario.name}
                        </span>
                        <Badge
                          variant="outline"
                          className={
                            isHealthy
                              ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-[10px]"
                              : "bg-amber-500/10 text-amber-600 border-amber-500/30 text-[10px]"
                          }
                        >
                          {scenario.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {scenario.shockDescription}
                      </p>
                      <div className="flex items-center justify-between pt-1 text-xs font-mono tabular-nums">
                        <span className="text-rose-600 dark:text-rose-400 font-semibold">
                          Impact: {formatCurrency(scenario.impactAmount, currency)}
                        </span>
                        <span className="text-foreground">
                          Stressed Net: {formatCurrency(scenario.stressedNetWorth, currency)}
                        </span>
                      </div>
                      <p className="text-xs text-foreground/85 pt-1 border-t">
                        {scenario.takeaway}
                      </p>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
