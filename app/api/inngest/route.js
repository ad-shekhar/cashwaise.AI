import { serve } from "inngest/next";
import { inngest } from "@/lib/inngest/client";
import {
  captureMonthlyCpiSnapshots,
  checkBudgetAlerts,
  detectAccountAnomalies,
  generateMonthlyReports,
  processRecurringTransaction,
  triggerRecurringTransactions,
} from "@/lib/inngest/function";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [
    processRecurringTransaction,
    triggerRecurringTransactions,
    generateMonthlyReports,
    checkBudgetAlerts,
    captureMonthlyCpiSnapshots,
    detectAccountAnomalies,
  ],
});
