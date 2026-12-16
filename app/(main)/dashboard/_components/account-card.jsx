"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  CreditCard,
  Landmark,
  LineChart,
  Trash2,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { updateDefaultAccount, deleteAccount } from "@/actions/account";
import { formatCurrency } from "@/lib/format";

const ACCOUNT_TYPE_META = {
  CURRENT: { label: "Current", icon: Landmark, badge: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20" },
  SAVINGS: { label: "Savings", icon: Wallet, badge: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" },
  DEMAT: { label: "Demat", icon: LineChart, badge: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20" },
  INVESTMENT: { label: "Investment", icon: Building2, badge: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20" },
  CREDIT: { label: "Credit", icon: CreditCard, badge: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20" },
};

export function AccountCard({ account, currency = "INR" }) {
  const { name, type, balance, id, isDefault, institution, _count } = account;
  const [updating, setUpdating] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const meta = ACCOUNT_TYPE_META[type] || ACCOUNT_TYPE_META.CURRENT;
  const Icon = meta.icon;

  const handleDefaultChange = async (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (isDefault) {
      toast.warning("At least one default operating account is required.");
      return;
    }

    setUpdating(true);
    try {
      const res = await updateDefaultAccount(id);
      if (res?.success) {
        toast.success(`${name} set as default account`);
      } else {
        toast.error(res?.error || "Failed to update default account");
      }
    } finally {
      setUpdating(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await deleteAccount(id);
      if (res?.success) {
        toast.success(`Removed account ${name}`);
        setConfirmDeleteOpen(false);
      } else {
        toast.error(res?.error || "Failed to delete account");
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Card className="fintech-card hover:border-blue-500/40 hover:shadow-md group relative overflow-hidden">
        <Link href={`/account/${id}`} className="block">
          <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-3">
            <div className="space-y-1.5 min-w-0 pr-2">
              <div className="flex items-center gap-2">
                <span className="h-7 w-7 rounded-md bg-muted flex items-center justify-center shrink-0">
                  <Icon className="h-3.5 w-3.5 text-foreground" />
                </span>
                <CardTitle className="text-sm font-semibold truncate">
                  {name}
                </CardTitle>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${meta.badge}`}>
                  {meta.label}
                </Badge>
                {institution && (
                  <span className="text-[11px] text-muted-foreground truncate">
                    {institution}
                  </span>
                )}
              </div>
            </div>

            <div
              className="flex items-center gap-1.5"
              onClick={(e) => e.preventDefault()}
            >
              <Switch
                checked={isDefault}
                onClick={handleDefaultChange}
                disabled={updating}
                title={isDefault ? "Default operating account" : "Set as default"}
              />
            </div>
          </CardHeader>

          <CardContent className="pb-3">
            <div className="text-2xl font-bold font-mono tabular-nums tracking-tight">
              {formatCurrency(balance, currency)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {_count?.transactions ?? 0} ledger entries
              {isDefault ? " • Default" : ""}
            </p>
          </CardContent>
        </Link>

        <CardFooter className="pt-2 pb-3 px-6 border-t bg-muted/20 flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-3">
            <span className="flex items-center text-emerald-600 dark:text-emerald-400 font-medium">
              <ArrowUpRight className="mr-0.5 h-3.5 w-3.5" />
              Inflow
            </span>
            <span className="flex items-center text-rose-600 dark:text-rose-400 font-medium">
              <ArrowDownRight className="mr-0.5 h-3.5 w-3.5" />
              Outflow
            </span>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-rose-600"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setConfirmDeleteOpen(true);
            }}
            title="Delete account"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </CardFooter>
      </Card>

      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Account &ldquo;{name}&rdquo;?</DialogTitle>
            <DialogDescription>
              This permanently removes the account and all{" "}
              {_count?.transactions ?? 0} associated transactions from your
              ledger. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmDeleteOpen(false)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? "Deleting..." : "Delete Account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
