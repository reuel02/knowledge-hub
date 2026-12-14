"use client";

import React, { useState } from "react";
import { CreditCard } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/utils/cn";
import { suggestFirstBillingMonth } from "../domain/credit-cards";
import { getMonthKeyFromISODate } from "../domain/dates";
import {
  formatCurrencyBRL,
  parseCurrencyInputToCents,
  splitInstallmentsDeterministic,
} from "../domain/money";
import type {
  FinanceAccountRow,
  FinanceCategoryRow,
  FinanceCreditCardRow,
  PaymentMethod,
} from "../domain/types";

export type QuickEntryMode = "expense" | "income" | "card_purchase";

export interface FinanceQuickEntryModalProps {
  open: boolean;
  onClose: () => void;
  accounts: FinanceAccountRow[];
  categories: FinanceCategoryRow[];
  cards: FinanceCreditCardRow[];
  todayISO: string;
  initialMode?: QuickEntryMode;
  onSaved: () => Promise<void> | void;
}

export function FinanceQuickEntryModal({
  open,
  onClose,
  accounts,
  categories,
  cards,
  todayISO,
  initialMode = "expense",
  onSaved,
}: FinanceQuickEntryModalProps) {
  const { toast } = useToast();

  const activeAccounts = accounts.filter((a) => a.is_active);
  const activeCards = cards.filter((c) => c.is_active);
  const expenseCategories = categories.filter(
    (c) => c.nature === "expense" && !c.is_archived,
  );
  const incomeCategories = categories.filter(
    (c) => c.nature === "income" && !c.is_archived,
  );

  const [mode, setMode] = useState<QuickEntryMode>(initialMode);
  const [description, setDescription] = useState("");
  const [amountText, setAmountText] = useState("");
  const [date, setDate] = useState(todayISO);
  const [accountId, setAccountId] = useState(activeAccounts[0]?.id ?? "");
  const [expenseCategoryId, setExpenseCategoryId] = useState(
    expenseCategories[0]?.id ?? "",
  );
  const [incomeCategoryId, setIncomeCategoryId] = useState(
    incomeCategories[0]?.id ?? "",
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("pix");
  const [settledNow, setSettledNow] = useState(true);
  const [dueDate, setDueDate] = useState(todayISO);

  // Credit card purchase fields
  const [cardId, setCardId] = useState(activeCards[0]?.id ?? "");
  const [installmentsText, setInstallmentsText] = useState("1");
  const selectedCard = activeCards.find((c) => c.id === cardId) ?? activeCards[0];
  const [customBillingMonth, setCustomBillingMonth] = useState<string | null>(
    null,
  );
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const suggestedBillingMonth = selectedCard
    ? suggestFirstBillingMonth(
        date,
        selectedCard.closing_day,
        selectedCard.due_day,
      )
    : date.slice(0, 7);

  const effectiveBillingMonth = customBillingMonth ?? suggestedBillingMonth;

  const installmentPreview = (() => {
    if (mode !== "card_purchase") return null;
    const totalCents = parseCurrencyInputToCents(amountText);
    const count = Number.parseInt(installmentsText, 10);
    if (!totalCents || !Number.isInteger(count) || count < 1 || count > 120) {
      return null;
    }
    if (totalCents < count) return null;
    const parts = splitInstallmentsDeterministic(totalCents, count);
    return {
      count,
      first: parts[0],
      last: parts[parts.length - 1],
      hasRemainder: parts[0] !== parts[parts.length - 1],
      remainderCount: totalCents % count,
    };
  })();

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    setDueDate(nextDate);
    setSettledNow(nextDate <= todayISO);
  };

  const handleAccountChange = (nextAccId: string) => {
    setAccountId(nextAccId);
    const acc = activeAccounts.find((a) => a.id === nextAccId);
    if (acc?.fund_type === "restricted") {
      setPaymentMethod("benefit");
    } else if (paymentMethod === "benefit") {
      setPaymentMethod("pix");
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const amountCents = parseCurrencyInputToCents(amountText);
    if (!amountCents || amountCents <= 0) {
      toast({ variant: "error", title: "Enter a valid positive BRL amount" });
      return;
    }
    if (!description.trim()) {
      toast({ variant: "error", title: "Description is required" });
      return;
    }

    setSaving(true);
    try {
      if (mode === "card_purchase") {
        if (!cardId) {
          throw new Error("Create a credit card first before logging a card purchase.");
        }
        const installmentCount = Number.parseInt(installmentsText, 10);
        if (
          !Number.isInteger(installmentCount) ||
          installmentCount < 1 ||
          installmentCount > 120
        ) {
          throw new Error("Installments must be between 1 and 120.");
        }

        const res = await fetch("/api/finance/cards/purchases", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cardId,
            categoryId: expenseCategoryId,
            description: description.trim(),
            totalAmountCents: amountCents,
            purchaseDate: date,
            installmentCount,
            firstBillingMonth: effectiveBillingMonth,
            notes: notes.trim() || null,
            idempotencyKey,
          }),
        });

        if (!res.ok) {
          const err = (await res.json()) as { error?: string };
          throw new Error(err.error || "Failed to record card purchase.");
        }

        toast({
          variant: "success",
          title: "Card purchase recorded",
          description: `${installmentCount}x split across monthly statements.`,
        });
      } else {
        const isIncome = mode === "income";
        const categoryId = isIncome ? incomeCategoryId : expenseCategoryId;
        if (!categoryId || !accountId) {
          throw new Error("Select both a category and an account.");
        }

        const res = await fetch("/api/finance/transactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "standard",
            nature: mode,
            description: description.trim(),
            amountCents,
            categoryId,
            accountId,
            competenceMonth: getMonthKeyFromISODate(date),
            transactionDate: date,
            dueDate: settledNow ? date : dueDate || date,
            settlementDate: settledNow ? date : null,
            status: settledNow ? "settled" : "pending",
            paymentMethod,
            notes: notes.trim() || null,
            idempotencyKey,
          }),
        });

        if (!res.ok) {
          const err = (await res.json()) as { error?: string };
          throw new Error(err.error || "Failed to save entry.");
        }

        toast({
          variant: "success",
          title: isIncome ? "Income recorded" : "Expense recorded",
        });
      }

      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not save entry",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const activeCategoryList =
    mode === "income" ? incomeCategories : expenseCategories;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Quick Financial Entry"
      description="Record a direct expense, income, or credit card purchase in a few clicks."
      maxWidthClass="max-w-xl"
    >
      <div className="mb-4 grid grid-cols-3 gap-1 rounded-md border border-[#242424] bg-[#0E0E0E] p-1">
        {(
          [
            { id: "expense", label: "Expense" },
            { id: "income", label: "Income" },
            { id: "card_purchase", label: "Credit Card" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMode(tab.id)}
            className={cn(
              "rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              mode === tab.id
                ? "bg-[#FFFFFF] text-[#090909]"
                : "text-[#A1A1AA] hover:text-[#F5F5F5]",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              label="Description"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                mode === "income"
                  ? "e.g. Freelance payout"
                  : "e.g. Supermarket, Lunch, Pharmacy"
              }
            />
          </div>
          <Input
            label={mode === "card_purchase" ? "Total Purchase (R$)" : "Amount (R$)"}
            required
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            placeholder="0,00"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Category"
            value={mode === "income" ? incomeCategoryId : expenseCategoryId}
            onChange={(e) =>
              mode === "income"
                ? setIncomeCategoryId(e.target.value)
                : setExpenseCategoryId(e.target.value)
            }
          >
            {activeCategoryList.length === 0 ? (
              <option value="">No categories available</option>
            ) : (
              activeCategoryList.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))
            )}
          </Select>

          <Input
            label={mode === "card_purchase" ? "Purchase date" : "Date"}
            type="date"
            required
            value={date}
            onChange={(e) => handleDateChange(e.target.value)}
          />
        </div>

        {mode === "card_purchase" ? (
          activeCards.length === 0 ? (
            <div className="rounded-md border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-3 text-xs text-[#FBBF24]">
              No active credit cards registered yet. Add a card in Credit Cards first.
            </div>
          ) : (
            <div className="space-y-3 rounded-md border border-[#242424] bg-[#0E0E0E] p-3.5">
              <div className="flex items-center gap-2 text-xs font-medium text-[#F5F5F5]">
                <CreditCard className="h-3.5 w-3.5 text-[#A1A1AA]" />
                <span>Card & Installment Schedule</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <Select
                  label="Credit card"
                  value={cardId}
                  onChange={(e) => setCardId(e.target.value)}
                >
                  {activeCards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>

                <Input
                  label="Installments"
                  type="number"
                  min={1}
                  max={120}
                  required
                  value={installmentsText}
                  onChange={(e) => setInstallmentsText(e.target.value)}
                />

                <Input
                  label="First statement"
                  type="month"
                  required
                  value={effectiveBillingMonth}
                  onChange={(e) => setCustomBillingMonth(e.target.value)}
                />
              </div>

              {installmentPreview ? (
                <p className="font-mono text-xs text-[#A1A1AA] tabular-nums">
                  {installmentPreview.hasRemainder
                    ? `${installmentPreview.remainderCount}× ${formatCurrencyBRL(installmentPreview.first)} + ${installmentPreview.count - installmentPreview.remainderCount}× ${formatCurrencyBRL(installmentPreview.last)}`
                    : `${installmentPreview.count}× ${formatCurrencyBRL(installmentPreview.first)}`}
                  {" · "}Statement schedule avoids double counting in monthly totals.
                </p>
              ) : null}
            </div>
          )
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label="Account / Origin"
                value={accountId}
                onChange={(e) => handleAccountChange(e.target.value)}
              >
                {activeAccounts.length === 0 ? (
                  <option value="">No active accounts</option>
                ) : (
                  activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.fund_type === "free" ? "Free" : "Restricted"})
                    </option>
                  ))
                )}
              </Select>

              <Select
                label="Payment method"
                value={paymentMethod}
                onChange={(e) => {
                  const next = e.target.value;
                  if (next === "credit_card") {
                    setMode("card_purchase");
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
                  <option value="credit_card">Credit Card (switch to installments →)</option>
                ) : null}
                <option value="other">Other</option>
              </Select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#242424] bg-[#0E0E0E] px-3.5 py-2.5">
              <label className="flex items-center gap-2 text-xs font-medium text-[#F5F5F5] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settledNow}
                  onChange={(e) => setSettledNow(e.target.checked)}
                  className="h-4 w-4 rounded border-[#363636] bg-[#121212]"
                />
                <span>
                  {mode === "income"
                    ? "Already received (affects Cash now)"
                    : "Already paid (affects Cash now)"}
                </span>
              </label>

              {!settledNow ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#8A8A93]">Due date:</span>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="h-8 rounded border border-[#242424] bg-[#121212] px-2 text-xs text-[#F5F5F5]"
                  />
                </div>
              ) : null}
            </div>
          </>
        )}

        <Textarea
          label="Notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional note or context..."
        />

        <div className="flex items-center justify-end gap-2 border-t border-[#242424] pt-4">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={saving}
            disabled={mode === "card_purchase" && activeCards.length === 0}
          >
            {mode === "card_purchase"
              ? "Record Card Purchase"
              : mode === "income"
                ? "Save Income"
                : "Save Expense"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
