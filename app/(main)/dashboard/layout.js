import Link from "next/link";
import { Suspense } from "react";
import { Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import DashboardPage from "./page";

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-44 rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-7">
        <Skeleton className="h-80 rounded-xl lg:col-span-4" />
        <Skeleton className="h-80 rounded-xl lg:col-span-3" />
      </div>
    </div>
  );
}

export default function Layout() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-5">
        <div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
            Wealth Command Center
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Real-time cashflow, red-zone budget guardrails, and personal
            inflation telemetry
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Link href="/insights">
            <Button variant="outline" size="sm" className="gap-1.5">
              <Sparkles className="h-4 w-4 text-blue-600" />
              AI &amp; Inflation Lab
            </Button>
          </Link>
          <Link href="/transaction/create">
            <Button size="sm" className="gap-1.5">
              <Plus className="h-4 w-4" />
              New Transaction
            </Button>
          </Link>
        </div>
      </div>

      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardPage />
      </Suspense>
    </div>
  );
}
