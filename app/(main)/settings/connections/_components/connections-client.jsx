"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  CheckCircle2,
  Link2,
  Loader2,
  RefreshCw,
  ShieldOff,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createAaConsent,
  revokeAaConsent,
  syncAaConsent,
} from "@/actions/aa-consent";

const FI_SCOPES = [
  { id: "BANK", label: "Bank accounts" },
  { id: "MF", label: "Mutual funds (CAMS/KFin)" },
  { id: "DEMAT", label: "Demat holdings (CDSL/NSDL)" },
  { id: "NPS", label: "NPS corpus" },
];

const PROVIDERS = [
  { id: "MOCK_TSP", label: "Sandbox AA (Local Demo TSP)" },
  { id: "SETU", label: "Setu AA" },
  { id: "FINVU", label: "Finvu AA" },
  { id: "ANUMATI", label: "Perfios Anumati" },
  { id: "ONEMONEY", label: "OneMoney AA" },
];

export function ConnectionsClient({ initialConsents = [] }) {
  const router = useRouter();
  const [provider, setProvider] = useState("MOCK_TSP");
  const [selectedScopes, setSelectedScopes] = useState(["BANK", "MF", "DEMAT"]);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState("");

  const toggleScope = (scopeId) => {
    setSelectedScopes((prev) =>
      prev.includes(scopeId)
        ? prev.filter((s) => s !== scopeId)
        : [...prev, scopeId]
    );
  };

  const handleCreateConsent = async () => {
    if (selectedScopes.length === 0) {
      toast.error("Select at least one financial data scope.");
      return;
    }

    setCreating(true);
    try {
      const res = await createAaConsent({
        provider,
        fiTypes: selectedScopes,
        expiryDays: 180,
      });

      if (!res?.success) {
        toast.error(res?.error || "Could not create AA consent.");
        return;
      }

      const inserted = res.syncStats?.insertedCount ?? 0;
      toast.success(
        `Consent connected (${res.data.provider}). Synced ${inserted} new entries.`
      );
      router.refresh();
    } finally {
      setCreating(false);
    }
  };

  const handleSync = async (consentId) => {
    setBusyId(consentId);
    try {
      const res = await syncAaConsent({ consentId });
      if (!res?.success) {
        toast.error(res?.error || "Sync failed.");
        return;
      }
      toast.success(
        `Synced ${res.syncStats.insertedCount} new (${res.syncStats.skippedDuplicates} duplicates skipped).`
      );
      router.refresh();
    } finally {
      setBusyId("");
    }
  };

  const handleRevoke = async (consentId) => {
    setBusyId(consentId);
    try {
      const res = await revokeAaConsent({ consentId });
      if (!res?.success) {
        toast.error(res?.error || "Could not revoke consent.");
        return;
      }
      toast.success("Consent revoked. Data fetching stopped immediately.");
      router.refresh();
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="space-y-6">
      {/* Create Connection */}
      <Card className="border bg-card">
        <CardHeader className="pb-4">
          <CardTitle className="text-base font-semibold">
            Connect via Account Aggregator
          </CardTitle>
          <CardDescription className="text-xs">
            Read-only consent under RBI AA architecture. When live TSP keys are
            unset, Sandbox AA runs deterministically without touching production
            credentials.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-foreground">
                TSP / FIU Bridge
              </label>
              <Select value={provider} onValueChange={setProvider}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROVIDERS.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="text-xs">
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-foreground">
                Allowed scopes
              </span>
              <div className="flex flex-wrap gap-2">
                {FI_SCOPES.map((s) => {
                  const active = selectedScopes.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleScope(s.id)}
                      className={`px-2.5 py-1.5 rounded-md border text-xs transition-colors ${
                        active
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <Button
            type="button"
            disabled={creating}
            onClick={handleCreateConsent}
            className="gap-2"
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Link2 className="h-4 w-4" />
            )}
            {creating ? "Approving consent..." : "Create & sync consent"}
          </Button>
        </CardContent>
      </Card>

      {/* Active & Past Consents */}
      <Card className="border bg-card">
        <CardHeader className="pb-4">
          <CardTitle className="text-base font-semibold">
            Consent ledger ({initialConsents.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Exact data scopes, sync timestamps, and one-click revocation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {initialConsents.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              No Account Aggregator consents connected yet.
            </p>
          ) : (
            <div className="space-y-3">
              {initialConsents.map((consent) => {
                const isActive = consent.status === "ACTIVE";
                const scopes = Array.isArray(consent.scope?.fiTypes)
                  ? consent.scope.fiTypes
                  : [];
                const isBusy = busyId === consent.id;

                return (
                  <div
                    key={consent.id}
                    className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-foreground">
                          {consent.provider}
                        </span>
                        <Badge
                          variant={isActive ? "default" : "outline"}
                          className="text-[11px] font-mono"
                        >
                          {consent.status}
                        </Badge>
                        <span className="text-xs font-mono text-muted-foreground">
                          {consent.consentHandle}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {scopes.map((fi) => (
                          <Badge
                            key={fi}
                            variant="outline"
                            className="text-[10px] font-mono"
                          >
                            {fi}
                          </Badge>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground font-mono tabular-nums">
                        <span>
                          Expires:{" "}
                          {format(new Date(consent.expiresAt), "dd MMM yyyy")}
                        </span>
                        <span>
                          Last sync:{" "}
                          {consent.lastSyncedAt
                            ? format(
                                new Date(consent.lastSyncedAt),
                                "dd MMM yyyy, HH:mm"
                              )
                            : "Never"}
                        </span>
                        {consent.revokedAt && (
                          <span className="text-rose-500">
                            Revoked:{" "}
                            {format(new Date(consent.revokedAt), "dd MMM yyyy")}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isActive ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => handleSync(consent.id)}
                            className="gap-1.5"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3.5 w-3.5" />
                            )}
                            Sync now
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => handleRevoke(consent.id)}
                            className="gap-1.5 text-rose-600 hover:text-rose-700"
                          >
                            <ShieldOff className="h-3.5 w-3.5" />
                            Revoke access
                          </Button>
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Inactive
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
