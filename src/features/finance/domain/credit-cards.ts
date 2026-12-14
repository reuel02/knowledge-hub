import { getDaysInMonth, parseISODateParts } from "@/utils/dates";
import {
  addMonthsToMonthKey,
  formatMonthKey,
  formatMonthKeyShort,
  getClampedDateInMonth,
} from "./dates";
import { splitInstallmentsDeterministic } from "./money";
import type {
  FinanceCreditCardRow,
  FinanceInstallmentRow,
  FinanceInvoiceRow,
  InstallmentProjectionPoint,
  InstallmentView,
  InvoiceDerivedStatus,
  InvoicePaymentView,
  InvoiceSummary,
} from "./types";

/**
 * Explicit closing day convention:
 * A purchase made ON OR AFTER `closing_day` enters the NEXT statement cycle;
 * a purchase strictly BEFORE `closing_day` enters the CURRENT statement cycle.
 * Users can always override the suggested `firstBillingMonth` to match their issuer.
 */
export const CLOSING_DAY_CONVENTION = "next_statement" as const;

export function suggestFirstBillingMonth(
  purchaseDateISO: string,
  closingDay: number,
  dueDay: number,
): string {
  const { year, month, day } = parseISODateParts(purchaseDateISO);
  const purchaseMonth = formatMonthKey(year, month);
  const effectiveClosingDay = Math.min(closingDay, getDaysInMonth(year, month));

  const closingMonth =
    day >= effectiveClosingDay
      ? addMonthsToMonthKey(purchaseMonth, 1)
      : purchaseMonth;

  return dueDay > closingDay
    ? closingMonth
    : addMonthsToMonthKey(closingMonth, 1);
}

export function computeInvoiceDates(
  billingMonth: string,
  closingDay: number,
  dueDay: number,
): { closingDate: string; dueDate: string } {
  const dueDate = getClampedDateInMonth(billingMonth, dueDay);
  const closingMonth =
    dueDay > closingDay ? billingMonth : addMonthsToMonthKey(billingMonth, -1);
  const closingDate = getClampedDateInMonth(closingMonth, closingDay);
  return { closingDate, dueDate };
}

export interface PlannedInstallmentItem {
  installmentNumber: number;
  installmentTotal: number;
  amountCents: number;
  billingMonth: string;
  closingDate: string;
  dueDate: string;
}

export function buildInstallmentSchedule(input: {
  totalAmountCents: number;
  installmentCount: number;
  firstBillingMonth: string;
  closingDay: number;
  dueDay: number;
}): PlannedInstallmentItem[] {
  const amounts = splitInstallmentsDeterministic(
    input.totalAmountCents,
    input.installmentCount,
  );

  return amounts.map((amountCents, index) => {
    const billingMonth = addMonthsToMonthKey(input.firstBillingMonth, index);
    const { closingDate, dueDate } = computeInvoiceDates(
      billingMonth,
      input.closingDay,
      input.dueDay,
    );

    return {
      installmentNumber: index + 1,
      installmentTotal: input.installmentCount,
      amountCents,
      billingMonth,
      closingDate,
      dueDate,
    };
  });
}

export interface AllocationProposal {
  installmentId: string;
  amountCents: number;
}

/**
 * Deterministic FIFO allocation ordered by due_date ASC, installment_number ASC,
 * created_at ASC, id ASC. Partial payments never mark an installment settled until
 * paid_amount_cents === amount_cents.
 */
export function computeFifoAllocations(
  installments: ReadonlyArray<
    Pick<
      FinanceInstallmentRow,
      | "id"
      | "due_date"
      | "installment_number"
      | "created_at"
      | "amount_cents"
      | "paid_amount_cents"
      | "status"
    >
  >,
  paymentAmountCents: number,
): AllocationProposal[] {
  if (!Number.isInteger(paymentAmountCents) || paymentAmountCents <= 0) {
    throw new Error("Payment amount must be a positive integer.");
  }

  const pending = installments
    .filter(
      (inst) =>
        inst.status === "pending" && inst.amount_cents > inst.paid_amount_cents,
    )
    .slice()
    .sort((a, b) => {
      if (a.due_date !== b.due_date) return a.due_date.localeCompare(b.due_date);
      if (a.installment_number !== b.installment_number) {
        return a.installment_number - b.installment_number;
      }
      if (a.created_at !== b.created_at) {
        return a.created_at.localeCompare(b.created_at);
      }
      return a.id.localeCompare(b.id);
    });

  const totalRemaining = pending.reduce(
    (sum, item) => sum + (item.amount_cents - item.paid_amount_cents),
    0,
  );

  if (paymentAmountCents > totalRemaining) {
    throw new Error("Payment amount exceeds remaining invoice balance.");
  }

  let remainingToAllocate = paymentAmountCents;
  const allocations: AllocationProposal[] = [];

  for (const inst of pending) {
    if (remainingToAllocate <= 0) break;
    const instRemaining = inst.amount_cents - inst.paid_amount_cents;
    const alloc = Math.min(instRemaining, remainingToAllocate);
    if (alloc > 0) {
      allocations.push({
        installmentId: inst.id,
        amountCents: alloc,
      });
      remainingToAllocate -= alloc;
    }
  }

  return allocations;
}

export function validateExplicitAllocations(
  installments: ReadonlyArray<
    Pick<
      FinanceInstallmentRow,
      "id" | "amount_cents" | "paid_amount_cents" | "status"
    >
  >,
  allocations: ReadonlyArray<AllocationProposal>,
  paymentAmountCents: number,
): { valid: boolean; error?: string } {
  if (allocations.length === 0) {
    return { valid: false, error: "At least one installment allocation is required." };
  }

  const byId = new Map(installments.map((inst) => [inst.id, inst]));
  const seen = new Set<string>();
  let sum = 0;

  for (const alloc of allocations) {
    if (seen.has(alloc.installmentId)) {
      return { valid: false, error: "Duplicate installment allocation." };
    }
    seen.add(alloc.installmentId);

    const inst = byId.get(alloc.installmentId);
    if (!inst || inst.status !== "pending") {
      return { valid: false, error: "Target installment is not pending." };
    }

    const remaining = inst.amount_cents - inst.paid_amount_cents;
    if (!Number.isInteger(alloc.amountCents) || alloc.amountCents <= 0) {
      return { valid: false, error: "Allocation amount must be positive." };
    }
    if (alloc.amountCents > remaining) {
      return {
        valid: false,
        error: "Allocation exceeds remaining installment balance.",
      };
    }

    sum += alloc.amountCents;
  }

  if (sum !== paymentAmountCents) {
    return {
      valid: false,
      error: "Sum of explicit allocations must equal the total payment amount.",
    };
  }

  return { valid: true };
}

export function computeInvoiceSummary(input: {
  invoice: FinanceInvoiceRow;
  card: FinanceCreditCardRow;
  installments: InstallmentView[];
  payments: InvoicePaymentView[];
  todayISO: string;
}): InvoiceSummary {
  const activeInstallments = input.installments.filter(
    (inst) => inst.status !== "cancelled",
  );
  const totalCents = activeInstallments.reduce(
    (sum, inst) => sum + inst.amount_cents,
    0,
  );
  const paidCents = activeInstallments.reduce(
    (sum, inst) => sum + inst.paid_amount_cents,
    0,
  );
  const remainingCents = Math.max(totalCents - paidCents, 0);

  let status: InvoiceDerivedStatus;
  if (activeInstallments.length > 0 && remainingCents === 0) {
    status = "paid";
  } else if (paidCents > 0) {
    status = "partially_paid";
  } else if (input.todayISO > input.invoice.closing_date) {
    status = "closed";
  } else {
    status = "open";
  }

  const isOverdue = remainingCents > 0 && input.todayISO > input.invoice.due_date;

  return {
    invoice: input.invoice,
    card: input.card,
    totalCents,
    paidCents,
    remainingCents,
    status,
    isOverdue,
    installments: input.installments,
    payments: input.payments,
  };
}

export function computeInstallmentProjection(
  installments: ReadonlyArray<
    Pick<
      FinanceInstallmentRow,
      "billing_month" | "amount_cents" | "paid_amount_cents" | "status"
    >
  >,
  startMonthKey: string,
  monthsCount = 6,
): InstallmentProjectionPoint[] {
  const result: InstallmentProjectionPoint[] = [];

  for (let offset = 0; offset < monthsCount; offset++) {
    const monthKey = addMonthsToMonthKey(startMonthKey, offset);
    const matching = installments.filter(
      (inst) =>
        inst.billing_month === monthKey && inst.status !== "cancelled",
    );

    const totalCents = matching.reduce((sum, i) => sum + i.amount_cents, 0);
    const paidCents = matching.reduce((sum, i) => sum + i.paid_amount_cents, 0);
    const remainingCents = Math.max(totalCents - paidCents, 0);

    result.push({
      monthKey,
      label: formatMonthKeyShort(monthKey),
      totalCents,
      paidCents,
      remainingCents,
      installmentCount: matching.length,
    });
  }

  return result;
}
