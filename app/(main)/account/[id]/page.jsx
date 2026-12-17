import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { getAccountWithTransactions } from "@/actions/account";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/format";
import { AccountChart } from "../_components/account-chart";
import { TransactionTable } from "../_components/transaction-table";

export default async function AccountPage({ params }) {
  const { id } = await params;
  const accountData = await getAccountWithTransactions(id);

  if (!accountData) {
    notFound();
  }

  const { transactions, ...account } = accountData;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b pb-5">
        <div className="space-y-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight capitalize">
              {account.name}
            </h1>
            <Badge variant="secondary">
              {account.type.charAt(0) + account.type.slice(1).toLowerCase()}
            </Badge>
            {account.isDefault && <Badge variant="outline">Default</Badge>}
          </div>
          {account.institution && (
            <p className="text-xs text-muted-foreground">
              Institution: {account.institution}
            </p>
          )}
        </div>

        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2">
          <div className="text-left sm:text-right">
            <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums">
              {formatCurrency(account.balance)}
            </div>
            <p className="text-xs text-muted-foreground font-mono">
              {account._count.transactions} total entries
            </p>
          </div>
          <Link href="/transaction/create">
            <Button size="sm" className="gap-1.5">
              <Plus className="h-4 w-4" />
              Add Entry
            </Button>
          </Link>
        </div>
      </div>

      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <AccountChart transactions={transactions} />
      </Suspense>

      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <TransactionTable transactions={transactions} />
      </Suspense>
    </div>
  );
}
