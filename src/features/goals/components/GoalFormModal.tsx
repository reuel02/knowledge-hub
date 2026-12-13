"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/hooks/useToast";
import { formatMonthLabel, getDaysInMonth } from "@/utils/dates";

export interface GoalFormModalProps {
  open: boolean;
  onClose: () => void;
  defaultYear: number;
  defaultMonth: number;
  editingGoal: {
    id: string;
    year: number;
    month: number;
    targetDays: number;
  } | null;
  onSaved: () => Promise<void> | void;
}

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, idx) => {
  const m = idx + 1;
  return {
    value: m,
    label: new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      month: "long",
    }).format(new Date(Date.UTC(2026, idx, 1))),
  };
});

function GoalModalForm({
  defaultYear,
  defaultMonth,
  editingGoal,
  onClose,
  onSaved,
}: Omit<GoalFormModalProps, "open">) {
  const { toast } = useToast();
  const initialYear = editingGoal?.year ?? defaultYear;
  const initialMonth = editingGoal?.month ?? defaultMonth;
  const initialTarget =
    editingGoal?.targetDays ??
    Math.min(20, getDaysInMonth(initialYear, initialMonth));

  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(initialMonth);
  const [targetDays, setTargetDays] = useState(initialTarget);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const maxDaysInSelectedMonth = getDaysInMonth(year, month);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (targetDays < 1 || targetDays > maxDaysInSelectedMonth) {
      setError(
        `Target study days must be between 1 and ${maxDaysInSelectedMonth} for ${formatMonthLabel(year, month)}.`,
      );
      return;
    }

    setSaving(true);
    try {
      const res = editingGoal
        ? await fetch(`/api/goals/${editingGoal.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ targetDays }),
          })
        : await fetch("/api/goals", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ year, month, targetDays }),
          });

      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(payload.error || "Failed to save monthly goal.");
      }

      toast({
        variant: "success",
        title: editingGoal ? "Monthly goal updated" : "Monthly goal saved",
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save monthly goal.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error ? (
        <div
          role="alert"
          className="rounded-md border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#EF4444]"
        >
          {error}
        </div>
      ) : null}

      {!editingGoal ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Month"
            value={month}
            onChange={(e) => {
              const nextMonth = Number(e.target.value);
              setMonth(nextMonth);
              const maxD = getDaysInMonth(year, nextMonth);
              if (targetDays > maxD) setTargetDays(maxD);
            }}
          >
            {MONTH_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          <Input
            label="Year"
            type="number"
            min={2000}
            max={2100}
            value={year}
            onChange={(e) => {
              const nextYear = Number(e.target.value) || defaultYear;
              setYear(nextYear);
              const maxD = getDaysInMonth(nextYear, month);
              if (targetDays > maxD) setTargetDays(maxD);
            }}
          />
        </div>
      ) : null}

      <Input
        label={`Target study days (1 – ${maxDaysInSelectedMonth})`}
        type="number"
        min={1}
        max={maxDaysInSelectedMonth}
        required
        value={targetDays}
        onChange={(e) => setTargetDays(Number(e.target.value))}
        hint={`${formatMonthLabel(year, month)} has ${maxDaysInSelectedMonth} calendar days.`}
      />

      <div className="flex items-center justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          {editingGoal ? "Update goal" : "Save goal"}
        </Button>
      </div>
    </form>
  );
}

export function GoalFormModal({
  open,
  onClose,
  defaultYear,
  defaultMonth,
  editingGoal,
  onSaved,
}: GoalFormModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        editingGoal
          ? `Edit goal · ${formatMonthLabel(editingGoal.year, editingGoal.month)}`
          : "Set monthly study goal"
      }
      description="Choose how many days you aim to study in the selected month. Each day with at least one completed task or flashcard review counts once."
    >
      {open ? (
        <GoalModalForm
          key={editingGoal?.id ?? "new"}
          defaultYear={defaultYear}
          defaultMonth={defaultMonth}
          editingGoal={editingGoal}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </Modal>
  );
}
