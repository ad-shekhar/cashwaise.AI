import { getPrivacyAndBillingState } from "@/actions/privacy";
import { PrivacyClient } from "./_components/privacy-client";

export const metadata = {
  title: "Privacy, Export & UPI Autopay Billing | CashWise",
};

export default async function PrivacySettingsPage() {
  const state = await getPrivacyAndBillingState();

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
          Privacy, billing &amp; data control
        </h1>
        <p className="text-sm text-muted-foreground">
          Zero ads, zero loan spam, full data portability, and atomic permanent
          deletion.
        </p>
      </div>

      <PrivacyClient initialState={state} />
    </div>
  );
}
