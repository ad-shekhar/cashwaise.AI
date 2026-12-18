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
