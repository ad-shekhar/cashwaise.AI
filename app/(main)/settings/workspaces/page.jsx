import { getWorkspacesAndTaxOverview } from "@/actions/workspaces";
import { WorkspacesClient } from "./_components/workspaces-client";

export const metadata = {
  title: "Workspaces & Freelancer Tax Mode | CashWise",
};

export default async function WorkspacesPage() {
  const overview = await getWorkspacesAndTaxOverview();

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
          Workspaces &amp; freelancer mode
        </h1>
        <p className="text-sm text-muted-foreground">
          Switch between Personal and shared Household budgets, or isolate
          business cashflow from your personal inflation basket.
        </p>
      </div>

      <WorkspacesClient overview={overview} />
    </div>
  );
}
