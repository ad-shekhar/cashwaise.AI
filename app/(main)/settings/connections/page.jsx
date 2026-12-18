import { getConsents } from "@/actions/aa-consent";
import { ConnectionsClient } from "./_components/connections-client";

export const metadata = {
  title: "Data Connections & Consents | CashWise",
};

export default async function ConnectionsPage() {
  const consents = await getConsents();

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
          Data connections &amp; consents
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage RBI Account Aggregator (AA) and brokerage consents. Revoke read
          access in one click at any time.
        </p>
      </div>

      <ConnectionsClient initialConsents={consents} />
    </div>
  );
}
