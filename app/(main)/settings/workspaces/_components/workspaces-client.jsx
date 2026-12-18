"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  Building2,
  Loader2,
  Plus,
  Users,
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
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  assignAccountToWorkspace,
  createWorkspace,
  inviteWorkspaceMember,
  toggleTransactionBusinessTag,
} from "@/actions/workspaces";
import { formatCurrency } from "@/lib/format";

export function WorkspacesClient({ overview }) {
  const router = useRouter();
  const { currency = "INR", workspaces = [], accounts = [], recentTransactions = [], taxEstimate } =
    overview;

  const [wsName, setWsName] = useState("");
  const [wsType, setWsType] = useState("HOUSEHOLD");
  const [wsCap, setWsCap] = useState("60000");
  const [creating, setCreating] = useState(false);

  const [inviteWorkspaceId, setInviteWorkspaceId] = useState(
    workspaces.find((w) => w.type === "HOUSEHOLD")?.id || workspaces[0]?.id || ""
  );
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("EDITOR");
  const [inviting, setInviting] = useState(false);

  const [busyKey, setBusyKey] = useState("");

  const handleCreateWorkspace = async (e) => {
    e.preventDefault();
    if (!wsName.trim()) {
      toast.error("Enter a workspace name.");
      return;
    }

    setCreating(true);
    try {
      const res = await createWorkspace({
        name: wsName.trim(),
        type: wsType,
        sharedMonthlyCap: Number(wsCap || 0),
      });
      if (!res?.success) {
        toast.error(res?.error || "Could not create workspace.");
        return;
      }
      toast.success(`Created ${res.data.name} (${res.data.type}).`);
      setWsName("");
      router.refresh();
    } finally {
      setCreating(false);
    }
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!inviteWorkspaceId || !inviteEmail.trim()) {
      toast.error("Select a workspace and enter a member email.");
      return;
    }

    setInviting(true);
    try {
      const res = await inviteWorkspaceMember({
        workspaceId: inviteWorkspaceId,
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      if (!res?.success) {
        toast.error(res?.error || "Could not invite member.");
        return;
      }
      toast.success(`Added ${inviteEmail.trim()} to workspace.`);
      setInviteEmail("");
      router.refresh();
    } finally {
      setInviting(false);
    }
  };

  const handleToggleAccountBusiness = async (account) => {
    setBusyKey(`acc-${account.id}`);
    try {
      const res = await assignAccountToWorkspace({
        accountId: account.id,
        workspaceId: account.workspaceId || null,
        isBusiness: !account.isBusiness,
      });
      if (!res?.success) {
        toast.error(res?.error || "Update failed.");
        return;
      }
      toast.success(
        `${account.name} marked as ${!account.isBusiness ? "Business" : "Personal"}.`
      );
      router.refresh();
    } finally {
      setBusyKey("");
    }
  };

  const handleToggleTxnBusiness = async (txn) => {
    setBusyKey(`txn-${txn.id}`);
    try {
      const res = await toggleTransactionBusinessTag({
        transactionId: txn.id,
        isBusiness: !txn.isBusiness,
      });
      if (!res?.success) {
        toast.error(res?.error || "Update failed.");
        return;
      }
      toast.success(
        `Transaction marked ${!txn.isBusiness ? "Business (excluded from Personal CPI)" : "Personal"}.`
      );
      router.refresh();
    } finally {
      setBusyKey("");
    }
  };

  return (
    <div className="space-y-6">
      {/* Shared Workspaces List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {workspaces.map((ws) => {
          const cap = Number(ws.sharedMonthlyCap || 0);
          const spent = Number(ws.currentMonthSharedSpend || 0);
          const pct = cap > 0 ? Math.min(100, (spent / cap) * 100) : 0;

          return (
            <Card key={ws.id} className="border bg-card">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    {ws.name}
                  </CardTitle>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {ws.type}
                    </Badge>
                    <Badge variant="secondary" className="text-[10px] font-mono">
                      {ws.myRole}
                    </Badge>
                  </div>
                </div>
                <CardDescription className="text-xs">
                  {ws.members.length} member{ws.members.length === 1 ? "" : "s"}
                  {ws.members.map((m) => ` · ${m.name}`).join("")}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {cap > 0 ? (
                  <>
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className="text-muted-foreground">Shared MTD spend</span>
                      <span>
                        {formatCurrency(spent, currency)} /{" "}
                        {formatCurrency(cap, currency)}
                      </span>
                    </div>
                    <Progress value={pct} className="h-1.5" />
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Default {ws.type.toLowerCase()} workspace. Tag accounts below to
                    roll shared expenses here.
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Create Workspace & Invite Member */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border bg-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">
              Create household or business workspace
            </CardTitle>
            <CardDescription className="text-xs">
              Share rent, groceries, and utilities with a partner or flatmate.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateWorkspace} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  value={wsName}
                  onChange={(e) => setWsName(e.target.value)}
                  placeholder="e.g., Koramangala Flat"
                  className="h-9 text-xs"
                />
                <Select value={wsType} onValueChange={setWsType}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="HOUSEHOLD" className="text-xs">
                      Household (Shared Budget)
                    </SelectItem>
                    <SelectItem value="BUSINESS" className="text-xs">
                      Business / Creator Studio
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-3">
                <Input
                  type="number"
                  min="0"
                  value={wsCap}
                  onChange={(e) => setWsCap(e.target.value)}
                  placeholder="Shared monthly cap (₹)"
                  className="h-9 text-xs font-mono tabular-nums"
                />
                <Button type="submit" size="sm" disabled={creating} className="gap-1.5 shrink-0">
                  {creating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Create
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="border bg-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">
              Add workspace member (RBAC)
            </CardTitle>
            <CardDescription className="text-xs">
              Grant Editor or Viewer permissions to another registered CashWise user.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleInvite} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select value={inviteWorkspaceId} onValueChange={setInviteWorkspaceId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Workspace" />
                  </SelectTrigger>
                  <SelectContent>
                    {workspaces
                      .filter((w) => w.myRole === "OWNER")
                      .map((w) => (
                        <SelectItem key={w.id} value={w.id} className="text-xs">
                          {w.name} ({w.type})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>

                <Select value={inviteRole} onValueChange={setInviteRole}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EDITOR" className="text-xs">
                      EDITOR (can adjust shared cap &amp; tag accounts)
                    </SelectItem>
                    <SelectItem value="VIEWER" className="text-xs">
                      VIEWER (read-only)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-3">
                <Input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="partner@example.com"
                  className="h-9 text-xs"
                />
                <Button type="submit" size="sm" disabled={inviting} className="shrink-0">
                  {inviting ? "Adding..." : "Add member"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Freelancer / Creator Tax Reserve Card */}
      <Card className="border bg-card">
        <CardHeader className="pb-4 border-b bg-muted/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-indigo-500" />
                Freelancer &amp; Creator Tax Reserve
                <Badge variant="outline" className="text-[10px] font-mono">
                  Estimate only
                </Badge>
              </CardTitle>
              <CardDescription className="text-xs">
                {taxEstimate.disclaimer} Business-tagged transactions are
                automatically excluded from Personal CPI.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-5 space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Business receipts</p>
              <p className="text-lg font-semibold font-mono tabular-nums">
                {formatCurrency(taxEstimate.grossReceipts, currency)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Quarterly advance tax</p>
              <p className="text-lg font-semibold font-mono tabular-nums">
                {formatCurrency(taxEstimate.quarterlyAdvanceTax, currency)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">GST reserve (18%)</p>
              <p className="text-lg font-semibold font-mono tabular-nums">
                {formatCurrency(taxEstimate.gstReserve, currency)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Sec 194J TDS (10%)</p>
              <p className="text-lg font-semibold font-mono tabular-nums">
                {formatCurrency(taxEstimate.estimatedTds194J, currency)}
              </p>
            </div>
          </div>

          {/* Account & Recent Transaction Business Toggles */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t">
            <div className="space-y-2">
              <p className="text-xs font-medium text-foreground">
                Tag Accounts (Business vs. Personal)
              </p>
              <div className="space-y-2">
                {accounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="truncate font-medium">{acc.name}</span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={acc.isBusiness ? "default" : "outline"}
                      disabled={busyKey === `acc-${acc.id}`}
                      onClick={() => handleToggleAccountBusiness(acc)}
                      className="h-7 text-[11px]"
                    >
                      {acc.isBusiness ? "Business" : "Personal"}
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-foreground">
                Tag Recent Transactions (Excludes from Personal CPI)
              </p>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {recentTransactions.slice(0, 8).map((txn) => (
                  <div
                    key={txn.id}
                    className="rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {txn.merchantName || txn.description || txn.category}
                      </p>
                      <p className="font-mono tabular-nums text-[11px] text-muted-foreground">
                        {txn.type === "INCOME" ? "+" : "-"}
                        {formatCurrency(txn.amount, currency)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={txn.isBusiness ? "default" : "outline"}
                      disabled={busyKey === `txn-${txn.id}`}
                      onClick={() => handleToggleTxnBusiness(txn)}
                      className="h-7 text-[11px] shrink-0"
                    >
                      {txn.isBusiness ? "Business" : "Personal"}
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
