"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/hooks/useToast";
import { parseCurrencyInputToCents } from "../domain/money";
import type { FinanceAccountRow } from "../domain/types";

export interface TransferModalProps {
  open: boolean;
  onClose: () => void;
  accounts: FinanceAccountRow[];
  todayISO: string;
  onSaved: () => Promise<void> | void;
}

export function TransferModal({
  open,
  onClose,
  accounts,
  todayISO,
  onSaved,
}: TransferModalProps) {
  const { toast } = useToast();
  const activeAccounts = accounts.filter((a) => a.is_active);

  const [fromAccountId, setFromAccountId] = useState(
    activeAccounts[0]?.id ?? "",
  );
  const [toAccountId, setToAccountId] = useState(
    activeAccounts[1]?.id ?? activeAccounts[0]?.id ?? "",
  );
  const [amountText, setAmountText] = useState("");
  const [transferDate, setTransferDate] = useState(todayISO);
  const [description, setDescription] = useState("Internal account transfer");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const amountCents = parseCurrencyInputToCents(amountText);
    if (!amountCents || amountCents <= 0) {
      toast({ variant: "error", title: "Enter a valid positive BRL amount" });
      return;
    }
    if (fromAccountId === toAccountId) {
      toast({
        variant: "error",
        title: "Choose two different accounts",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/finance/transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromAccountId,
          toAccountId,
          amountCents,
          transferDate,
          description: description.trim() || "Internal transfer",
          notes: notes.trim() || null,
          idempotencyKey,
        }),
      });

      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to record transfer.");
      }

      toast({ variant: "success", title: "Transfer recorded" });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Transfer failed",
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
      title="Transfer Between Accounts"
      description="Moves balances between your own accounts without counting as new income or expense."
    >
      {activeAccounts.length < 2 ? (
        <p className="text-sm text-[#A1A1AA]">
          You need at least two active accounts to record an internal transfer.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="From account"
              value={fromAccountId}
              onChange={(e) => setFromAccountId(e.target.value)}
            >
              {activeAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </Select>

            <Select
              label="To account"
              value={toAccountId}
              onChange={(e) => setToAccountId(e.target.value)}
            >
              {activeAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Amount (R$)"
              required
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              placeholder="0,00"
            />
            <Input
              label="Transfer date"
              type="date"
              required
              value={transferDate}
              onChange={(e) => setTransferDate(e.target.value)}
            />
          </div>

          <Input
            label="Description"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <Textarea
            label="Notes (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="flex items-center justify-end gap-2 border-t border-[#242424] pt-4">
            <Button variant="ghost" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Record transfer
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
