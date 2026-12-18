"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  FileSpreadsheet,
  Loader2,
  Lock,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RealCpiCard } from "@/components/real-cpi-card";
import { formatCurrency } from "@/lib/format";

export function PublicAuditClient() {
  const fileInputRef = useRef(null);
  const [cashBalance, setCashBalance] = useState("250000");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [fileName, setFileName] = useState("");

  const submitAudit = async ({ file = null, useSample = false }) => {
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("cashBalance", cashBalance || "250000");
      formData.append("useSample", useSample ? "true" : "false");
      if (file) {
        formData.append("file", file);
        setFileName(file.name);
      } else if (useSample) {
        setFileName("sample-indian-statement.csv");
      }

      const res = await fetch("/api/audit", {
        method: "POST",
        body: formData,
      });

      const payload = await res.json();
      if (!res.ok || !payload?.success) {
        toast.error(payload?.error || "Could not complete statement audit.");
        return;
      }

      setResult(payload.audit);
      toast.success(
        `Audited ${payload.audit.transactionCount} entries in memory (nothing saved).`
      );
    } catch (error) {
      toast.error(error?.message || "Statement audit failed.");
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleFilePick = (file) => {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      toast.error("Please select a statement file under 4MB.");
      return;
    }
    submitAudit({ file, useSample: false });
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="space-y-3 max-w-3xl">
        <div className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          In-memory only · Never stored unless you sign up
        </div>
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-foreground">
          10-second statement &amp; cash drag audit
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
          Upload one bank or credit card statement (CSV, TXT, or PDF) to see
          your real personal inflation rate, monthly loss on idle savings, and
          hidden recurring fees—with zero account required.
        </p>
      </div>

      {/* Upload & Controls Card */}
      <Card className="border bg-card">
        <CardHeader className="pb-4">
          <CardTitle className="text-base font-semibold">
            Upload a statement
          </CardTitle>
          <CardDescription className="text-xs">
            Supports Indian &amp; global CSV exports, CAMS/KFin CAS text, or PDF
            statements up to 4MB.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div className="space-y-1.5">
              <label
                htmlFor="idle-cash-input"
                className="block text-xs font-medium text-foreground"
              >
                Idle savings balance (₹)
              </label>
              <Input
                id="idle-cash-input"
                type="number"
                min="0"
                step="1000"
                value={cashBalance}
                onChange={(e) => setCashBalance(e.target.value)}
                placeholder="250000"
                className="font-mono tabular-nums"
              />
            </div>

            <div className="md:col-span-2 flex flex-wrap items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.txt,.pdf,text/csv,text/plain,application/pdf"
                className="hidden"
                onChange={(e) => handleFilePick(e.target.files?.[0])}
              />
              <Button
                type="button"
                disabled={loading}
                onClick={() => fileInputRef.current?.click()}
                className="gap-2"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UploadCloud className="h-4 w-4" />
                )}
                {loading ? "Auditing statement..." : "Upload CSV or PDF"}
              </Button>

              <Button
                type="button"
                variant="outline"
                disabled={loading}
                onClick={() => submitAudit({ useSample: true })}
                className="gap-2"
              >
                <Sparkles className="h-4 w-4 text-indigo-500" />
                Try sample statement
              </Button>

              {fileName && (
                <span className="text-xs text-muted-foreground font-mono flex items-center gap-1.5">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  {fileName}
                </span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Audit Results */}
      {result && result.hasData && (
        <div className="space-y-6">
          {/* Top 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border bg-card">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">
                  Personal inflation
                </CardDescription>
                <CardTitle className="text-2xl font-mono tabular-nums">
                  {result.inflation.personalCpi.toFixed(1)}%
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground font-mono tabular-nums">
                {result.inflation.inflationSpread >= 0 ? "+" : ""}
                {result.inflation.inflationSpread.toFixed(1)}% vs{" "}
                {result.inflation.headlineCpi.toFixed(1)}% CPI
              </CardContent>
            </Card>

            <Card className="border bg-card">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">
                  Monthly idle cash loss
                </CardDescription>
                <CardTitle className="text-2xl font-mono tabular-nums text-rose-600 dark:text-rose-400">
                  {formatCurrency(result.inflation.monthlyCashDrag, "INR")}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground font-mono tabular-nums">
                {formatCurrency(result.inflation.annualCashDrag, "INR")} / yr @
                3% bank yield
              </CardContent>
            </Card>

            <Card className="border bg-card">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">
                  Recurring outflows / yr
                </CardDescription>
                <CardTitle className="text-2xl font-mono tabular-nums">
                  {formatCurrency(result.subscriptions.annualTotal, "INR")}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground font-mono tabular-nums">
                {result.subscriptions.count} detected subscriptions &amp; bills
              </CardContent>
            </Card>

            <Card className="border bg-card">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">
                  Flagged fees &amp; hikes
                </CardDescription>
                <CardTitle className="text-2xl font-mono tabular-nums text-amber-600 dark:text-amber-400">
                  {formatCurrency(result.recoverableImpact, "INR")}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground font-mono tabular-nums">
                {result.anomalies.length} alert
                {result.anomalies.length === 1 ? "" : "s"} across{" "}
                {result.transactionCount} entries
              </CardContent>
            </Card>
          </div>

          {/* Shareable Real CPI Card */}
          <RealCpiCard
            personalCpi={result.inflation.personalCpi}
            headlineCpi={result.inflation.headlineCpi}
            inflationSpread={result.inflation.inflationSpread}
            topCategories={result.inflation.topCategories}
            periodLabel="Statement snapshot"
          />

          {/* Subscriptions & Anomalies Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="border bg-card">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold">
                  Recurring Subscriptions &amp; Bills
                </CardTitle>
                <CardDescription className="text-xs">
                  Annualized cost estimated from statement cadence.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {result.subscriptions.items.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4">
                    No recurring subscriptions detected in this statement window.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Merchant</TableHead>
                        <TableHead className="text-xs text-right">
                          Monthly
                        </TableHead>
                        <TableHead className="text-xs text-right">
                          Annualized
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.subscriptions.items.map((sub, idx) => (
                        <TableRow key={`${sub.merchant}-${idx}`}>
                          <TableCell className="text-xs font-medium">
                            {sub.merchant}
                            <span className="ml-2 text-[11px] text-muted-foreground font-normal">
                              ({sub.chargesCount}x)
                            </span>
                          </TableCell>
                          <TableCell className="text-xs text-right font-mono tabular-nums">
                            {formatCurrency(sub.monthlyEstimate, "INR")}
                          </TableCell>
                          <TableCell className="text-xs text-right font-mono tabular-nums font-medium">
                            {formatCurrency(sub.annualEstimate, "INR")}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card className="border bg-card">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold">
                  Detected Fees, Hikes &amp; Duplicates
                </CardTitle>
                <CardDescription className="text-xs">
                  Deterministic checks for price jumps, stealth surcharges, and
                  double debits.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {result.anomalies.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4">
                    No subscription hikes, duplicate debits, or stealth fees
                    detected.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {result.anomalies.map((item, idx) => (
                      <div
                        key={`${item.type}-${idx}`}
                        className="rounded-lg border p-3 flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                            <span className="text-xs font-medium text-foreground">
                              {item.title}
                            </span>
                            <Badge variant="outline" className="text-[10px]">
                              {item.severity}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {item.summary}
                          </p>
                        </div>
                        <span className="text-xs font-mono tabular-nums font-medium shrink-0">
                          {formatCurrency(item.amountImpact, "INR")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Sign-up Conversion CTA */}
          <Card className="border bg-card">
            <CardContent className="p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-1.5 max-w-xl">
                <h2 className="text-lg font-semibold tracking-tight text-foreground">
                  Want these checks running automatically every month?
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Create a private CashWise ledger to track net worth, auto-scan
                  monthly statements, and receive instant Red-Zone spending
                  alerts before budget caps break.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link href="/sign-up">
                  <Button className="gap-2">
                    Create free account
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/dashboard">
                  <Button variant="outline">Open dashboard</Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
