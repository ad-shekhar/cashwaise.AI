import { z } from "zod";

export const ACCOUNT_TYPES = [
  "CURRENT",
  "SAVINGS",
  "DEMAT",
  "INVESTMENT",
  "CREDIT",
];

const MAX_DECIMAL_AMOUNT = 999999999999.99;

export const uuidSchema = z.string().uuid("Invalid resource identifier");

export const bulkDeleteSchema = z
  .array(uuidSchema)
  .min(1, "Select at least one transaction")
  .max(200, "Cannot delete more than 200 transactions at once");

export const accountSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Account name is required")
    .max(80, "Account name must be under 80 characters"),
  type: z.enum(["CURRENT", "SAVINGS", "DEMAT", "INVESTMENT", "CREDIT"]),
  institution: z
    .string()
    .trim()
    .max(80, "Institution name must be under 80 characters")
    .optional()
    .or(z.literal("")),
  balance: z
    .union([z.string(), z.number()])
    .transform((val) => Number(val))
    .refine(
      (val) => Number.isFinite(val) && Math.abs(val) <= MAX_DECIMAL_AMOUNT,
      "Please enter a valid balance"
    ),
  isDefault: z.boolean().default(false),
});

export const transactionSchema = z
  .object({
    type: z.enum(["INCOME", "EXPENSE"]),
    amount: z
      .union([z.string(), z.number()])
      .transform((val) => Number(val))
      .refine(
        (val) =>
          Number.isFinite(val) && val > 0 && val <= MAX_DECIMAL_AMOUNT,
        "Amount must be greater than 0"
      ),
    description: z
      .string()
      .trim()
      .max(240, "Description must be under 240 characters")
      .optional()
      .or(z.literal("")),
    merchantName: z
      .string()
      .trim()
      .max(100, "Merchant name must be under 100 characters")
      .optional()
      .or(z.literal("")),
    date: z.coerce.date({ required_error: "Date is required" }),
    accountId: uuidSchema,
    category: z.string().trim().min(1, "Category is required").max(60),
    isRecurring: z.boolean().default(false),
    recurringInterval: z
      .enum(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"])
      .optional()
      .nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.isRecurring && !data.recurringInterval) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Recurring interval is required for recurring transactions",
        path: ["recurringInterval"],
      });
    }
  });

export const transactionQuerySchema = z
  .object({
    accountId: uuidSchema.optional(),
    type: z.enum(["INCOME", "EXPENSE"]).optional(),
    category: z.string().trim().min(1).max(60).optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    limit: z.coerce.number().int().min(1).max(500).optional(),
  })
  .strict();

export const budgetSchema = z
  .object({
    amount: z
      .union([z.string(), z.number()])
      .transform((val) => Number(val))
      .refine(
        (val) =>
          Number.isFinite(val) && val > 0 && val <= MAX_DECIMAL_AMOUNT,
        "Monthly budget cap must be greater than 0"
      ),
    warningThreshold: z.coerce.number().int().min(50).max(95).default(80),
    redZoneThreshold: z.coerce.number().int().min(70).max(99).default(90),
  })
  .superRefine((data, ctx) => {
    if (data.redZoneThreshold <= data.warningThreshold) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Red-zone threshold must be higher than warning threshold",
        path: ["redZoneThreshold"],
      });
    }
  });

export const assistantQuestionSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, "Please enter a question")
    .max(1000, "Question must be under 1000 characters"),
});

export const statementImportRowSchema = z.object({
  type: z.enum(["INCOME", "EXPENSE"]),
  amount: z
    .union([z.string(), z.number()])
    .transform((val) => Number(val))
    .refine(
      (val) => Number.isFinite(val) && val > 0 && val <= MAX_DECIMAL_AMOUNT,
      "Amount must be positive"
    ),
  date: z.coerce.date(),
  description: z.string().trim().max(240).optional().default(""),
  merchantName: z.string().trim().max(100).optional().default(""),
  category: z.string().trim().min(1).max(60),
  source: z
    .enum(["MANUAL", "OCR", "STATEMENT", "CAS", "EMAIL_WEBHOOK"])
    .optional()
    .default("STATEMENT"),
});

export const statementCommitSchema = z.object({
  accountId: uuidSchema,
  rows: z
    .array(statementImportRowSchema)
    .min(1, "Select at least one row to import")
    .max(500, "Maximum 500 transactions per import batch"),
});

export const inboundEmailPayloadSchema = z.object({
  from: z.string().trim().min(3).max(320),
  to: z.union([z.string().trim().min(3), z.array(z.string().trim().min(3))]),
  subject: z.string().trim().max(300).optional().default(""),
  text: z.string().max(50000).optional().default(""),
  html: z.string().max(100000).optional().default(""),
});

export const parsedAlertEmailSchema = z.object({
  isFinancialAlert: z.boolean(),
  type: z.enum(["INCOME", "EXPENSE"]).optional().default("EXPENSE"),
  amount: z.coerce.number().nonnegative().optional().default(0),
  date: z.string().optional(),
  merchantName: z.string().trim().max(100).optional().default(""),
  description: z.string().trim().max(240).optional().default(""),
  category: z.string().trim().max(60).optional().default("other-expense"),
  accountLast4: z.string().trim().max(12).optional().default(""),
});

export const alertChannelConfigSchema = z.object({
  emailEnabled: z.boolean().default(true),
  whatsappEnabled: z.boolean().default(false),
  whatsappPhone: z
    .string()
    .trim()
    .max(20)
    .optional()
    .or(z.literal("")),
  telegramEnabled: z.boolean().default(false),
  telegramChatId: z
    .string()
    .trim()
    .max(40)
    .optional()
    .or(z.literal("")),
  webPushEnabled: z.boolean().default(false),
  webPushEndpoint: z
    .string()
    .trim()
    .max(500)
    .optional()
    .or(z.literal("")),
});

export const anomalyStatusUpdateSchema = z.object({
  id: uuidSchema,
  status: z.enum(["OPEN", "DISMISSED", "RESOLVED"]),
});

export const publicAuditInputSchema = z.object({
  cashBalance: z.coerce
    .number()
    .min(0, "Savings balance cannot be negative")
    .max(MAX_DECIMAL_AMOUNT)
    .default(250000),
  useSample: z
    .union([z.boolean(), z.literal("true"), z.literal("false")])
    .optional()
    .transform((v) => v === true || v === "true"),
});

export const aaConsentCreateSchema = z.object({
  provider: z
    .enum(["MOCK_TSP", "SETU", "FINVU", "ANUMATI", "ONEMONEY"])
    .default("MOCK_TSP"),
  fiTypes: z
    .array(z.enum(["BANK", "MF", "DEMAT", "NPS"]))
    .min(1, "Select at least one data scope")
    .max(4)
    .default(["BANK", "MF", "DEMAT"]),
  expiryDays: z.coerce.number().int().min(30).max(365).default(180),
});

export const aaConsentIdSchema = z.object({
  consentId: uuidSchema,
});

export const aaWebhookPayloadSchema = z.object({
  consentHandle: z.string().trim().min(4).max(120),
  eventType: z.enum([
    "CONSENT_ACTIVE",
    "CONSENT_PAUSED",
    "CONSENT_REVOKED",
    "CONSENT_EXPIRED",
    "FI_DATA_READY",
  ]),
  provider: z.string().trim().max(40).optional(),
  timestamp: z.string().optional(),
});

export const workspaceCreateSchema = z.object({
  name: z.string().trim().min(2, "Workspace name is too short").max(60),
  type: z.enum(["PERSONAL", "HOUSEHOLD", "BUSINESS"]).default("HOUSEHOLD"),
  sharedMonthlyCap: z.coerce
    .number()
    .min(0)
    .max(MAX_DECIMAL_AMOUNT)
    .optional(),
});

export const workspaceMemberInviteSchema = z.object({
  workspaceId: uuidSchema,
  email: z.string().trim().email("Enter a valid email address"),
  role: z.enum(["EDITOR", "VIEWER"]).default("EDITOR"),
});

export const workspaceBudgetSchema = z.object({
  workspaceId: uuidSchema,
  sharedMonthlyCap: z.coerce
    .number()
    .min(0, "Shared cap cannot be negative")
    .max(MAX_DECIMAL_AMOUNT),
});

export const workspaceAccountAssignSchema = z.object({
  accountId: uuidSchema,
  workspaceId: uuidSchema.nullable().optional(),
  isBusiness: z.boolean(),
});

export const toggleBusinessTagSchema = z.object({
  transactionId: uuidSchema,
  isBusiness: z.boolean(),
});

export const billingWebhookPayloadSchema = z.object({
  eventId: z.string().trim().min(4).max(120),
  event: z.enum([
    "subscription.activated",
    "subscription.charged",
    "subscription.pending",
    "subscription.halted",
    "subscription.cancelled",
  ]),
  userId: uuidSchema.optional(),
  providerSubId: z.string().trim().min(4).max(120).optional(),
  plan: z.enum(["FREE", "PRO_CFO"]).optional().default("PRO_CFO"),
  currentPeriodEnd: z.string().optional(),
});

export const deleteAccountConfirmSchema = z.object({
  confirmationText: z
    .string()
    .trim()
    .refine(
      (val) => val === "DELETE MY ACCOUNT",
      'Type "DELETE MY ACCOUNT" exactly to confirm permanent deletion.'
    ),
});
