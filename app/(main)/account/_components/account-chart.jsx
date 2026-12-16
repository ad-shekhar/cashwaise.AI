"use client";

import { useState, useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { format, subDays, startOfDay, endOfDay } from "date-fns";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format";

const DATE_RANGES = {
  "7D": { label: "Last 7 Days", days: 7 },
  "1M": { label: "Last 30 Days", days: 30 },
  "3M": { label: "Last 90 Days", days: 90 },
  "6M": { label: "Last 6 Months", days: 180 },
  ALL: { label: "All Time", days: null },
};

export function AccountChart({ transactions = [], currency = "INR" }) {
  const [dateRange, setDateRange] = useState("1M");
  const [chartMode, setChartMode] = useState("bar");

  const filteredData = useMemo(() => {
    const range = DATE_RANGES[dateRange];
    const now = new Date();
    const startDate = range.days
      ? startOfDay(subDays(now, range.days))
      : startOfDay(new Date(0));

    const filtered = transactions.filter(
      (t) => new Date(t.date) >= startDate && new Date(t.date) <= endOfDay(now)
    );

    const grouped = filtered.reduce((acc, transaction) => {
      const txnDate = new Date(transaction.date);
      const sortKey = format(txnDate, "yyyy-MM-dd");
      const label = format(txnDate, "MMM dd");

      if (!acc[sortKey]) {
        acc[sortKey] = {
          sortKey,
          date: label,
          income: 0,
          expense: 0,
        };
      }
      if (transaction.type === "INCOME") {
        acc[sortKey].income += Number(transaction.amount || 0);
      } else {
        acc[sortKey].expense += Number(transaction.amount || 0);
      }
      return acc;
    }, {});

    // Sort chronologically using ISO yyyy-MM-dd key so year boundaries stay accurate
    return Object.values(grouped).sort((a, b) =>
      a.sortKey.localeCompare(b.sortKey)
    );
  }, [transactions, dateRange]);

  const totals = useMemo(() => {
    return filteredData.reduce(
      (acc, day) => ({
        income: acc.income + day.income,
        expense: acc.expense + day.expense,
      }),
      { income: 0, expense: 0 }
    );
  }, [filteredData]);

  const net = totals.income - totals.expense;

  return (
    <Card className="fintech-card">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5">
        <div>
          <CardTitle className="text-base font-semibold">
            Ledger Cashflow Overview
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-0.5">
            Chronological inflows vs. outflows across selected window
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border p-0.5 bg-muted/40">
            <Button
              type="button"
              variant={chartMode === "bar" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 px-2.5 text-xs"
              onClick={() => setChartMode("bar")}
            >
              Bars
            </Button>
            <Button
              type="button"
              variant={chartMode === "area" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 px-2.5 text-xs"
              onClick={() => setChartMode("area")}
            >
              Area
            </Button>
          </div>

          <Select value={dateRange} onValueChange={setDateRange}>
            <SelectTrigger className="w-[150px] h-8 text-xs">
              <SelectValue placeholder="Select range" />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(DATE_RANGES).map(([key, { label }]) => (
                <SelectItem key={key} value={key}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>

      <CardContent>
        <div className="grid grid-cols-3 gap-4 mb-6 rounded-xl border bg-muted/20 p-4 text-center">
          <div>
            <p className="text-xs text-muted-foreground">Period Inflow</p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatCurrency(totals.income, currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Period Outflow</p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
              {formatCurrency(totals.expense, currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Net Delta</p>
            <p
              className={`text-base sm:text-lg font-bold font-mono tabular-nums ${
                net >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {net >= 0 ? "+" : ""}
              {formatCurrency(net, currency)}
            </p>
          </div>
        </div>

        {filteredData.length === 0 ? (
          <div className="h-[280px] flex items-center justify-center text-sm text-muted-foreground">
            No transactions within this date window
          </div>
        ) : (
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === "bar" ? (
                <BarChart
                  data={filteredData}
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="hsl(var(--border))"
                  />
                  <XAxis
                    dataKey="date"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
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
                    formatter={(value) => [
                      formatCurrency(value, currency),
                      undefined,
                    ]}
                    contentStyle={{
                      backgroundColor: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "var(--radius)",
                      fontSize: "12px",
                    }}
                  />
                  <Legend />
                  <Bar
                    dataKey="income"
                    name="Inflow"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="expense"
                    name="Outflow"
                    fill="#f43f5e"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              ) : (
                <AreaChart
                  data={filteredData}
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="accInc" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="accExp" x1="0" y1="0" x2="0" y2="1">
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
                    dataKey="date"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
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
                    formatter={(value) => [
                      formatCurrency(value, currency),
                      undefined,
                    ]}
                    contentStyle={{
                      backgroundColor: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "var(--radius)",
                      fontSize: "12px",
                    }}
                  />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="income"
                    name="Inflow"
                    stroke="#10b981"
                    strokeWidth={2}
                    fill="url(#accInc)"
                  />
                  <Area
                    type="monotone"
                    dataKey="expense"
                    name="Outflow"
                    stroke="#f43f5e"
                    strokeWidth={2}
                    fill="url(#accExp)"
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
