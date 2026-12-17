"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { format, subDays, startOfDay } from "date-fns";
import { ArrowDownRight, ArrowUpRight, PieChart as PieIcon, Activity } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { categoryColors } from "@/data/categories";
import { formatCurrency } from "@/lib/format";

const FALLBACK_COLORS = [
  "#2563eb",
  "#10b981",
  "#f43f5e",
  "#f59e0b",
  "#8b5cf6",
  "#06b6d4",
  "#ec4899",
];

export function DashboardOverview({
  accounts = [],
  transactions = [],
  currency = "INR",
}) {
  const [selectedAccountId, setSelectedAccountId] = useState("ALL");

  const filteredTransactions = useMemo(() => {
    if (selectedAccountId === "ALL") return transactions;
    return transactions.filter((t) => t.accountId === selectedAccountId);
  }, [transactions, selectedAccountId]);

  const recentTransactions = useMemo(() => {
    return [...filteredTransactions]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 6);
  }, [filteredTransactions]);

  // 30-day Cashflow Trend Series
  const cashflowSeries = useMemo(() => {
    const now = new Date();
    const days = 30;
    const map = {};

    for (let i = days; i >= 0; i--) {
      const d = startOfDay(subDays(now, i));
      const key = format(d, "yyyy-MM-dd");
      map[key] = {
        sortKey: key,
        label: format(d, "MMM dd"),
        income: 0,
        expense: 0,
      };
    }

    for (const txn of filteredTransactions) {
      const key = format(new Date(txn.date), "yyyy-MM-dd");
      if (map[key]) {
        if (txn.type === "INCOME") {
          map[key].income += Number(txn.amount || 0);
        } else {
          map[key].expense += Number(txn.amount || 0);
        }
      }
    }

    return Object.values(map);
  }, [filteredTransactions]);

  // Current Month Expense Allocation
  const { pieChartData, monthlyExpenseTotal } = useMemo(() => {
    const now = new Date();
    const currentMonthExpenses = filteredTransactions.filter((t) => {
      const d = new Date(t.date);
      return (
        t.type === "EXPENSE" &&
        d.getMonth() === now.getMonth() &&
        d.getFullYear() === now.getFullYear()
      );
    });

    const grouped = currentMonthExpenses.reduce((acc, t) => {
      acc[t.category] = (acc[t.category] || 0) + Number(t.amount || 0);
      return acc;
    }, {});

    const entries = Object.entries(grouped)
      .map(([name, value]) => ({
        name,
        value: Number(value.toFixed(2)),
        color: categoryColors[name],
      }))
      .sort((a, b) => b.value - a.value);

    const total = entries.reduce((sum, e) => sum + e.value, 0);
    return { pieChartData: entries, monthlyExpenseTotal: total };
  }, [filteredTransactions]);

  return (
    <div className="space-y-6">
      {/* Scope Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Cashflow &amp; Category Telemetry
          </h2>
          <p className="text-xs text-muted-foreground">
            30-day inflow/outflow velocity and current-month spend allocation
          </p>
        </div>

        <Select value={selectedAccountId} onValueChange={setSelectedAccountId}>
          <SelectTrigger className="w-full sm:w-[220px] bg-card">
            <SelectValue placeholder="Filter by account" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Accounts ({accounts.length})</SelectItem>
            {accounts.map((account) => (
              <SelectItem key={account.id} value={account.id}>
                {account.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-7">
        {/* 30-Day Cashflow Area Chart */}
        <Card className="fintech-card lg:col-span-4">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Activity className="h-4 w-4 text-blue-600" />
                30-Day Cashflow Velocity
              </CardTitle>
              <CardDescription className="text-xs">
                Daily inflows vs. outflows
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={cashflowSeries}
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="hsl(var(--border))"
                  />
                  <XAxis
                    dataKey="label"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                    stroke="hsl(var(--muted-foreground))"
                  />
                  <YAxis
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    width={62}
                    stroke="hsl(var(--muted-foreground))"
                    tickFormatter={(v) =>
                      v >= 1000 ? `${(v / 1000).toFixed(0)}k` : `${v}`
                    }
                  />
                  <Tooltip
                    formatter={(value, name) => [
                      formatCurrency(value, currency),
                      name === "income" ? "Inflow" : "Outflow",
                    ]}
                    contentStyle={{
                      backgroundColor: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "var(--radius)",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="income"
                    stroke="#10b981"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#incomeGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="expense"
                    stroke="#f43f5e"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#expenseGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Expense Allocation Donut */}
        <Card className="fintech-card lg:col-span-3">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <PieIcon className="h-4 w-4 text-indigo-600" />
              Monthly Spend Breakdown
            </CardTitle>
            <CardDescription className="text-xs font-mono tabular-nums">
              Total MTD: {formatCurrency(monthlyExpenseTotal, currency)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {pieChartData.length === 0 ? (
              <div className="h-[290px] flex items-center justify-center text-sm text-muted-foreground">
                No expenses recorded this month
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-2">
                <div className="h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieChartData}
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={82}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {pieChartData.map((entry, index) => (
                          <Cell
                            key={`cell-${entry.name}`}
                            fill={
                              entry.color ||
                              FALLBACK_COLORS[index % FALLBACK_COLORS.length]
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val) => formatCurrency(val, currency)}
                        contentStyle={{
                          backgroundColor: "hsl(var(--popover))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: "var(--radius)",
                          fontSize: "12px",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="space-y-2 max-h-[230px] overflow-y-auto pr-1">
                  {pieChartData.slice(0, 6).map((item, idx) => {
                    const pct =
                      monthlyExpenseTotal > 0
                        ? (item.value / monthlyExpenseTotal) * 100
                        : 0;
                    const color =
                      item.color ||
                      FALLBACK_COLORS[idx % FALLBACK_COLORS.length];
                    return (
                      <div
                        key={item.name}
                        className="flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: color }}
                          />
                          <span className="capitalize truncate font-medium">
                            {item.name}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-muted-foreground ml-2">
                          {pct.toFixed(0)}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Ledger Activity */}
      <Card className="fintech-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold">
            Recent Ledger Activity
          </CardTitle>
          <CardDescription className="text-xs">
            Latest posted credits and debits across selected scope
          </CardDescription>
        </CardHeader>
        <CardContent>
          {recentTransactions.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-8">
              No transactions found. Add an entry or load demo data above.
            </p>
          ) : (
            <div className="divide-y">
              {recentTransactions.map((transaction) => (
                <div
                  key={transaction.id}
                  className="py-3 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          categoryColors[transaction.category] || "#64748b",
                      }}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {transaction.description ||
                          transaction.merchantName ||
                          "Untitled Entry"}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{format(new Date(transaction.date), "PP")}</span>
                        <span>•</span>
                        <Badge
                          variant="secondary"
                          className="capitalize text-[10px] px-1.5 py-0"
                        >
                          {transaction.category}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  <div
                    className={cn(
                      "flex items-center font-mono tabular-nums text-sm font-semibold shrink-0",
                      transaction.type === "EXPENSE"
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {transaction.type === "EXPENSE" ? (
                      <ArrowDownRight className="mr-1 h-4 w-4" />
                    ) : (
                      <ArrowUpRight className="mr-1 h-4 w-4" />
                    )}
                    {transaction.type === "EXPENSE" ? "-" : "+"}
                    {formatCurrency(transaction.amount, currency)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
