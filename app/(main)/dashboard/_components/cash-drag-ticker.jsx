"use client";

import Link from "next/link";
import { ArrowRight, Flame, TrendingDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";

export function CashDragTicker({ inflation, currency = "INR" }) {
  if (!inflation) return null;

  const monthlyDrag = Number(inflation.monthlyPurchasingPowerLoss || 0);
  const annualDrag = Number(inflation.annualPurchasingPowerLoss || 0);
  const idleCash = Number(inflation.idleCashBalance || 0);
  const w3m = inflation.windows?.["3M"];
  const w6m = inflation.windows?.["6M"];
  const wYoy = inflation.windows?.YOY;

  return (
    <Card className="fintech-card border-rose-500/25 bg-gradient-to-r from-rose-500/5 via-amber-500/5 to-background">
      <CardContent className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge
              variant="outline"
              className="border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[11px] font-semibold gap-1"
            >
              <TrendingDown className="h-3 w-3" />
              SILENT WEALTH EROSION (CASH DRAG)
            </Badge>
            {inflation.historyStatus === "INSUFFICIENT_HISTORY" && (
              <Badge variant="secondary" className="text-[10px]">
                Early Estimate (&lt;60d history)
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
              -{formatCurrency(monthlyDrag, currency)}/mo
            </span>
            <span className="text-xs sm:text-sm text-muted-foreground font-mono tabular-nums">
              (-{formatCurrency(annualDrag, currency)}/yr real purchasing power
              lost on {formatCurrency(idleCash, currency)} idle bank cash @{" "}
              {inflation.assumedSavingsYield ?? 3}% savings vs.{" "}
              {inflation.personalInflationRate}% Personal CPI)
            </span>
          </div>

          {inflation.basketBreakdown?.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] font-medium text-muted-foreground">
                Top CPI Drivers:
              </span>
              {inflation.basketBreakdown.slice(0, 4).map((item) => (
                <Badge
                  key={item.category}
                  variant="outline"
                  className="text-[11px] font-mono tabular-nums gap-1 bg-card"
                >
                  <Flame className="h-3 w-3 text-amber-500" />
                  {item.label}: {item.sharePercent}% ({item.inflationRate}% CPI)
                </Badge>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3 shrink-0">
          <div className="flex items-center gap-2 font-mono tabular-nums text-xs">
            <div className="rounded-lg border bg-card px-2.5 py-1.5 text-center">
              <div className="text-[10px] text-muted-foreground">3M CPI</div>
              <div className="font-bold">{w3m?.personalCpi ?? inflation.personalInflationRate}%</div>
            </div>
            <div className="rounded-lg border bg-card px-2.5 py-1.5 text-center">
              <div className="text-[10px] text-muted-foreground">6M CPI</div>
              <div className="font-bold">{w6m?.personalCpi ?? inflation.personalInflationRate}%</div>
            </div>
            <div className="rounded-lg border bg-card px-2.5 py-1.5 text-center">
              <div className="text-[10px] text-muted-foreground">YoY CPI</div>
              <div className="font-bold">{wYoy?.personalCpi ?? inflation.personalInflationRate}%</div>
            </div>
          </div>

          <Link href="/insights">
            <Button size="sm" variant="outline" className="gap-1.5 text-xs">
              Deploy Idle Cash
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
