"use client";

import React, { useRef, useState } from "react";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/hooks/useToast";
import { isValidISODate } from "@/utils/dates";
import { isValidMonthKey } from "../domain/dates";
import {
  getAmountError,
  getDescriptionError,
  moveEntryDate,
  type EntryDates,
} from "../domain/entry-form";
import { formatCentsForInput, parseCurrencyInputToCents } from "../domain/money";
import type {
  FinanceAccountRow,
  FinanceCategoryRow,
  FinanceTransactionRow,
  FinanceTransactionView,
  PaymentMethod,
} from "../domain/types";
import {
  describeSavedEntry,
  focusFirstInvalidField,
  getEntryHref,
  sendEntryRequest,
} from "./entry-form-helpers";
import { FormFooter } from "./FormFooter";

type EditErrors = Partial<
  Record<
    "amount" | "description" | "category" | "date" | "month" | "settlement",
    string
  >
>;

export interface EditTransactionModalProps {
  tx: FinanceTransactionView;
  accounts: FinanceAccountRow[];
  categories: Pick<FinanceCategoryRow, "id" | "name" | "nature" | "is_archived">[];
  onClose: () => void;
  /** Adds a "View entry" link to the confirmation, for pages without the ledger. */
  linkToSavedEntry?: boolean;
  onSaved: (entry: FinanceTransactionRow) => Promise<void> | void;
}

export function EditTransactionModal({
  tx,
  accounts,
  categories,
  onClose,
  linkToSavedEntry = false,
  onSaved,
}: EditTransactionModalProps) {
  const { toast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const isSettled = tx.status === "settled";
  const isRecurring = tx.kind === "recurring_occurrence";

  const [description, setDescription] = useState(tx.description);
  const [amountText, setAmountText] = useState(
    formatCentsForInput(tx.amount_cents),
  );
  const [categoryId, setCategoryId] = useState(tx.category_id ?? "");
  const [accountId, setAccountId] = useState(tx.account_id);
  const [dates, setDates] = useState<EntryDates>({
    transactionDate: tx.transaction_date,
    competenceMonth: tx.competence_month,
    dueDate: tx.due_date ?? tx.transaction_date,
    settlementDate: tx.settlement_date ?? tx.transaction_date,
  });
  // Last complete date, so linked dates survive partially typed values.
  const [linkedDate, setLinkedDate] = useState(tx.transaction_date);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    tx.payment_method,
  );
  const [notes, setNotes] = useState(tx.notes ?? "");

  const [isDirty, setIsDirty] = useState(false);
  const [errors, setErrors] = useState<EditErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [saving, setSaving] = useState(false);

  const sameNatureCategories = categories.filter(
    (c) => c.nature === tx.nature && (!c.is_archived || c.id === tx.category_id),
  );

  const handleDateChange = (nextDate: string) => {
    setDates((prev) => moveEntryDate(prev, linkedDate, nextDate, tx.kind));
    if (isValidISODate(nextDate)) setLinkedDate(nextDate);
  };

  const requestClose = () => {
    if (saving) return;
    if (isDirty) {
      setConfirmingDiscard(true);
    } else {
      onClose();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const nextErrors: EditErrors = {};
    const amountError = getAmountError(amountText);
    if (amountError) nextErrors.amount = amountError;
    const descriptionError = getDescriptionError(description);
    if (descriptionError) nextErrors.description = descriptionError;
    if (!categoryId) nextErrors.category = "Choose a category.";
    if (!isValidISODate(dates.transactionDate)) {
      nextErrors.date = "Enter a valid date.";
    }
    if (!isValidMonthKey(dates.competenceMonth)) {
      nextErrors.month = "Choose a month.";
    }
    if (isSettled && !isValidISODate(dates.settlementDate)) {
      nextErrors.settlement = "Enter a valid date.";
    }
    setErrors(nextErrors);
    setSaveError(null);
    const amountCents = parseCurrencyInputToCents(amountText);
    if (Object.keys(nextErrors).length > 0 || amountCents === null) {
      focusFirstInvalidField(formRef.current);
      return;
    }

    setSaving(true);
    try {
      const { transaction } = await sendEntryRequest<{
        transaction: FinanceTransactionRow;
      }>(`/api/finance/transactions/${tx.id}`, "PATCH", {
        description: description.trim(),
        amountCents,
        categoryId,
        accountId,
        competenceMonth: dates.competenceMonth,
        transactionDate: dates.transactionDate,
        dueDate: dates.dueDate || null,
        settlementDate: isSettled ? dates.settlementDate : undefined,
        paymentMethod,
        notes: notes.trim() || null,
      });

      toast({
        variant: "success",
        title: "Changes saved",
        description: describeSavedEntry(transaction),
        action: linkToSavedEntry
          ? { label: "View entry", href: getEntryHref(transaction) }
          : undefined,
      });
      onClose();
      void onSaved(transaction);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Not saved. Please try again.",
      );
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={requestClose}
      title={tx.nature === "income" ? "Edit income" : "Edit expense"}
      description={
        isRecurring
          ? "Changes only this occurrence. The recurring rule and other months stay the same."
          : undefined
      }
      maxWidthClass="max-w-xl"
    >
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        onChange={() => setIsDirty(true)}
        noValidate
        className="space-y-4"
      >
        <div className="grid grid-cols-2 gap-3">
          <Input
            data-autofocus
            label="Amount (R$)"
            required
            inputMode="decimal"
            autoComplete="off"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            error={errors.amount}
          />
          <Input
            label="Date"
            type="date"
            required
            value={dates.transactionDate}
            onChange={(e) => handleDateChange(e.target.value)}
            error={errors.date}
          />
        </div>

        <Input
          label="Description"
          required
          maxLength={200}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          error={errors.description}
        />

        <div className="grid gap-4 sm:grid-cols-2 sm:gap-3">
          <Select
            label="Category"
            required
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            error={errors.category}
          >
            {categoryId ? null : <option value="">Choose a category</option>}
            {sameNatureCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>

          <Select
            label={tx.nature === "income" ? "Received in" : "Paid from"}
            required
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </div>

        <Select
          label="Payment method"
          required
          value={paymentMethod}
          onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
        >
          <option value="pix">Pix</option>
          <option value="debit">Debit Card</option>
          <option value="cash">Cash</option>
          <option value="benefit">Benefit Voucher (VR/VA)</option>
          <option value="bank_transfer">Bank Transfer</option>
          <option value="boleto">Boleto</option>
          <option value="other">Other</option>
        </Select>

        <fieldset className="border-t border-[#242424] pt-4">
          <legend className="sr-only">Other dates</legend>
          <p className="mb-3 text-xs leading-relaxed text-[#8A8A93]">
            {isRecurring
              ? "Dates equal to the entry date move with it. The month stays with this occurrence."
              : "When you change the date above, matching dates here move with it."}
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Input
              label="Counts in month"
              type="month"
              required
              value={dates.competenceMonth}
              onChange={(e) =>
                setDates((prev) => ({ ...prev, competenceMonth: e.target.value }))
              }
              error={errors.month}
            />
            {isSettled ? (
              <Input
                label={tx.nature === "income" ? "Received on" : "Paid on"}
                type="date"
                required
                value={dates.settlementDate}
                onChange={(e) =>
                  setDates((prev) => ({ ...prev, settlementDate: e.target.value }))
                }
                error={errors.settlement}
              />
            ) : null}
            <Input
              label="Due date (optional)"
              type="date"
              value={dates.dueDate}
              onChange={(e) =>
                setDates((prev) => ({ ...prev, dueDate: e.target.value }))
              }
            />
          </div>
        </fieldset>

        <Textarea
          label="Note (optional)"
          maxLength={1000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <FormFooter
          submitLabel="Save changes"
          saving={saving}
          saveError={saveError}
          confirmingDiscard={confirmingDiscard}
          onCancel={onClose}
          onKeepEditing={() => setConfirmingDiscard(false)}
        />
      </form>
    </Modal>
  );
}
