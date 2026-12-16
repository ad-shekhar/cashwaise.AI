import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getUserAccounts } from "@/actions/dashboard";
import { defaultCategories } from "@/data/categories";
import { getTransaction } from "@/actions/transaction";
import { AddTransactionForm } from "../_components/transaction-form";

export default async function AddTransactionPage({ searchParams }) {
  const resolvedSearchParams = await searchParams;
  const accounts = await getUserAccounts();
  const editId = resolvedSearchParams?.edit;

  let initialData = null;
  if (editId) {
    initialData = await getTransaction(editId);
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="space-y-2">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Dashboard
        </Link>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
          {editId ? "Edit Ledger Entry" : "Record Transaction"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {editId
            ? "Update transaction details and recalculate account balances atomically."
            : "Snap a receipt with Gemini Vision OCR or enter a transaction manually."}
        </p>
      </div>

      <AddTransactionForm
        accounts={accounts}
        categories={defaultCategories}
        editMode={!!editId}
        initialData={initialData}
      />
    </div>
  );
}
