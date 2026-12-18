"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  commitStatementImport,
  previewStatementImport,
} from "@/actions/ingestion";
import { formatCurrency } from "@/lib/format";

export function StatementImporter({ accounts = [], categories = [] }) {
  const router = useRouter();
  const fileRef = useRef(null);

  const defaultAccountId =
    accounts.find((a) => a.isDefault)?.id || accounts[0]?.id || "";

  const [accountId, setAccountId] = useState(defaultAccountId);
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [preview, setPreview] = useState(null);
  const [rows, setRows] = useState([]);
  const [selectedKeys, setSelectedKeys] = useState(new Set());

  const handleFileChange = async (file) => {
    if (!file) return;
    if (!accountId) {
      toast.error("Please create or select a target account first.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Statement file must be smaller than 5MB.");
      return;
    }

    setParsing(true);
    try {
      const formData = new FormData();
      formData.append("accountId", accountId);
      formData.append("file", file);

      const res = await previewStatementImport(formData);
      if (!res?.success || !res?.data) {
        toast.error(res?.error || "Could not parse statement file.");
        return;
      }

      setPreview(res.data);
      setRows(res.data.rows);
      const initialSelected = new Set(
        res.data.rows.filter((r) => !r.isDuplicate).map((r) => r.rowKey)
      );
      setSelectedKeys(initialSelected);

      toast.success(
        `Parsed ${res.data.summary.total} rows (${res.data.summary.newCount} new, ${res.data.summary.duplicateCount} duplicates)`
      );
    } catch (error) {
      toast.error(error?.message || "Statement parsing failed");
    } finally {
      setParsing(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const toggleRow = (rowKey) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(rowKey)) next.delete(rowKey);
      else next.add(rowKey);
      return next;
    });
  };

  const updateRowCategory = (rowKey, category) => {
    setRows((prev) =>
      prev.map((r) => (r.rowKey === rowKey ? { ...r, category } : r))
    );
  };

  const handleCommit = async () => {
    const selectedRows = rows.filter(
      (r) => selectedKeys.has(r.rowKey) && !r.isDuplicate
    );
    if (selectedRows.length === 0) {
      toast.error("Select at least one new row to import.");
      return;
    }

    setCommitting(true);
    try {
      const res = await commitStatementImport({
        accountId,
        rows: selectedRows.map((r) => ({
          type: r.type,
          amount: r.amount,
          date: r.date,
          description: r.description,
          merchantName: r.merchantName,
          category: r.category,
          source: r.source,
        })),
      });

      if (!res?.success) {
        toast.error(res?.error || "Failed to import transactions");
        return;
      }

      toast.success(
        `Imported ${res.insertedCount} transactions (${res.skippedDuplicates} duplicates skipped)`
      );
      if (res.budgetAlert?.triggered) {
        toast.warning(
          `Budget ${res.budgetAlert.level} alert sent (${res.budgetAlert.percentageUsed.toFixed(1)}% used)`
        );
      }
      router.push(`/account/${accountId}`);
    } catch (error) {
      toast.error(error?.message || "Import commit failed");
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="fintech-card">
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-blue-600" />
            Zero-Friction Statement &amp; CAS Importer
          </CardTitle>
          <CardDescription className="text-xs">
            Upload Bank CSV, Credit Card CSV/PDF, or CAMS/KFintech CAS
            statements. Rows are SHA-256 fingerprinted so duplicate imports are
            automatically blocked.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 items-end">
            <div className="space-y-2">
              <label className="text-sm font-medium">Target Account</label>
              <Select value={accountId} onValueChange={setAccountId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select account" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((acc) => (
                    <SelectItem key={acc.id} value={acc.id}>
                      {acc.name} ({formatCurrency(acc.balance)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                accept=".csv,.txt,.pdf,text/csv,application/pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileChange(file);
                }}
              />
              <Button
                type="button"
                variant="outline"
                className="w-full gap-2 border-dashed border-blue-500/40 bg-blue-500/5 hover:bg-blue-500/10"
                onClick={() => fileRef.current?.click()}
                disabled={parsing || accounts.length === 0}
              >
                {parsing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Parsing &amp; Fingerprinting...
                  </>
                ) : (
                  <>
                    <UploadCloud className="h-4 w-4 text-blue-600" />
                    Upload CSV, CAS, or PDF (max 5MB)
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {preview && (
        <Card className="fintech-card">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CardTitle className="text-base font-semibold">
                  Preview &amp; Confirm Import
                </CardTitle>
                <Badge variant="secondary" className="font-mono text-[10px]">
                  {preview.format}
                </Badge>
              </div>
              <CardDescription className="text-xs font-mono tabular-nums">
                {preview.summary.newCount} new •{" "}
                {preview.summary.duplicateCount} already in ledger • In:{" "}
                {formatCurrency(preview.summary.totalInflow)} • Out:{" "}
                {formatCurrency(preview.summary.totalOutflow)}
              </CardDescription>
            </div>

            <Button
              type="button"
              onClick={handleCommit}
              disabled={committing || selectedKeys.size === 0}
              className="gap-2"
            >
              {committing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Importing...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Commit {selectedKeys.size} New Entries
                </>
              )}
            </Button>
          </CardHeader>

          <CardContent>
            <div className="rounded-xl border overflow-x-auto max-h-[440px]">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead className="w-[44px]" />
                    <TableHead>Date</TableHead>
                    <TableHead>Merchant / Narration</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => {
                    const rowCategories = categories.filter(
                      (c) => c.type === row.type
                    );
                    return (
                      <TableRow
                        key={row.rowKey}
                        className={row.isDuplicate ? "opacity-55" : ""}
                      >
                        <TableCell>
                          <Checkbox
                            checked={selectedKeys.has(row.rowKey)}
                            disabled={row.isDuplicate}
                            onCheckedChange={() => toggleRow(row.rowKey)}
                          />
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-xs">
                          {format(new Date(row.date), "MMM dd, yyyy")}
                        </TableCell>
                        <TableCell className="max-w-[240px]">
                          <div className="font-medium text-sm truncate">
                            {row.merchantName || row.description}
                          </div>
                          {row.description && (
                            <div className="text-xs text-muted-foreground truncate">
                              {row.description}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Select
                            value={row.category}
                            disabled={row.isDuplicate}
                            onValueChange={(val) =>
                              updateRowCategory(row.rowKey, val)
                            }
                          >
                            <SelectTrigger className="h-8 w-[140px] text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {rowCategories.map((cat) => (
                                <SelectItem key={cat.id} value={cat.id}>
                                  {cat.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          {row.isDuplicate ? (
                            <Badge variant="outline" className="text-[10px]">
                              DUPLICATE
                            </Badge>
                          ) : (
                            <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/30 text-[10px]">
                              NEW
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell
                          className={`text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                            row.type === "EXPENSE"
                              ? "text-rose-600"
                              : "text-emerald-600"
                          }`}
                        >
                          {row.type === "EXPENSE" ? "-" : "+"}
                          {formatCurrency(row.amount)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
