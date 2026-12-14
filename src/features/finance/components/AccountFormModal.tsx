"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/hooks/useToast";
import {
  formatCentsForInput,
  parseCurrencyInputToCents,
} from "../domain/money";
import type {
  AccountFundType,
  AccountType,
  FinanceAccountRow,
} from "../domain/types";

export interface AccountFormModalProps {
  open: boolean;
  onClose: () => void;
  account?: FinanceAccountRow | null;
  todayISO: string;
  onSaved: () => Promise<void> | void;
}

const ACCOUNT_TYPE_OPTIONS: Array<{
  value: AccountType;
  label: string;
  defaultFund: AccountFundType;
}> = [
  { value: "bank", label: "Bank / Checking Account", defaultFund: "free" },
  { value: "cash", label: "Cash / Wallet", defaultFund: "free" },
  { value: "meal_voucher", label: "Meal Voucher (VR)", defaultFund: "restricted" },
  { value: "food_voucher", label: "Food Voucher (VA)", defaultFund: "restricted" },
  { value: "mobility", label: "Mobility Allowance", defaultFund: "restricted" },
  { value: "benefit_other", label: "Other Benefit", defaultFund: "restricted" },
  { value: "other", label: "Other Account", defaultFund: "free" },
];

export function AccountFormModal({
  open,
  onClose,
  account,
  todayISO,
  onSaved,
}: AccountFormModalProps) {
  const { toast } = useToast();
  const isEditing = Boolean(account);

  const [name, setName] = useState(account?.name ?? "");
  const [accountType, setAccountType] = useState<AccountType>(
    account?.account_type ?? "bank",
  );
  const [fundType, setFundType] = useState<AccountFundType>(
    account?.fund_type ?? "free",
  );
  const [hasInitialBalance, setHasInitialBalance] = useState(
    account?.initial_balance_cents !== null &&
      account?.initial_balance_cents !== undefined,
  );
  const [initialBalanceText, setInitialBalanceText] = useState(
    account?.initial_balance_cents !== null &&
      account?.initial_balance_cents !== undefined
      ? formatCentsForInput(account.initial_balance_cents)
      : "",
  );
  const [initialBalanceDate, setInitialBalanceDate] = useState(
    account?.initial_balance_date ?? todayISO,
  );
  const [isActive, setIsActive] = useState(account?.is_active ?? true);
  const [notes, setNotes] = useState(account?.notes ?? "");
  const [saving, setSaving] = useState(false);

  const handleAccountTypeChange = (nextType: AccountType) => {
    setAccountType(nextType);
    if (!isEditing) {
      const matched = ACCOUNT_TYPE_OPTIONS.find((o) => o.value === nextType);
      if (matched) setFundType(matched.defaultFund);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      toast({ variant: "error", title: "Account name is required" });
      return;
    }

    let initialBalanceCents: number | null = null;
    let resolvedDate: string | null = null;

    if (hasInitialBalance) {
      const parsed = parseCurrencyInputToCents(initialBalanceText);
      if (parsed === null) {
        toast({
          variant: "error",
          title: "Invalid initial balance",
          description: "Enter a valid BRL amount such as 1500,00.",
        });
        return;
      }
      initialBalanceCents = parsed;
      resolvedDate = initialBalanceDate;
    }

    setSaving(true);
    try {
      const url = account
        ? `/api/finance/accounts/${account.id}`
        : "/api/finance/accounts";
      const method = account ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          accountType,
          fundType,
          initialBalanceCents,
          initialBalanceDate: resolvedDate,
          isActive,
          notes: notes.trim() || null,
        }),
      });

      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to save account.");
      }

      toast({
        variant: "success",
        title: account ? "Account updated" : "Account created",
      });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not save account",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={account ? "Edit Account / Origin" : "New Account / Origin"}
      description="Separate free-use accounts from restricted benefits such as Meal or Food Vouchers."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Salary Bank Account, Meal Voucher (VR)"
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Account type"
            value={accountType}
            onChange={(e) =>
              handleAccountTypeChange(e.target.value as AccountType)
            }
          >
            {ACCOUNT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          <Select
            label="Fund nature"
            value={fundType}
            onChange={(e) => setFundType(e.target.value as AccountFundType)}
          >
            <option value="free">Free Funds (unrestricted)</option>
            <option value="restricted">Restricted Benefit (VR/VA/Mobility)</option>
          </Select>
        </div>

        <div className="rounded-md border border-[#242424] bg-[#0E0E0E] p-3.5 space-y-3">
          <label className="flex items-center gap-2 text-xs font-medium text-[#F5F5F5] cursor-pointer">
            <input
              type="checkbox"
              checked={hasInitialBalance}
              onChange={(e) => setHasInitialBalance(e.target.checked)}
              className="h-4 w-4 rounded border-[#363636] bg-[#121212]"
            />
            <span>Register initial balance reference</span>
          </label>
          <p className="text-xs text-[#8A8A93]">
            Without an initial balance, Knowledge Hub displays recorded net flow rather than a presumed total bank balance.
          </p>

          {hasInitialBalance ? (
            <div className="grid gap-3 sm:grid-cols-2 pt-1">
              <Input
                label="Initial balance (R$)"
                value={initialBalanceText}
                onChange={(e) => setInitialBalanceText(e.target.value)}
                placeholder="0,00"
              />
              <Input
                label="Reference date"
                type="date"
                required
                value={initialBalanceDate}
                onChange={(e) => setInitialBalanceDate(e.target.value)}
              />
            </div>
          ) : null}
        </div>

        <Textarea
          label="Notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional details about this origin..."
        />

        <label className="flex items-center gap-2 text-xs text-[#A1A1AA] cursor-pointer">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded border-[#363636] bg-[#121212]"
          />
          <span>Active origin</span>
        </label>

        <div className="flex items-center justify-end gap-2 border-t border-[#242424] pt-4">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {account ? "Save changes" : "Create account"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
