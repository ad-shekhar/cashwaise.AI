import Link from "next/link";
import { ArrowLeft, FileSpreadsheet, PenBox } from "lucide-react";
import { getUserAccounts } from "@/actions/dashboard";
import { defaultCategories } from "@/data/categories";
import { getTransaction } from "@/actions/transaction";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AddTransactionForm } from "../_components/transaction-form";
import { StatementImporter } from "../_components/statement-importer";

export default async function AddTransactionPage({ searchParams }) {
  const resolvedSearchParams = await searchParams;
  const accounts = await getUserAccounts();
  const editId = resolvedSearchParams?.edit;

  let initialData = null;
  if (editId) {
    initialData = await getTransaction(editId);
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="space-y-2">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Dashboard
        </Link>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
          {editId ? "Edit Ledger Entry" : "Record & Import Transactions"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {editId
            ? "Update transaction details and recalculate account balances atomically."
            : "Snap a receipt, enter manually, or bulk-import Bank, Credit Card, and CAMS/KFintech CAS statements with duplicate protection."}
        </p>
      </div>

      {editId ? (
        <AddTransactionForm
          accounts={accounts}
          categories={defaultCategories}
          editMode
          initialData={initialData}
        />
      ) : (
        <Tabs defaultValue="single" className="w-full">
          <TabsList className="grid w-full grid-cols-2 sm:w-[460px]">
            <TabsTrigger value="single" className="gap-1.5">
              <PenBox className="h-4 w-4" />
              Single Entry &amp; Receipt
            </TabsTrigger>
            <TabsTrigger value="import" className="gap-1.5">
              <FileSpreadsheet className="h-4 w-4" />
              Statement &amp; CAS Import
            </TabsTrigger>
          </TabsList>

          <TabsContent value="single">
            <AddTransactionForm
              accounts={accounts}
              categories={defaultCategories}
            />
          </TabsContent>

          <TabsContent value="import">
            <StatementImporter
              accounts={accounts}
              categories={defaultCategories}
            />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
