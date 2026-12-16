import { z } from "zod";

export const ACCOUNT_TYPES = [
  "CURRENT",
  "SAVINGS",
  "DEMAT",
  "INVESTMENT",
  "CREDIT",
];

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
    .refine((val) => Number.isFinite(val), "Please enter a valid balance"),
  isDefault: z.boolean().default(false),
});

export const transactionSchema = z
  .object({
    type: z.enum(["INCOME", "EXPENSE"]),
    amount: z
      .union([z.string(), z.number()])
      .transform((val) => Number(val))
      .refine(
        (val) => Number.isFinite(val) && val > 0,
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
    accountId: z.string().min(1, "Account is required"),
    category: z.string().min(1, "Category is required"),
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

export const budgetSchema = z
  .object({
    amount: z
      .union([z.string(), z.number()])
      .transform((val) => Number(val))
      .refine(
        (val) => Number.isFinite(val) && val > 0,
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
