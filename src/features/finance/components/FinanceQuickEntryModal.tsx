"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { CreditCard, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/utils/cn";
import { isValidISODate } from "@/utils/dates";
import { suggestFirstBillingMonth } from "../domain/credit-cards";
import {
  formatMonthKeyLabel,
  getMonthKeyFromISODate,
  isValidMonthKey,
} from "../domain/dates";
import {
  validateEntryForm,
  type EntryFormErrors,
  type EntryFormField,
  type EntryFormMode,
} from "../domain/entry-form";
import {
  formatCurrencyBRL,
  parseCurrencyInputToCents,
  splitInstallmentsDeterministic,
} from "../domain/money";
import type {
  FinanceAccountRow,
  FinanceCategoryRow,
  FinanceCreditCardRow,
  FinanceTransactionRow,
  PaymentMethod,
} from "../domain/types";
import {
  describeSavedEntry,
  focusFirstInvalidField,
  getEntryHref,
  sendEntryRequest,
} from "./entry-form-helpers";
import { FormFooter } from "./FormFooter";

export type QuickEntryMode = EntryFormMode;

export interface FinanceQuickEntryModalProps {
  open: boolean;
  onClose: () => void;
  accounts: FinanceAccountRow[];
  categories: FinanceCategoryRow[];
  cards: FinanceCreditCardRow[];
  todayISO: string;
  initialMode?: QuickEntryMode;
  /** Adds a "View entry" link to the confirmation, for pages without the ledger. */
  linkToSavedEntry?: boolean;
  /** Receives the stored entry, or `null` when a card purchase was saved. */
  onSaved: (entry: FinanceTransactionRow | null) => Promise<void> | void;
}

const MODE_COPY: Record<
  QuickEntryMode,
  { tab: string; title: string; submit: string; example: string }
> = {
  expense: {
    tab: "Expense",
    title: "Add expense",
    submit: "Save expense",
    example: "e.g. Supermarket, Lunch, Pharmacy",
  },
  income: {
    tab: "Income",
    title: "Add income",
    submit: "Save income",
    example: "e.g. Salary, Freelance payout",
  },
  card_purchase: {
    tab: "Credit card",
    title: "Add credit card purchase",
    submit: "Save card purchase",
    example: "e.g. Headphones, Flight tickets",
  },
};

const MODES: readonly QuickEntryMode[] = ["expense", "income", "card_purchase"];

const NOTICE_LINK_CLASS = "font-medium text-[#F5F5F5] underline underline-offset-4";

export function FinanceQuickEntryModal({
  open,
  onClose,
  accounts,
  categories,
  cards,
  todayISO,
  initialMode = "expense",
  linkToSavedEntry = false,
  onSaved,
}: FinanceQuickEntryModalProps) {
  const { toast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);

  const activeAccounts = accounts.filter((a) => a.is_active);
  const activeCards = cards.filter((c) => c.is_active);

  const [mode, setMode] = useState<QuickEntryMode>(initialMode);
  const [description, setDescription] = useState("");
  const [amountText, setAmountText] = useState("");
  const [date, setDate] = useState(todayISO);
  const [accountId, setAccountId] = useState(activeAccounts[0]?.id ?? "");
  // Categories start empty on purpose: a preselected one is easy to save by mistake.
  const [expenseCategoryId, setExpenseCategoryId] = useState("");
  const [incomeCategoryId, setIncomeCategoryId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    activeAccounts[0]?.fund_type === "restricted" ? "benefit" : "pix",
  );
  // `null` means "not chosen by the user yet", so the date can suggest a value.
  const [settledChoice, setSettledChoice] = useState<boolean | null>(null);
  const [dueDateChoice, setDueDateChoice] = useState<string | null>(null);

  const [cardId, setCardId] = useState(activeCards[0]?.id ?? "");
  const [installmentsText, setInstallmentsText] = useState("1");
  const [customBillingMonth, setCustomBillingMonth] = useState<string | null>(
    null,
  );
  const [notes, setNotes] = useState("");
  const [notesOpen, setNotesOpen] = useState(false);

  const [errors, setErrors] = useState<EntryFormErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const copy = MODE_COPY[mode];
  const isCardPurchase = mode === "card_purchase";
  const nature = mode === "income" ? "income" : "expense";
  const availableCategories = categories.filter(
    (c) => c.nature === nature && !c.is_archived,
  );
  const categoryId = mode === "income" ? incomeCategoryId : expenseCategoryId;
  const settledNow = settledChoice ?? date <= todayISO;
  const dueDate = dueDateChoice ?? date;

  const selectedCard = activeCards.find((c) => c.id === cardId) ?? activeCards[0];
  const suggestedBillingMonth =
    selectedCard && isValidISODate(date)
      ? suggestFirstBillingMonth(
          date,
          selectedCard.closing_day,
          selectedCard.due_day,
        )
      : date.slice(0, 7);
  const billingMonth = customBillingMonth ?? suggestedBillingMonth;

  const missingSetup = isCardPurchase
    ? activeCards.length === 0
      ? "card"
      : null
    : activeAccounts.length === 0
      ? "account"
      : null;
  const cannotSave = missingSetup !== null || availableCategories.length === 0;

  const isDirty = Boolean(description.trim() || amountText.trim() || notes.trim());

  const installmentPreview = (() => {
    if (!isCardPurchase) return null;
    const totalCents = parseCurrencyInputToCents(amountText);
    const count = Number(installmentsText);
    if (!totalCents || !Number.isInteger(count) || count < 1 || count > 120) {
      return null;
    }
    if (totalCents < count) return null;
    const parts = splitInstallmentsDeterministic(totalCents, count);
    const first = parts[0];
    const last = parts[parts.length - 1];
    const remainderCount = totalCents % count;
    return first === last
      ? `${count}× ${formatCurrencyBRL(first)}`
      : `${remainderCount}× ${formatCurrencyBRL(first)} + ${count - remainderCount}× ${formatCurrencyBRL(last)}`;
  })();

  const clearError = (field: EntryFormField) => {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const changeMode = (nextMode: QuickEntryMode) => {
    setMode(nextMode);
    setErrors({});
    setSaveError(null);
  };

  const handleAccountChange = (nextAccId: string) => {
    clearError("account");
    setAccountId(nextAccId);
    const acc = activeAccounts.find((a) => a.id === nextAccId);
    if (acc?.fund_type === "restricted") {
      setPaymentMethod("benefit");
    } else if (paymentMethod === "benefit") {
      setPaymentMethod("pix");
    }
  };

  // Esc, the backdrop and the X are easy to hit by accident while typing.
  const requestClose = () => {
    if (saving) return;
    if (isDirty) {
      setConfirmingDiscard(true);
    } else {
      onClose();
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || cannotSave) return;

    const nextErrors = validateEntryForm({
      mode,
      description,
      amountText,
      categoryId,
      date,
      accountId,
      settledNow,
      dueDate,
      cardId,
      installmentsText,
      billingMonth,
    });
    setErrors(nextErrors);
    setSaveError(null);
    const amountCents = parseCurrencyInputToCents(amountText);
    if (Object.keys(nextErrors).length > 0 || amountCents === null) {
      focusFirstInvalidField(formRef.current);
      return;
    }

    setSaving(true);
    try {
      let savedEntry: FinanceTransactionRow | null = null;

      if (isCardPurchase) {
        const installmentCount = Number(installmentsText);
        await sendEntryRequest("/api/finance/cards/purchases", "POST", {
          cardId,
          categoryId,
          description: description.trim(),
          totalAmountCents: amountCents,
          purchaseDate: date,
          installmentCount,
          firstBillingMonth: billingMonth,
          notes: notes.trim() || null,
          idempotencyKey,
        });

        toast({
          variant: "success",
          title: "Card purchase saved",
          description: `${formatCurrencyBRL(amountCents)} in ${installmentCount}x, starting on the ${formatMonthKeyLabel(billingMonth)} statement.`,
          action: { label: "View in Credit Cards", href: "/finance/cards" },
        });
      } else {
        const { transaction } = await sendEntryRequest<{
          transaction: FinanceTransactionRow;
        }>("/api/finance/transactions", "POST", {
          kind: "standard",
          nature: mode,
          description: description.trim(),
          amountCents,
          categoryId,
          accountId,
          competenceMonth: getMonthKeyFromISODate(date),
          transactionDate: date,
          dueDate: settledNow ? date : dueDate,
          settlementDate: settledNow ? date : null,
          status: settledNow ? "settled" : "pending",
          paymentMethod,
          notes: notes.trim() || null,
          idempotencyKey,
        });
        savedEntry = transaction;

        toast({
          variant: "success",
          title: mode === "income" ? "Income saved" : "Expense saved",
          description: describeSavedEntry(transaction),
          action: linkToSavedEntry
            ? { label: "View entry", href: getEntryHref(transaction) }
            : undefined,
        });
      }

      onClose();
      void onSaved(savedEntry);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Not saved. Please try again.",
      );
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={requestClose}
      title={copy.title}
      maxWidthClass="max-w-xl"
    >
      <div
        role="group"
        aria-label="Entry type"
        className="mb-4 grid grid-cols-3 gap-1 rounded-md border border-[#242424] bg-[#0E0E0E] p-1"
      >
        {MODES.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            disabled={saving}
            onClick={() => changeMode(id)}
            className={cn(
              "rounded px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              mode === id
                ? "bg-[#FFFFFF] text-[#090909]"
                : "text-[#A1A1AA] hover:text-[#F5F5F5]",
            )}
          >
            {MODE_COPY[id].tab}
          </button>
        ))}
      </div>

      <form
        ref={formRef}
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4"
      >
        {missingSetup === "card" ? (
          <p className="rounded-md border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-3 text-xs leading-relaxed text-[#FBBF24]">
            You have no active credit card yet.{" "}
            <Link href="/finance/cards" onClick={onClose} className={NOTICE_LINK_CLASS}>
              Add a card
            </Link>{" "}
            to record this purchase.
          </p>
        ) : missingSetup === "account" ? (
          <p className="rounded-md border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-3 text-xs leading-relaxed text-[#FBBF24]">
            You have no active account yet.{" "}
            <Link
              href="/finance/transactions?tab=accounts"
              onClick={onClose}
              className={NOTICE_LINK_CLASS}
            >
              Add an account
            </Link>{" "}
            to record entries.
          </p>
        ) : null}
        {availableCategories.length === 0 ? (
          <p className="rounded-md border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-3 text-xs leading-relaxed text-[#FBBF24]">
            You have no {nature} category yet.{" "}
            <Link
              href="/finance/categories"
              onClick={onClose}
              className={NOTICE_LINK_CLASS}
            >
              Add a category
            </Link>{" "}
            first.
          </p>
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          <Input
            data-autofocus
            label={isCardPurchase ? "Total amount (R$)" : "Amount (R$)"}
            required
            inputMode="decimal"
            autoComplete="off"
            value={amountText}
            onChange={(e) => {
              clearError("amount");
              setAmountText(e.target.value);
            }}
            error={errors.amount}
            placeholder="0,00"
          />
          <Input
            label={isCardPurchase ? "Purchase date" : "Date"}
            type="date"
            required
            value={date}
            onChange={(e) => {
              clearError("date");
              setDate(e.target.value);
            }}
            error={errors.date}
          />
        </div>

        <Input
          label="Description"
          required
          maxLength={200}
          value={description}
          onChange={(e) => {
            clearError("description");
            setDescription(e.target.value);
          }}
          error={errors.description}
          placeholder={copy.example}
        />

        <div className="grid gap-4 sm:grid-cols-2 sm:gap-3">
          <Select
            label="Category"
            required
            value={categoryId}
            error={errors.category}
            onChange={(e) => {
              clearError("category");
              if (mode === "income") setIncomeCategoryId(e.target.value);
              else setExpenseCategoryId(e.target.value);
            }}
          >
            <option value="">Choose a category</option>
            {availableCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </Select>

          {isCardPurchase ? (
            <Select
              label="Credit card"
              required
              value={cardId}
              error={errors.card}
              onChange={(e) => {
                clearError("card");
                setCardId(e.target.value);
              }}
            >
              {activeCards.length === 0 ? (
                <option value="">No active cards</option>
              ) : null}
              {activeCards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          ) : (
            <Select
              label={mode === "income" ? "Received in" : "Paid from"}
              required
              value={accountId}
              error={errors.account}
              onChange={(e) => handleAccountChange(e.target.value)}
            >
              {activeAccounts.length === 0 ? (
                <option value="">No active accounts</option>
              ) : null}
              {activeAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                  {acc.fund_type === "restricted" ? " (restricted benefit)" : ""}
                </option>
              ))}
            </Select>
          )}
        </div>

        {isCardPurchase ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Installments"
                type="number"
                inputMode="numeric"
                min={1}
                max={120}
                required
                value={installmentsText}
                error={errors.installments}
                onChange={(e) => {
                  clearError("installments");
                  setInstallmentsText(e.target.value);
                }}
              />
              <Input
                label="First statement"
                type="month"
                required
                value={billingMonth}
                error={errors.billingMonth}
                onChange={(e) => {
                  clearError("billingMonth");
                  setCustomBillingMonth(e.target.value);
                }}
              />
            </div>
            {installmentPreview ? (
              <p className="flex items-start gap-2 text-xs text-[#A1A1AA]">
                <CreditCard className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="font-mono tabular-nums text-[#F5F5F5]">
                    {installmentPreview}
                  </span>
                  {isValidMonthKey(billingMonth)
                    ? `, starting on the ${formatMonthKeyLabel(billingMonth)} statement.`
                    : null}
                </span>
              </p>
            ) : null}
          </div>
        ) : (
          <>
            <Select
              label="Payment method"
              required
              value={paymentMethod}
              onChange={(e) => {
                const next = e.target.value;
                if (next === "credit_card") {
                  changeMode("card_purchase");
                  return;
                }
                setPaymentMethod(next as PaymentMethod);
              }}
            >
              <option value="pix">Pix</option>
              <option value="debit">Debit Card</option>
              <option value="cash">Cash</option>
              <option value="benefit">Benefit Voucher (VR/VA)</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="boleto">Boleto</option>
              {mode === "expense" ? (
                <option value="credit_card">
                  Credit Card (switch to installments →)
                </option>
              ) : null}
              <option value="other">Other</option>
            </Select>

            <div className="space-y-3">
              <label className="flex min-h-6 w-fit cursor-pointer items-center gap-2 text-sm font-medium text-[#F5F5F5]">
                <input
                  type="checkbox"
                  checked={settledNow}
                  onChange={(e) => {
                    clearError("dueDate");
                    setSettledChoice(e.target.checked);
                  }}
                  className="h-4 w-4 rounded border-[#363636] bg-[#121212]"
                />
                <span>{mode === "income" ? "Already received" : "Already paid"}</span>
              </label>

              {!settledNow ? (
                <Input
                  label={mode === "income" ? "Expected on" : "Due date"}
                  type="date"
                  required
                  value={dueDate}
                  error={errors.dueDate}
                  hint={
                    mode === "income"
                      ? "Stays in Upcoming until you mark it as received."
                      : "Stays in Upcoming until you mark it as paid."
                  }
                  onChange={(e) => {
                    clearError("dueDate");
                    setDueDateChoice(e.target.value);
                  }}
                />
              ) : null}
            </div>
          </>
        )}

        {notesOpen ? (
          <Textarea
            label="Note (optional)"
            maxLength={1000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        ) : (
          <Button
            variant="ghost"
            size="sm"
            className="-ml-3"
            onClick={() => setNotesOpen(true)}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add a note (optional)
          </Button>
        )}

        <FormFooter
          submitLabel={copy.submit}
          saving={saving}
          disabled={cannotSave}
          saveError={saveError}
          confirmingDiscard={confirmingDiscard}
          onCancel={onClose}
          onKeepEditing={() => setConfirmingDiscard(false)}
        />
      </form>
    </Modal>
  );
}
