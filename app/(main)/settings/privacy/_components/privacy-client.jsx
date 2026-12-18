"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  Check,
  Download,
  Loader2,
  ShieldCheck,
  Trash2,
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
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  exportUserFinancialBundle,
  permanentlyDeleteUserAccount,
  toggleSandboxProPlan,
} from "@/actions/privacy";

function triggerBrowserDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function PrivacyClient({ initialState }) {
  const router = useRouter();
  const { email, subscription, effectivePlan, counts } = initialState;

  const [exporting, setExporting] = useState(false);
  const [updatingPlan, setUpdatingPlan] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  const isPro = effectivePlan === "PRO_CFO";

  const handlePlanToggle = async () => {
    setUpdatingPlan(true);
    try {
      const res = await toggleSandboxProPlan(isPro ? "CANCEL" : "ACTIVATE");
      if (!res?.success) {
        toast.error(res?.error || "Could not update subscription.");
        return;
      }
      toast.success(
        isPro
          ? "Switched to Free Personal Ledger."
          : "Pro CFO (₹149/mo UPI Autopay sandbox) activated."
      );
      router.refresh();
    } finally {
      setUpdatingPlan(false);
    }
  };

  const handleExport = async (kind) => {
    setExporting(true);
    try {
      const res = await exportUserFinancialBundle();
      if (!res?.success) {
        toast.error(res?.error || "Export failed.");
        return;
      }

      const dateSuffix = new Date().toISOString().slice(0, 10);
      if (kind === "JSON") {
        triggerBrowserDownload(
          res.jsonPayload,
          `cashwise-ledger-${dateSuffix}.json`,
          "application/json"
        );
      } else {
        triggerBrowserDownload(
          res.csvPayload,
          `cashwise-transactions-${dateSuffix}.csv`,
          "text/csv"
        );
      }
      toast.success(`Downloaded ${kind} export.`);
    } finally {
      setExporting(false);
    }
  };

  const handlePermanentDelete = async () => {
    if (confirmText.trim() !== "DELETE MY ACCOUNT") {
      toast.error('Type "DELETE MY ACCOUNT" exactly to confirm.');
      return;
    }

    setDeleting(true);
    try {
      const res = await permanentlyDeleteUserAccount({
        confirmationText: confirmText.trim(),
      });
      if (!res?.success) {
        toast.error(res?.error || "Could not delete account.");
        return;
      }
      toast.success("All ledger records permanently deleted.");
      window.location.href = "/";
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Zero-Ad & Zero-Loan-Spam Trust Pledge */}
      <Card className="border bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Zero-Ad &amp; Zero-Loan-Spam Pledge
          </CardTitle>
          <CardDescription className="text-xs">
            CashWise is reader-funded software—never an affiliate credit or loan
            marketplace.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-muted-foreground">
          <div className="rounded-lg border p-3 space-y-1">
            <p className="font-medium text-foreground">No credit spam</p>
            <p>
              We never sell your cashflow profile to NBFCs, DSA agents, or
              predatory loan apps.
            </p>
          </div>
          <div className="rounded-lg border p-3 space-y-1">
            <p className="font-medium text-foreground">Tenant-isolated DB</p>
            <p>
              Every query is authenticated server-side and scoped strictly to
              your Clerk session.
            </p>
          </div>
          <div className="rounded-lg border p-3 space-y-1">
            <p className="font-medium text-foreground">Full ownership</p>
            <p>
              {counts.accounts} accounts · {counts.transactions} entries ·{" "}
              {counts.consents} AA consents — export or wipe anytime.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Plan & UPI Autopay Card */}
      <Card className="border bg-card">
        <CardHeader className="pb-4 border-b bg-muted/20">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CardTitle className="text-base font-semibold">
                  Subscription &amp; UPI Autopay
                </CardTitle>
                <Badge variant={isPro ? "default" : "outline"} className="font-mono text-[11px]">
                  {effectivePlan}
                </Badge>
              </div>
              <CardDescription className="text-xs">
                Account: {email}
                {subscription?.currentPeriodEnd && isPro
                  ? ` · Active through ${format(new Date(subscription.currentPeriodEnd), "dd MMM yyyy")}`
                  : ""}
              </CardDescription>
            </div>

            <Button
              type="button"
              size="sm"
              variant={isPro ? "outline" : "default"}
              disabled={updatingPlan}
              onClick={handlePlanToggle}
            >
              {updatingPlan && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
              {isPro
                ? "Downgrade to Free"
                : "Activate Pro CFO (₹149/mo UPI Sandbox)"}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="rounded-lg border p-4 space-y-2">
            <p className="font-semibold text-foreground">FREE · ₹0/mo</p>
            <ul className="space-y-1.5 text-muted-foreground">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                Core personal ledger &amp; CSV imports
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                Personal inflation rate &amp; idle cash loss
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                Instant Resend budget cap email alerts
              </li>
            </ul>
          </div>

          <div className="rounded-lg border p-4 space-y-2">
            <p className="font-semibold text-foreground">
              PRO_CFO · ₹149/mo (UPI Autopay)
            </p>
            <ul className="space-y-1.5 text-muted-foreground">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-indigo-500" />
                Unlimited receipt OCR + live RBI AA TSP sync
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-indigo-500" />
                WhatsApp, Telegram &amp; PWA Web Push guardrails
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-indigo-500" />
                Shared Household workspaces &amp; AI CFO simulator
              </li>
            </ul>
          </div>
        </CardContent>
      </Card>

      {/* One-Click Data Export */}
      <Card className="border bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold">
            One-click full data export
          </CardTitle>
          <CardDescription className="text-xs">
            Download your complete ledger, accounts, budgets, CPI snapshots,
            and consent logs.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={exporting}
            onClick={() => handleExport("JSON")}
            className="gap-2"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Export full JSON bundle
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={exporting}
            onClick={() => handleExport("CSV")}
            className="gap-2"
          >
            <Download className="h-4 w-4" />
            Export transactions CSV
          </Button>
        </CardContent>
      </Card>

      {/* Danger Zone Permanent Delete */}
      <Card className="border border-rose-500/30 bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-2">
            <Trash2 className="h-4 w-4" />
            Danger zone · Permanent deletion
          </CardTitle>
          <CardDescription className="text-xs">
            Atomically deletes your CashWise user profile, accounts,
            transactions, budgets, consents, and workspaces. This cannot be
            undone.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <Input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder='Type "DELETE MY ACCOUNT" to confirm'
            className="max-w-sm text-xs font-mono"
          />
          <Button
            type="button"
            variant="destructive"
            disabled={deleting || confirmText.trim() !== "DELETE MY ACCOUNT"}
            onClick={handlePermanentDelete}
            className="gap-1.5"
          >
            {deleting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            Permanently delete account
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
