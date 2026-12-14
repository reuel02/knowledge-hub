import { z } from "zod";
import { isValidISODate } from "@/utils/dates";
import { isValidMonthKey } from "./dates";

export const isoDateSchema = z
  .string()
  .refine(isValidISODate, "Invalid calendar date (expected YYYY-MM-DD).");

export const monthKeySchema = z
  .string()
  .refine(isValidMonthKey, "Invalid month key (expected YYYY-MM).");

export const positiveCentsSchema = z
  .number()
  .int("Amount must be an integer number of cents.")
  .positive("Amount must be greater than zero.")
  .max(100_000_000_000, "Amount exceeds maximum allowed limit.");

export const accountInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Account name is required.")
      .max(100, "Account name cannot exceed 100 characters."),
    accountType: z.enum([
      "bank",
      "cash",
      "meal_voucher",
      "food_voucher",
      "mobility",
      "benefit_other",
      "other",
    ]),
    fundType: z.enum(["free", "restricted"]),
    initialBalanceCents: z
      .number()
      .int("Initial balance must be integer cents.")
      .min(-100_000_000_000)
      .max(100_000_000_000)
      .nullable()
      .optional(),
    initialBalanceDate: isoDateSchema.nullable().optional(),
    isActive: z.boolean().default(true),
    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const hasBalance = data.initialBalanceCents !== null && data.initialBalanceCents !== undefined;
    const hasDate = Boolean(data.initialBalanceDate);
    if (hasBalance !== hasDate) {
      ctx.addIssue({
        code: "custom",
        path: ["initialBalanceDate"],
        message:
          "Initial balance amount and reference date must both be provided together.",
      });
    }
  });

export const transferInputSchema = z
  .object({
    fromAccountId: z.string().uuid("Invalid source account."),
    toAccountId: z.string().uuid("Invalid destination account."),
    amountCents: positiveCentsSchema,
    transferDate: isoDateSchema,
    description: z
      .string()
      .trim()
      .min(1, "Transfer description is required.")
      .max(200),
    notes: z.string().trim().max(1000).nullable().optional(),
    idempotencyKey: z.string().trim().min(1).max(120).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.fromAccountId === data.toAccountId) {
      ctx.addIssue({
        code: "custom",
        path: ["toAccountId"],
        message: "Source and destination accounts must be different.",
      });
    }
  });

export const categoryInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Category name is required.")
      .max(80, "Category name cannot exceed 80 characters."),
    nature: z.enum(["income", "expense"]),
    icon: z.string().trim().max(40).nullable().optional(),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9A-Fa-f]{6}$/, "Invalid hex color.")
      .nullable()
      .optional(),
    defaultBudgetGroup: z.string().trim().max(80).nullable().optional(),
    isArchived: z.boolean().default(false),
    sortOrder: z.number().int().min(0).max(9999).default(0),
  })
  .superRefine((data, ctx) => {
    if (data.nature === "income" && data.defaultBudgetGroup) {
      ctx.addIssue({
        code: "custom",
        path: ["defaultBudgetGroup"],
        message: "Income categories cannot belong to an expense budget group.",
      });
    }
  });

export const categoryUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  icon: z.string().trim().max(40).nullable().optional(),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Invalid hex color.")
    .nullable()
    .optional(),
  defaultBudgetGroup: z.string().trim().max(80).nullable().optional(),
  isArchived: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

export const transactionInputSchema = z
  .object({
    kind: z.enum(["standard", "refund", "card_charge"]).default("standard"),
    nature: z.enum(["income", "expense"]),
    description: z
      .string()
      .trim()
      .min(1, "Description is required.")
      .max(200),
    amountCents: positiveCentsSchema,
    categoryId: z.string().uuid("Invalid category."),
    accountId: z.string().uuid("Invalid account."),
    competenceMonth: monthKeySchema.optional(),
    transactionDate: isoDateSchema,
    dueDate: isoDateSchema.nullable().optional(),
    settlementDate: isoDateSchema.nullable().optional(),
    status: z.enum(["pending", "settled"]).default("pending"),
    paymentMethod: z.enum([
      "pix",
      "debit",
      "cash",
      "benefit",
      "bank_transfer",
      "boleto",
      "other",
    ]),
    relatedTransactionId: z.string().uuid().nullable().optional(),
    relatedPurchaseId: z.string().uuid().nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    idempotencyKey: z.string().trim().min(1).max(120).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === "settled" && !data.settlementDate) {
      ctx.addIssue({
        code: "custom",
        path: ["settlementDate"],
        message: "Settlement date is required when entry is marked settled.",
      });
    }
  });

export const transactionUpdateSchema = z.object({
  description: z.string().trim().min(1).max(200).optional(),
  amountCents: positiveCentsSchema.optional(),
  categoryId: z.string().uuid().optional(),
  accountId: z.string().uuid().optional(),
  competenceMonth: monthKeySchema.optional(),
  transactionDate: isoDateSchema.optional(),
  dueDate: isoDateSchema.nullable().optional(),
  settlementDate: isoDateSchema.nullable().optional(),
  paymentMethod: z
    .enum([
      "pix",
      "debit",
      "cash",
      "benefit",
      "bank_transfer",
      "boleto",
      "other",
    ])
    .optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const settleTransactionSchema = z.object({
  amountCents: positiveCentsSchema.optional(),
  settlementDate: isoDateSchema,
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const cancelTransactionSchema = z.object({
  reason: z.string().trim().max(500).nullable().optional(),
  createRefund: z.boolean().default(false),
  refundDate: isoDateSchema.optional(),
  refundCategoryId: z.string().uuid().optional(),
});

const recurringRuleBaseSchema = z.object({
  nature: z.enum(["income", "expense"]),
  description: z.string().trim().min(1).max(200),
  categoryId: z.string().uuid(),
  accountId: z.string().uuid(),
  amountCents: positiveCentsSchema,
  paymentMethod: z.enum([
    "pix",
    "debit",
    "cash",
    "benefit",
    "bank_transfer",
    "boleto",
    "other",
  ]),
  frequency: z.enum(["one_off", "weekly", "monthly", "yearly"]).default("monthly"),
  dayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
  startDate: isoDateSchema,
  endDate: isoDateSchema.nullable().optional(),
  isActive: z.boolean().default(true),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const recurringRuleInputSchema = recurringRuleBaseSchema.superRefine(
  (data, ctx) => {
    if (data.endDate && data.endDate < data.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "End date must be on or after start date.",
      });
    }
  },
);

export const recurringRuleUpdateSchema = recurringRuleBaseSchema
  .partial()
  .extend({
    scope: z.enum(["future_unsettled", "new_only"]).default("future_unsettled"),
    effectiveMonth: monthKeySchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate && data.endDate < data.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "End date must be on or after start date.",
      });
    }
  });

export const creditCardInputSchema = z.object({
  name: z.string().trim().min(1).max(100),
  closingDay: z.number().int().min(1).max(31),
  dueDay: z.number().int().min(1).max(31),
  paymentAccountId: z.string().uuid(),
  creditLimitCents: z.number().int().min(0).max(100_000_000_000).nullable().optional(),
  isActive: z.boolean().default(true),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const cardPurchaseInputSchema = z
  .object({
    cardId: z.string().uuid(),
    categoryId: z.string().uuid(),
    description: z.string().trim().min(1).max(200),
    totalAmountCents: positiveCentsSchema,
    purchaseDate: isoDateSchema,
    installmentCount: z.number().int().min(1).max(120),
    firstBillingMonth: monthKeySchema,
    notes: z.string().trim().max(1000).nullable().optional(),
    idempotencyKey: z.string().trim().min(1).max(120).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.totalAmountCents < data.installmentCount) {
      ctx.addIssue({
        code: "custom",
        path: ["totalAmountCents"],
        message: "Total amount must be at least R$ 0,01 per installment.",
      });
    }
  });

export const installmentUpdateSchema = z.object({
  amountCents: positiveCentsSchema.optional(),
  billingMonth: monthKeySchema.optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const invoicePaymentSchema = z
  .object({
    accountId: z.string().uuid(),
    amountCents: positiveCentsSchema,
    paymentDate: isoDateSchema,
    allocationMode: z.enum(["full", "fifo", "explicit"]),
    explicitAllocations: z
      .array(
        z.object({
          installmentId: z.string().uuid(),
          amountCents: positiveCentsSchema,
        }),
      )
      .optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    idempotencyKey: z.string().trim().min(1).max(120).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.allocationMode === "explicit" &&
      (!data.explicitAllocations || data.explicitAllocations.length === 0)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["explicitAllocations"],
        message: "Explicit allocations are required in explicit mode.",
      });
    }
  });

export const budgetGroupInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(80),
  percentageBps: z.number().int().min(1).max(10_000),
  groupType: z.enum(["expense_limit", "allocation"]),
  categoryIds: z.array(z.string().uuid()).default([]),
});

export const saveBudgetSchema = z
  .object({
    monthKey: monthKeySchema,
    baseMode: z.enum([
      "planned_free_income",
      "received_free_income",
      "manual",
    ]),
    manualBaseCents: z.number().int().min(0).max(100_000_000_000).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    groups: z.array(budgetGroupInputSchema).max(20),
  })
  .superRefine((data, ctx) => {
    if (
      data.baseMode === "manual" &&
      (data.manualBaseCents === null || data.manualBaseCents === undefined)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["manualBaseCents"],
        message: "Manual base amount is required when using manual base mode.",
      });
    }

    const totalBps = data.groups.reduce((sum, g) => sum + g.percentageBps, 0);
    if (totalBps > 10_000) {
      ctx.addIssue({
        code: "custom",
        path: ["groups"],
        message: "Sum of budget percentages cannot exceed 100%.",
      });
    }

    const seenNames = new Set<string>();
    const seenCategories = new Set<string>();

    for (const g of data.groups) {
      const lower = g.name.toLowerCase();
      if (seenNames.has(lower)) {
        ctx.addIssue({
          code: "custom",
          path: ["groups"],
          message: `Duplicate budget slice name "${g.name}".`,
        });
      }
      seenNames.add(lower);

      if (g.groupType === "allocation" && g.categoryIds.length > 0) {
        ctx.addIssue({
          code: "custom",
          path: ["groups"],
          message: "Allocation/reserve slices cannot link expense categories.",
        });
      }

      for (const catId of g.categoryIds) {
        if (seenCategories.has(catId)) {
          ctx.addIssue({
            code: "custom",
            path: ["groups"],
            message:
              "An expense category can only belong to one budget slice per month.",
          });
        }
        seenCategories.add(catId);
      }
    }
  });

export const contributionInputSchema = z.object({
  accountId: z.string().uuid(),
  budgetGroupId: z.string().uuid().nullable().optional(),
  goalId: z.string().uuid().nullable().optional(),
  competenceMonth: monthKeySchema.optional(),
  contributionDate: isoDateSchema,
  direction: z.enum(["contribution", "withdrawal"]).default("contribution"),
  amountCents: positiveCentsSchema,
  description: z.string().trim().min(1).max(200),
  relatedContributionId: z.string().uuid().nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

export const financeGoalInputSchema = z.object({
  monthKey: monthKeySchema,
  title: z.string().trim().min(1).max(140),
  goalType: z.enum(["save_or_invest", "spending_limit"]),
  targetAmountCents: positiveCentsSchema,
  trackingMode: z.enum(["linked", "manual"]).default("linked"),
  categoryId: z.string().uuid().nullable().optional(),
  budgetGroupId: z.string().uuid().nullable().optional(),
  manualProgressCents: z.number().int().min(0).max(100_000_000_000).default(0),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const financeGoalUpdateSchema = financeGoalInputSchema.partial();
