"use client";

import { useState, useEffect } from "react";
import {
  AlertTriangle,
  BellRing,
  Check,
  MailCheck,
  Pencil,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import useFetch from "@/hooks/use-fetch";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { updateBudget, triggerTestBudgetAlert } from "@/actions/budget";
import { formatCurrency, getMonthBounds } from "@/lib/format";

export function BudgetProgress({
  initialBudget,
  currentExpenses = 0,
  currency = "INR",
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [newBudget, setNewBudget] = useState(
    initialBudget?.amount?.toString() || ""
  );
  const [warningThreshold, setWarningThreshold] = useState(
    initialBudget?.warningThreshold?.toString() || "80"
  );
  const [redZoneThreshold, setRedZoneThreshold] = useState(
    initialBudget?.redZoneThreshold?.toString() || "90"
  );
  const [sendingTest, setSendingTest] = useState(false);

  const {
    loading: isLoading,
    fn: updateBudgetFn,
    data: updatedBudget,
  } = useFetch(updateBudget);

  const budgetAmount = initialBudget ? Number(initialBudget.amount) : 0;
  const warnLimit = initialBudget?.warningThreshold ?? 80;
  const redLimit = initialBudget?.redZoneThreshold ?? 90;

  const percentUsed =
    budgetAmount > 0 ? (currentExpenses / budgetAmount) * 100 : 0;
  const remaining = budgetAmount - currentExpenses;

  const now = new Date();
  const { endOfMonth } = getMonthBounds(now);
  const dayOfMonth = Math.max(1, now.getDate());
  const daysInMonth = endOfMonth.getDate();
  const daysRemaining = Math.max(1, daysInMonth - dayOfMonth);
  const projectedSpend = (currentExpenses / dayOfMonth) * daysInMonth;
  const dailySafeAllowance = remaining > 0 ? remaining / daysRemaining : 0;

  const zoneStatus =
    percentUsed >= 100
      ? {
          label: "EXHAUSTED",
          bar: "bg-rose-600",
          badge: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
        }
      : percentUsed >= redLimit
        ? {
            label: "RED ZONE",
            bar: "bg-rose-500",
            badge: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
          }
        : percentUsed >= warnLimit
          ? {
              label: "WARNING",
              bar: "bg-amber-500",
              badge: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
            }
          : {
              label: "SAFE",
              bar: "bg-emerald-500",
              badge: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
            };

  const handleUpdateBudget = async () => {
    const amount = parseFloat(newBudget);
    const warn = parseInt(warningThreshold, 10);
    const red = parseInt(redZoneThreshold, 10);

    if (isNaN(amount) || amount <= 0) {
      toast.error("Please enter a valid positive monthly cap.");
      return;
    }
    if (isNaN(warn) || isNaN(red) || red <= warn) {
      toast.error("Red-zone threshold must exceed warning threshold.");
      return;
    }

    await updateBudgetFn({
      amount,
      warningThreshold: warn,
      redZoneThreshold: red,
    });
  };

  const handleCancel = () => {
    setNewBudget(initialBudget?.amount?.toString() || "");
    setWarningThreshold(initialBudget?.warningThreshold?.toString() || "80");
    setRedZoneThreshold(initialBudget?.redZoneThreshold?.toString() || "90");
    setIsEditing(false);
  };

  const handleTestAlert = async () => {
    setSendingTest(true);
    try {
      const res = await triggerTestBudgetAlert();
      if (res?.success) {
        toast.success(res.message || "Resend test alert sent!");
      } else {
        toast.error(res?.error || "Failed to send test alert");
      }
    } finally {
      setSendingTest(false);
    }
  };

  useEffect(() => {
    if (updatedBudget?.success) {
      setIsEditing(false);
      toast.success("Budget cap & alert guardrails saved");
    }
  }, [updatedBudget]);

  const latestLog = initialBudget?.alertLogs?.[0];

  return (
    <Card className="fintech-card">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <CardTitle className="text-base font-semibold">
              Monthly Budget Guardrail
            </CardTitle>
            {initialBudget && (
              <Badge variant="outline" className={`text-[11px] font-semibold ${zoneStatus.badge}`}>
                {percentUsed >= redLimit ? (
                  <AlertTriangle className="h-3 w-3 mr-1" />
                ) : (
                  <ShieldCheck className="h-3 w-3 mr-1" />
                )}
                {zoneStatus.label}
              </Badge>
            )}
          </div>

          {!isEditing && (
            <CardDescription className="font-mono tabular-nums text-xs sm:text-sm">
              {initialBudget
                ? `${formatCurrency(currentExpenses, currency)} spent of ${formatCurrency(budgetAmount, currency)} cap`
                : "Set a monthly expense cap to activate real-time Resend red-zone email alerts."}
            </CardDescription>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {initialBudget && !isEditing && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={handleTestAlert}
              disabled={sendingTest}
            >
              <Send className="h-3.5 w-3.5" />
              {sendingTest ? "Dispatching..." : "Test Resend Alert"}
            </Button>
          )}

          {!isEditing && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsEditing(true)}
              className="h-8 text-xs gap-1.5"
            >
              <Pencil className="h-3.5 w-3.5" />
              {initialBudget ? "Adjust Cap" : "Set Budget"}
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {isEditing ? (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end rounded-lg border bg-muted/30 p-3.5">
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">
                Monthly Cap ({currency})
              </label>
              <Input
                type="number"
                value={newBudget}
                onChange={(e) => setNewBudget(e.target.value)}
                placeholder="45000"
                className="font-mono tabular-nums h-9"
                autoFocus
                disabled={isLoading}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">
                Warning Alert (%)
              </label>
              <Input
                type="number"
                min={50}
                max={95}
                value={warningThreshold}
                onChange={(e) => setWarningThreshold(e.target.value)}
                className="font-mono tabular-nums h-9"
                disabled={isLoading}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">
                Red-Zone Alert (%)
              </label>
              <Input
                type="number"
                min={70}
                max={99}
                value={redZoneThreshold}
                onChange={(e) => setRedZoneThreshold(e.target.value)}
                className="font-mono tabular-nums h-9"
                disabled={isLoading}
              />
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                className="flex-1 h-9 gap-1"
                onClick={handleUpdateBudget}
                disabled={isLoading}
              >
                <Check className="h-4 w-4" />
                Save
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9"
                onClick={handleCancel}
                disabled={isLoading}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : initialBudget ? (
          <>
            <div className="space-y-2">
              <Progress value={percentUsed} extraStyles={zoneStatus.bar} />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground font-mono tabular-nums">
                <span>
                  Warn @ {warnLimit}% • Red Zone @ {redLimit}%
                </span>
                <span className="font-semibold text-foreground">
                  {percentUsed.toFixed(1)}% utilized
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="rounded-lg border bg-muted/20 px-3 py-2">
                <div className="text-[11px] text-muted-foreground">
                  {remaining >= 0 ? "Remaining Headroom" : "Cap Overrun"}
                </div>
                <div
                  className={`text-sm font-bold font-mono tabular-nums ${
                    remaining >= 0 ? "text-foreground" : "text-rose-600"
                  }`}
                >
                  {formatCurrency(Math.abs(remaining), currency)}
                </div>
              </div>

              <div className="rounded-lg border bg-muted/20 px-3 py-2">
                <div className="text-[11px] text-muted-foreground">
                  Safe Daily Spend
                </div>
                <div className="text-sm font-bold font-mono tabular-nums">
                  {formatCurrency(dailySafeAllowance, currency)}/d
                </div>
              </div>

              <div className="rounded-lg border bg-muted/20 px-3 py-2">
                <div className="text-[11px] text-muted-foreground">
                  Projected Month-End
                </div>
                <div
                  className={`text-sm font-bold font-mono tabular-nums ${
                    projectedSpend > budgetAmount
                      ? "text-rose-600"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {formatCurrency(projectedSpend, currency)}
                </div>
              </div>

              <div className="rounded-lg border bg-muted/20 px-3 py-2">
                <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <BellRing className="h-3 w-3" />
                  Resend Delivery
                </div>
                <div className="text-xs font-medium mt-0.5 truncate">
                  {latestLog ? (
                    <span
                      className={
                        latestLog.status === "SENT"
                          ? "text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1"
                          : "text-rose-600"
                      }
                    >
                      <MailCheck className="h-3 w-3 shrink-0" />
                      {latestLog.level} ({latestLog.status})
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Armed &amp; Ready</span>
                  )}
                </div>
              </div>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
