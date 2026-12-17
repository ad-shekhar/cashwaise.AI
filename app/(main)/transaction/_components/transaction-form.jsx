"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarIcon, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { useRouter, useSearchParams } from "next/navigation";
import useFetch from "@/hooks/use-fetch";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { CreateAccountDrawer } from "@/components/create-account-drawer";
import { cn } from "@/lib/utils";
import { createTransaction, updateTransaction } from "@/actions/transaction";
import { transactionSchema } from "@/app/lib/schema";
import { formatCurrency } from "@/lib/format";
import { ReceiptScanner } from "./recipt-scanner";

export function AddTransactionForm({
  accounts = [],
  categories = [],
  editMode = false,
  initialData = null,
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit");

  const defaultAccountId =
    accounts.find((ac) => ac.isDefault)?.id || accounts[0]?.id || "";

  const {
    register,
    handleSubmit,
    formState: { errors },
    watch,
    setValue,
    reset,
  } = useForm({
    resolver: zodResolver(transactionSchema),
    defaultValues:
      editMode && initialData
        ? {
            type: initialData.type,
            amount: initialData.amount.toString(),
            description: initialData.description || "",
            merchantName: initialData.merchantName || "",
            accountId: initialData.accountId,
            category: initialData.category,
            date: new Date(initialData.date),
            isRecurring: initialData.isRecurring,
            recurringInterval: initialData.recurringInterval || undefined,
          }
        : {
            type: "EXPENSE",
            amount: "",
            description: "",
            merchantName: "",
            accountId: defaultAccountId,
            category: "",
            date: new Date(),
            isRecurring: false,
          },
  });

  const {
    loading: transactionLoading,
    fn: transactionFn,
    data: transactionResult,
  } = useFetch(editMode ? updateTransaction : createTransaction);

  const onSubmit = async (data) => {
    const payload = {
      ...data,
      amount: parseFloat(data.amount),
    };

    if (editMode) {
      await transactionFn(editId, payload);
    } else {
      await transactionFn(payload);
    }
  };

  const handleScanComplete = (scannedData) => {
    if (!scannedData) return;

    setValue("type", "EXPENSE", { shouldValidate: true });

    if (scannedData.amount) {
      setValue("amount", scannedData.amount.toString(), {
        shouldValidate: true,
      });
    }
    if (scannedData.date) {
      const parsedDate = new Date(scannedData.date);
      if (!Number.isNaN(parsedDate.getTime())) {
        setValue("date", parsedDate, { shouldValidate: true });
      }
    }
    if (scannedData.merchantName) {
      setValue("merchantName", scannedData.merchantName);
    }
    if (scannedData.description) {
      setValue("description", scannedData.description);
    }
    if (scannedData.category) {
      setValue("category", scannedData.category, { shouldValidate: true });
    }
  };

  useEffect(() => {
    if (transactionResult?.success && !transactionLoading) {
      toast.success(
        editMode
          ? "Transaction updated successfully"
          : "Transaction created successfully"
      );

      if (transactionResult.budgetAlert?.triggered) {
        toast.warning(
          `Budget ${transactionResult.budgetAlert.level} email dispatched via Resend (${transactionResult.budgetAlert.percentageUsed.toFixed(
            1
          )}% used)`
        );
      }

      reset();
      router.push(`/account/${transactionResult.data.accountId}`);
    }
  }, [transactionResult, transactionLoading, editMode, reset, router]);

  const type = watch("type");
  const accountId = watch("accountId");
  const category = watch("category");
  const recurringInterval = watch("recurringInterval");
  const isRecurring = watch("isRecurring");
  const date = watch("date");

  const filteredCategories = categories.filter((c) => c.type === type);

  return (
    <Card className="fintech-card">
      <CardContent className="p-6">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          {!editMode && <ReceiptScanner onScanComplete={handleScanComplete} />}

          {/* Type & Category */}
          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">Entry Type</label>
              <Select
                value={type}
                onValueChange={(value) => {
                  setValue("type", value, { shouldValidate: true });
                  setValue("category", "");
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EXPENSE">Expense (Outflow)</SelectItem>
                  <SelectItem value="INCOME">Income (Inflow)</SelectItem>
                </SelectContent>
              </Select>
              {errors.type && (
                <p className="text-xs text-rose-500">{errors.type.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Category</label>
              <Select
                value={category}
                onValueChange={(value) =>
                  setValue("category", value, { shouldValidate: true })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {filteredCategories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.category && (
                <p className="text-xs text-rose-500">
                  {errors.category.message}
                </p>
              )}
            </div>
          </div>

          {/* Amount & Account */}
          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">Amount</label>
              <Input
                type="number"
                step="0.01"
                placeholder="0.00"
                className="font-mono tabular-nums"
                {...register("amount")}
              />
              {errors.amount && (
                <p className="text-xs text-rose-500">{errors.amount.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Account</label>
              <Select
                value={accountId}
                onValueChange={(value) =>
                  setValue("accountId", value, { shouldValidate: true })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select account" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.name} ({formatCurrency(account.balance)})
                    </SelectItem>
                  ))}
                  <CreateAccountDrawer>
                    <Button
                      type="button"
                      variant="ghost"
                      className="w-full justify-start text-xs font-medium text-blue-600"
                    >
                      + Create New Account
                    </Button>
                  </CreateAccountDrawer>
                </SelectContent>
              </Select>
              {errors.accountId && (
                <p className="text-xs text-rose-500">
                  {errors.accountId.message}
                </p>
              )}
            </div>
          </div>

          {/* Date & Merchant */}
          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">Date</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className={cn(
                      "w-full pl-3 text-left font-normal",
                      !date && "text-muted-foreground"
                    )}
                  >
                    {date ? format(date, "PPP") : <span>Pick a date</span>}
                    <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={date}
                    onSelect={(d) => d && setValue("date", d)}
                    disabled={(d) =>
                      d > new Date() || d < new Date("1900-01-01")
                    }
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
              {errors.date && (
                <p className="text-xs text-rose-500">{errors.date.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">
                Merchant / Counterparty
              </label>
              <Input
                placeholder="e.g., Zepto, Zerodha, Amazon"
                {...register("merchantName")}
              />
            </div>
          </div>

          {/* Description */}
          <div className="space-y-2">
            <label className="text-sm font-medium">Description / Memo</label>
            <Input
              placeholder="Brief note about this transaction"
              {...register("description")}
            />
            {errors.description && (
              <p className="text-xs text-rose-500">
                {errors.description.message}
              </p>
            )}
          </div>

          {/* Recurring Toggle */}
          <div className="flex flex-row items-center justify-between rounded-xl border p-4 bg-muted/20">
            <div className="space-y-0.5">
              <label className="text-sm font-medium">
                Recurring Schedule
              </label>
              <p className="text-xs text-muted-foreground">
                Automatically post future entries via Inngest cron
              </p>
            </div>
            <Switch
              checked={isRecurring}
              onCheckedChange={(checked) =>
                setValue("isRecurring", checked, { shouldValidate: true })
              }
            />
          </div>

          {isRecurring && (
            <div className="space-y-2">
              <label className="text-sm font-medium">Recurring Interval</label>
              <Select
                value={recurringInterval || ""}
                onValueChange={(value) =>
                  setValue("recurringInterval", value, { shouldValidate: true })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select interval" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="DAILY">Daily</SelectItem>
                  <SelectItem value="WEEKLY">Weekly</SelectItem>
                  <SelectItem value="MONTHLY">Monthly</SelectItem>
                  <SelectItem value="YEARLY">Yearly</SelectItem>
                </SelectContent>
              </Select>
              {errors.recurringInterval && (
                <p className="text-xs text-rose-500">
                  {errors.recurringInterval.message}
                </p>
              )}
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => router.back()}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="flex-1"
              disabled={transactionLoading}
            >
              {transactionLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {editMode ? "Updating..." : "Posting..."}
                </>
              ) : editMode ? (
                "Update Transaction"
              ) : (
                "Post Transaction"
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
