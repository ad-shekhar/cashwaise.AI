import Link from "next/link";
import { ArrowLeft, Sparkles } from "lucide-react";
import { getFinancialIntelligence } from "@/actions/insights";
import { Badge } from "@/components/ui/badge";
import { InsightsWorkbench } from "./_components/insights-workbench";

export default async function InsightsPage() {
  const intel = await getFinancialIntelligence();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b pb-5">
        <div className="space-y-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight flex items-center gap-2.5">
              <Sparkles className="h-7 w-7 text-blue-600" />
              Inflation, Markets &amp; AI Buddy
            </h1>
            <Badge variant="secondary">Wealth Intelligence</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Personal CPI basket modeling, 10-year purchasing power simulation,
            real-yield market benchmarks, and live AI CFO counsel.
          </p>
        </div>
      </div>

      <InsightsWorkbench intel={intel} />
    </div>
  );
}
