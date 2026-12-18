"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Bell,
  Check,
  Loader2,
  ScanSearch,
  Settings2,
  X,
} from "lucide-react";
import { toast } from "sonner";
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
import { Switch } from "@/components/ui/switch";
import {
  runAnomalyScanNow,
  updateAlertChannels,
  updateAnomalyStatus,
} from "@/actions/guardrails";
import { formatCurrency } from "@/lib/format";

export function AnomaliesGuardrailPanel({
  initialAnomalies = [],
  initialChannelConfig,
  currency = "INR",
}) {
  const router = useRouter();
  const [scanning, setScanning] = useState(false);
  const [showChannels, setShowChannels] = useState(false);
  const [savingChannels, setSavingChannels] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);

  const [channels, setChannels] = useState({
    emailEnabled: initialChannelConfig?.emailEnabled ?? true,
    telegramEnabled: initialChannelConfig?.telegramEnabled ?? false,
    telegramChatId: initialChannelConfig?.telegramChatId || "",
    whatsappEnabled: initialChannelConfig?.whatsappEnabled ?? false,
    whatsappPhone: initialChannelConfig?.whatsappPhone || "",
    webPushEnabled: initialChannelConfig?.webPushEnabled ?? false,
    webPushEndpoint: initialChannelConfig?.webPushEndpoint || "",
  });

  const handleScan = async () => {
    setScanning(true);
    try {
      const res = await runAnomalyScanNow();
      if (res?.success) {
        toast.success(
          res.newlyDetected > 0
            ? `Found ${res.newlyDetected} new spending anomalies`
            : "Ledger scan complete — no new anomalies"
        );
        router.refresh();
      } else {
        toast.error(res?.error || "Scan failed");
      }
    } finally {
      setScanning(false);
    }
  };

  const handleStatusChange = async (id, status) => {
    setUpdatingId(id);
    try {
      const res = await updateAnomalyStatus({ id, status });
      if (res?.success) {
        toast.success(status === "RESOLVED" ? "Marked resolved" : "Dismissed");
        router.refresh();
      } else {
        toast.error(res?.error || "Update failed");
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveChannels = async () => {
    setSavingChannels(true);
    try {
      const res = await updateAlertChannels(channels);
      if (res?.success) {
        toast.success("Alert channels updated");
        setShowChannels(false);
        router.refresh();
      } else {
        toast.error(res?.error || "Failed to save channels");
      }
    } finally {
      setSavingChannels(false);
    }
  };

  return (
    <Card className="fintech-card">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3">
        <div>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Spending Anomalies &amp; Alert Channels
          </CardTitle>
          <CardDescription className="text-xs">
            Automatic detection for price hikes, duplicate debits, and hidden
            bank fees across email, Telegram, WhatsApp, and push.
          </CardDescription>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs gap-1.5"
            onClick={() => setShowChannels((v) => !v)}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Channels
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8 text-xs gap-1.5"
            onClick={handleScan}
            disabled={scanning}
          >
            {scanning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ScanSearch className="h-3.5 w-3.5" />
            )}
            {scanning ? "Scanning..." : "Scan ledger"}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {showChannels && (
          <div className="rounded-xl border bg-muted/25 p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Bell className="h-4 w-4 text-indigo-600" />
                Notification Channels
              </div>
              <Button
                type="button"
                size="sm"
                className="h-7 text-xs"
                onClick={handleSaveChannels}
                disabled={savingChannels}
              >
                {savingChannels ? "Saving..." : "Save channels"}
              </Button>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="flex items-center justify-between rounded-lg border bg-card px-3 py-2.5">
                <div className="text-xs">
                  <div className="font-medium">Email Alerts</div>
                  <div className="text-muted-foreground">
                    Instant alerts to your account email
                  </div>
                </div>
                <Switch
                  checked={channels.emailEnabled}
                  onCheckedChange={(v) =>
                    setChannels((c) => ({ ...c, emailEnabled: v }))
                  }
                />
              </div>

              <div className="rounded-lg border bg-card px-3 py-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium">Telegram Bot</span>
                  <Switch
                    checked={channels.telegramEnabled}
                    onCheckedChange={(v) =>
                      setChannels((c) => ({ ...c, telegramEnabled: v }))
                    }
                  />
                </div>
                {channels.telegramEnabled && (
                  <Input
                    value={channels.telegramChatId}
                    onChange={(e) =>
                      setChannels((c) => ({
                        ...c,
                        telegramChatId: e.target.value,
                      }))
                    }
                    placeholder="Telegram Chat ID"
                    className="h-8 text-xs font-mono"
                  />
                )}
              </div>

              <div className="rounded-lg border bg-card px-3 py-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium">WhatsApp Alerts</span>
                  <Switch
                    checked={channels.whatsappEnabled}
                    onCheckedChange={(v) =>
                      setChannels((c) => ({ ...c, whatsappEnabled: v }))
                    }
                  />
                </div>
                {channels.whatsappEnabled && (
                  <Input
                    value={channels.whatsappPhone}
                    onChange={(e) =>
                      setChannels((c) => ({
                        ...c,
                        whatsappPhone: e.target.value,
                      }))
                    }
                    placeholder="+919876543210"
                    className="h-8 text-xs font-mono"
                  />
                )}
              </div>

              <div className="rounded-lg border bg-card px-3 py-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium">Browser Push (PWA)</span>
                  <Switch
                    checked={channels.webPushEnabled}
                    onCheckedChange={(v) =>
                      setChannels((c) => ({ ...c, webPushEnabled: v }))
                    }
                  />
                </div>
                {channels.webPushEnabled && (
                  <Input
                    value={channels.webPushEndpoint}
                    onChange={(e) =>
                      setChannels((c) => ({
                        ...c,
                        webPushEndpoint: e.target.value,
                      }))
                    }
                    placeholder="https://fcm.googleapis.com/..."
                    className="h-8 text-xs font-mono"
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {initialAnomalies.length === 0 ? (
          <div className="rounded-lg border border-dashed py-6 px-4 text-center text-xs text-muted-foreground">
            No open anomalies detected. Click <strong>Scan ledger</strong> to
            check for subscription hikes, duplicate debits, or stealth bank fees.
          </div>
        ) : (
          <div className="divide-y rounded-xl border bg-card">
            {initialAnomalies.map((item) => (
              <div
                key={item.id}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge
                      variant="outline"
                      className={
                        item.severity === "HIGH"
                          ? "border-rose-500/30 bg-rose-500/10 text-rose-600 text-[10px]"
                          : "border-amber-500/30 bg-amber-500/10 text-amber-600 text-[10px]"
                      }
                    >
                      {item.type.replace("_", " ")}
                    </Badge>
                    <span className="text-sm font-medium truncate">
                      {item.title}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">{item.summary}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-mono tabular-nums font-semibold text-rose-600 dark:text-rose-400 mr-1">
                    {formatCurrency(item.amountImpact, currency)}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-emerald-600"
                    disabled={updatingId === item.id}
                    onClick={() => handleStatusChange(item.id, "RESOLVED")}
                    title="Mark resolved"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground"
                    disabled={updatingId === item.id}
                    onClick={() => handleStatusChange(item.id, "DISMISSED")}
                    title="Dismiss"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
