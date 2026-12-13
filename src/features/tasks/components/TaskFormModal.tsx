"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/hooks/useToast";
import type { RecurrenceType, TaskRow } from "@/types/database";
import { cn } from "@/utils/cn";
import { getDayOfWeek } from "@/utils/dates";

const WEEKDAY_BUTTONS = [
  { value: 0, label: "Sun" },
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
];

export interface TaskFormModalProps {
  open: boolean;
  onClose: () => void;
  defaultStartDate: string;
  editingTask: TaskRow | null;
  onSaved: () => Promise<void> | void;
}

function TaskModalForm({
  defaultStartDate,
  editingTask,
  onClose,
  onSaved,
}: Omit<TaskFormModalProps, "open">) {
  const { toast } = useToast();

  const [title, setTitle] = useState(editingTask?.title ?? "");
  const [notes, setNotes] = useState(editingTask?.notes ?? "");
  const [recurrenceType, setRecurrenceType] = useState<RecurrenceType>(
    editingTask?.recurrence_type ?? "none",
  );
  const [interval, setInterval] = useState(
    editingTask?.recurrence_config?.interval ?? 1,
  );
  const [customUnit, setCustomUnit] = useState<"day" | "week" | "month" | "year">(
    editingTask?.recurrence_config?.unit ?? "day",
  );
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>(
    editingTask
      ? editingTask.recurrence_config?.daysOfWeek ?? []
      : [getDayOfWeek(defaultStartDate)],
  );
  const [startDate, setStartDate] = useState(
    editingTask?.start_date ?? defaultStartDate,
  );
  const [endDate, setEndDate] = useState(editingTask?.end_date ?? "");
  const [isActive, setIsActive] = useState(editingTask?.is_active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const toggleDay = (day: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(day)
        ? prev.filter((d) => d !== day)
        : [...prev, day].sort((a, b) => a - b),
    );
  };

  const applyWeekdayPreset = (days: number[]) => {
    setRecurrenceType("weekly");
    setInterval(1);
    setDaysOfWeek(days);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError("Task title is required.");
      return;
    }

    if (endDate && endDate < startDate) {
      setError("End date must be on or after the start date.");
      return;
    }

    const cleanInterval = Math.max(1, Math.min(365, Math.floor(interval) || 1));
    const recurrenceConfig =
      recurrenceType === "none"
        ? {}
        : recurrenceType === "weekly"
          ? {
              interval: cleanInterval,
              daysOfWeek:
                daysOfWeek.length > 0 ? daysOfWeek : [getDayOfWeek(startDate)],
            }
          : recurrenceType === "custom"
            ? {
                interval: cleanInterval,
                unit: customUnit,
                daysOfWeek:
                  customUnit === "week"
                    ? daysOfWeek.length > 0
                      ? daysOfWeek
                      : [getDayOfWeek(startDate)]
                    : undefined,
              }
            : { interval: 1 };

    setSaving(true);
    try {
      const endpoint = editingTask
        ? `/api/tasks/${editingTask.id}`
        : "/api/tasks";
      const method = editingTask ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          notes: notes.trim() || null,
          recurrenceType,
          recurrenceConfig,
          startDate,
          endDate: recurrenceType === "none" ? null : endDate || null,
          isActive,
        }),
      });

      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(payload.error || "Failed to save task.");
      }

      toast({
        variant: "success",
        title: editingTask ? "Task updated" : "Task created",
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save task.");
    } finally {
      setSaving(false);
    }
  };

  const showWeekdayPicker =
    recurrenceType === "weekly" ||
    (recurrenceType === "custom" && customUnit === "week");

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

      <Input
        label="Title"
        required
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="e.g., Practice English Speaking, Complete grammar notes"
      />

      <Textarea
        label="Notes / Observation (optional)"
        rows={3}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="e.g., Practice spontaneous conversations for 20 minutes."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label={recurrenceType === "none" ? "Execution date" : "Start date"}
          type="date"
          required
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
        />

        <Select
          label="Recurrence"
          value={recurrenceType}
          onChange={(e) => {
            const next = e.target.value as RecurrenceType;
            setRecurrenceType(next);
            if (next === "weekly" && daysOfWeek.length === 0) {
              setDaysOfWeek([getDayOfWeek(startDate)]);
            }
          }}
        >
          <option value="none">One-off (No repeat)</option>
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
          <option value="yearly">Yearly</option>
          <option value="custom">Custom</option>
        </Select>
      </div>

      {recurrenceType === "weekly" || recurrenceType === "custom" ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#737373]">Quick presets:</span>
          <button
            type="button"
            onClick={() => applyWeekdayPreset([1, 2, 3, 4, 5])}
            className="rounded border border-[#252525] bg-[#161616] px-2 py-0.5 text-[11px] text-[#A3A3A3] hover:text-[#F5F5F5] cursor-pointer"
          >
            Mon – Fri
          </button>
          <button
            type="button"
            onClick={() => applyWeekdayPreset([1, 3])}
            className="rounded border border-[#252525] bg-[#161616] px-2 py-0.5 text-[11px] text-[#A3A3A3] hover:text-[#F5F5F5] cursor-pointer"
          >
            Mon &amp; Wed
          </button>
          <button
            type="button"
            onClick={() => {
              setRecurrenceType("custom");
              setCustomUnit("day");
              setInterval(2);
            }}
            className="rounded border border-[#252525] bg-[#161616] px-2 py-0.5 text-[11px] text-[#A3A3A3] hover:text-[#F5F5F5] cursor-pointer"
          >
            Every 2 days
          </button>
        </div>
      ) : null}

      {recurrenceType === "custom" ? (
        <div className="grid gap-3 rounded-md border border-[#252525] bg-[#090909] p-3 sm:grid-cols-2">
          <Input
            label="Repeat every"
            type="number"
            min={1}
            max={365}
            value={interval}
            onChange={(e) => setInterval(Number(e.target.value) || 1)}
          />
          <Select
            label="Interval unit"
            value={customUnit}
            onChange={(e) =>
              setCustomUnit(
                e.target.value as "day" | "week" | "month" | "year",
              )
            }
          >
            <option value="day">Day(s)</option>
            <option value="week">Week(s)</option>
            <option value="month">Month(s)</option>
            <option value="year">Year(s)</option>
          </Select>
        </div>
      ) : null}

      {showWeekdayPicker ? (
        <div className="space-y-1.5">
          <span className="text-xs font-medium tracking-wide text-[#A3A3A3]">
            Days of the week
          </span>
          <div className="grid grid-cols-7 gap-1.5">
            {WEEKDAY_BUTTONS.map((btn) => {
              const selected = daysOfWeek.includes(btn.value);
              return (
                <button
                  key={btn.value}
                  type="button"
                  onClick={() => toggleDay(btn.value)}
                  className={cn(
                    "h-8 rounded border text-xs font-medium transition-colors cursor-pointer",
                    selected
                      ? "border-[#FFFFFF] bg-[#FFFFFF] text-[#090909]"
                      : "border-[#252525] bg-[#101010] text-[#A3A3A3] hover:text-[#F5F5F5]",
                  )}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {recurrenceType !== "none" ? (
        <Input
          label="End date (optional)"
          type="date"
          value={endDate}
          min={startDate}
          onChange={(e) => setEndDate(e.target.value)}
          hint="Leave blank for an ongoing recurring routine."
        />
      ) : null}

      <label className="flex items-center gap-2.5 pt-1 text-sm text-[#F5F5F5] cursor-pointer">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(e) => setIsActive(e.target.checked)}
          className="h-4 w-4 rounded border-[#363636] bg-[#101010] accent-white"
        />
        <span>Active task</span>
      </label>

      <div className="flex items-center justify-end gap-2 border-t border-[#252525] pt-4">
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          {editingTask ? "Save changes" : "Create task"}
        </Button>
      </div>
    </form>
  );
}

export function TaskFormModal({
  open,
  onClose,
  defaultStartDate,
  editingTask,
  onSaved,
}: TaskFormModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingTask ? "Edit task" : "Create study task"}
      description="Create a one-off study task or configure a recurring study habit."
      maxWidthClass="max-w-xl"
    >
      {open ? (
        <TaskModalForm
          key={editingTask?.id ?? "new"}
          defaultStartDate={defaultStartDate}
          editingTask={editingTask}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </Modal>
  );
}
