import { PublicAuditClient } from "./_components/public-audit-client";

export const metadata = {
  title: "Free 10-Second Statement & Cash Drag Audit | CashWise",
  description:
    "Upload a bank or credit card statement (CSV or PDF) to measure your real personal inflation, idle cash loss, and hidden recurring subscriptions—in memory only, never stored.",
};

export default function PublicAuditPage() {
  return (
    <div className="min-h-screen bg-background pt-24 pb-16 px-4">
      <div className="container mx-auto max-w-5xl">
        <PublicAuditClient />
      </div>
    </div>
  );
}
