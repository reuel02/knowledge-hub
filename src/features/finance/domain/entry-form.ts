import { isValidISODate } from "@/utils/dates";
import { getMonthKeyFromISODate, isValidMonthKey } from "./dates";
import { parseCurrencyInputToCents } from "./money";
import type {
  DerivedTransactionStatus,
  FinanceNature,
  TransactionKind,
} from "./types";

export type EntryFormMode = "expense" | "income" | "card_purchase";

export interface EntryFormValues {
  mode: EntryFormMode;
  description: string;
  amountText: string;
  categoryId: string;
  date: string;
  accountId: string;
  settledNow: boolean;
  dueDate: string;
  cardId: string;
  installmentsText: string;
  billingMonth: string;
}

export type EntryFormField =
  | "amount"
  | "description"
  | "category"
  | "date"
  | "account"
  | "dueDate"
  | "card"
  | "installments"
  | "billingMonth";

export type EntryFormErrors = Partial<Record<EntryFormField, string>>;

const MAX_DESCRIPTION_LENGTH = 200;
const MAX_AMOUNT_CENTS = 100_000_000_000;

export function getAmountError(amountText: string): string | undefined {
  if (!amountText.trim()) return "Enter the amount.";
  const cents = parseCurrencyInputToCents(amountText);
  if (cents === null) return "Use numbers only, like 45,90 or 1.234,56.";
  if (cents <= 0) return "The amount must be greater than zero.";
  if (cents > MAX_AMOUNT_CENTS) return "This amount is above the allowed limit.";
  return undefined;
}

export function getDescriptionError(description: string): string | undefined {
  const length = description.trim().length;
  if (length === 0) return "Describe this entry, like Supermarket or Rent.";
  if (length > MAX_DESCRIPTION_LENGTH) {
    return `Use up to ${MAX_DESCRIPTION_LENGTH} characters.`;
  }
  return undefined;
}

/** Mirrors the API rules so problems show next to the field before sending. */
export function validateEntryForm(values: EntryFormValues): EntryFormErrors {
  const errors: EntryFormErrors = {};

  const amountError = getAmountError(values.amountText);
  if (amountError) errors.amount = amountError;

  const descriptionError = getDescriptionError(values.description);
  if (descriptionError) errors.description = descriptionError;

  if (!values.categoryId) errors.category = "Choose a category.";
  if (!isValidISODate(values.date)) errors.date = "Enter a valid date.";

  if (values.mode === "card_purchase") {
    if (!values.cardId) errors.card = "Choose a credit card.";

    const installments = Number(values.installmentsText);
    if (
      !Number.isInteger(installments) ||
      installments < 1 ||
      installments > 120
    ) {
      errors.installments = "Use a whole number from 1 to 120.";
    } else if (
      !amountError &&
      (parseCurrencyInputToCents(values.amountText) ?? 0) < installments
    ) {
      errors.installments = "Too many installments for this amount.";
    }

    if (!isValidMonthKey(values.billingMonth)) {
      errors.billingMonth = "Choose the first statement month.";
    }
    return errors;
  }

  if (!values.accountId) errors.account = "Choose an account.";
  if (!values.settledNow && !isValidISODate(values.dueDate)) {
    errors.dueDate = "Enter when it is due.";
  }
  return errors;
}

export interface EntryDates {
  transactionDate: string;
  competenceMonth: string;
  dueDate: string;
  settlementDate: string;
}

/**
 * Applies a new entry date and carries along only the dates that still matched
 * the previous one. Dates the user set apart on purpose are left alone, and a
 * recurring occurrence always keeps the month it was generated for.
 */
export function moveEntryDate(
  dates: EntryDates,
  previousDate: string,
  nextDate: string,
  kind: TransactionKind,
): EntryDates {
  if (!isValidISODate(nextDate) || !isValidISODate(previousDate)) {
    return { ...dates, transactionDate: nextDate };
  }

  const followsMonth =
    kind !== "recurring_occurrence" &&
    dates.competenceMonth === getMonthKeyFromISODate(previousDate);

  return {
    transactionDate: nextDate,
    competenceMonth: followsMonth
      ? getMonthKeyFromISODate(nextDate)
      : dates.competenceMonth,
    dueDate: dates.dueDate === previousDate ? nextDate : dates.dueDate,
    settlementDate:
      dates.settlementDate === previousDate ? nextDate : dates.settlementDate,
  };
}

/** Same rule the ledger uses to list an entry under a month. */
export function isEntryInMonth(
  entry: { competence_month: string; settlement_date: string | null },
  monthKey: string,
): boolean {
  return (
    entry.competence_month === monthKey ||
    (entry.settlement_date !== null &&
      getMonthKeyFromISODate(entry.settlement_date) === monthKey)
  );
}

export function getEntryStatusLabel(
  nature: FinanceNature,
  status: DerivedTransactionStatus,
): string {
  switch (status) {
    case "settled":
      return nature === "income" ? "Received" : "Paid";
    case "overdue":
      return "Overdue";
    case "cancelled":
      return "Cancelled";
    default:
      return nature === "income" ? "Not received" : "Not paid";
  }
}
