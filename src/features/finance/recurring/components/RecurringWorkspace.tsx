"use client";

import React, { useCallback, useState } from "react";
import {
  Ban,
  CheckCircle2,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/utils/cn";
import { MoneyDisplay } from "../../components/MoneyDisplay";
import { MonthSelectorBar } from "../../components/MonthSelectorBar";
import { formatFinanceDate } from "../../domain/dates";
import {
  formatCentsForInput,
  formatCurrencyBRL,
  parseCurrencyInputToCents,
} from "../../domain/money";
import type {
  FinanceAccountRow,
  FinanceCategoryRow,
  FinanceNature,
  FinanceRecurringRuleRow,
  FinanceTransactionView,
  PaymentMethod,
  RecurringFrequency,
} from "../../domain/types";
import type { RecurringWorkspaceData } from "../../services/recurring.service";

export function RecurringWorkspace({
  initialData,
  currentMonthKey,
}: {
  initialData: RecurringWorkspaceData;
  currentMonthKey: string;
}) {
  const { toast } = useToast();
  const [data, setData] = useState<RecurringWorkspaceData>(initialData);
  const [loading, setLoading] = useState(false);

  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] =
    useState<FinanceRecurringRuleRow | null>(null);
  const [deleteRuleTarget, setDeleteRuleTarget] =
    useState<FinanceRecurringRuleRow | null>(null);
  const [deletingRule, setDeletingRule] = useState(false);

  const [settleTarget, setSettleTarget] =
    useState<FinanceTransactionView | null>(null);
  const [editOccurrenceTarget, setEditOccurrenceTarget] =
    useState<FinanceTransactionView | null>(null);

  const fetchMonth = useCallback(
    async (monthKey: string) => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/finance/recurring?month=${encodeURIComponent(monthKey)}`,
        );
        if (!res.ok) throw new Error("Failed to load recurring schedules.");
        const next = (await res.json()) as RecurringWorkspaceData;
        setData(next);
      } catch (err) {
        toast({
          variant: "error",
          title: "Could not load recurring items",
          description: err instanceof Error ? err.message : undefined,
        });
      } finally {
        setLoading(false);
      }
    },
    [toast],
  );

  const refresh = useCallback(
    () => fetchMonth(data.monthKey),
    [data.monthKey, fetchMonth],
  );

  const handleToggleActive = async (rule: FinanceRecurringRuleRow) => {
    try {
      const res = await fetch(`/api/finance/recurring/${rule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isActive: !rule.is_active,
          scope: "new_only",
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to update rule status.");
      }
      toast({
        variant: "success",
        title: rule.is_active ? "Rule paused" : "Rule resumed",
        description: "Historical occurrences remain preserved.",
      });
      await refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not update rule",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleDeleteRule = async () => {
    if (!deleteRuleTarget) return;
    setDeletingRule(true);
    try {
      const res = await fetch(`/api/finance/recurring/${deleteRuleTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to delete recurring rule.");
      }
      toast({
        variant: "success",
        title: "Recurring rule deleted",
        description: "Past occurrences remain in your transaction history.",
      });
      setDeleteRuleTarget(null);
      await refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Delete failed",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeletingRule(false);
    }
  };

  const handleUndoSettle = async (occ: FinanceTransactionView) => {
    try {
      const res = await fetch(`/api/finance/transactions/${occ.id}/undo`, {
        method: "POST",
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to undo confirmation.");
      }
      toast({ variant: "success", title: "Confirmation undone" });
      await refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not undo confirmation",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleCancelOccurrence = async (occ: FinanceTransactionView) => {
    try {
      const res = await fetch(`/api/finance/transactions/${occ.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: "Skipped occurrence for this month",
          createRefund: false,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to cancel occurrence.");
      }
      toast({ variant: "success", title: "Occurrence cancelled for this month" });
      await refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not cancel occurrence",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const categoryById = new Map(data.categories.map((c) => [c.id, c]));
  const accountById = new Map(data.accounts.map((a) => [a.id, a]));

  const incomeOccurrences = data.occurrences.filter((o) => o.nature === "income");
  const expenseOccurrences = data.occurrences.filter((o) => o.nature === "expense");

  const renderOccurrenceList = (
    title: string,
    items: FinanceTransactionView[],
  ) => (
    <section className="rounded-lg border border-[#242424] bg-[#121212]">
      <div className="flex items-center justify-between border-b border-[#242424] px-5 py-4">
        <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
          {title}
        </h2>
        <Badge variant="neutral">{items.length}</Badge>
      </div>
      {items.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#8A8A93]">
          No generated occurrences for this month.
        </div>
      ) : (
        <div className="divide-y divide-[#242424]">
          {items.map((occ) => {
            const isSettled = occ.status === "settled";
            const isCancelled = occ.status === "cancelled";

            return (
              <div
                key={occ.id}
                className={cn(
                  "flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#181818] sm:flex-row sm:items-center sm:justify-between",
                  isCancelled && "opacity-60",
                )}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-[#F5F5F5]">
                      {occ.description}
                    </span>
                    {occ.derivedStatus === "settled" ? (
                      <Badge variant="success">Settled</Badge>
                    ) : occ.derivedStatus === "overdue" ? (
                      <Badge variant="danger">Overdue</Badge>
                    ) : occ.derivedStatus === "cancelled" ? (
                      <Badge variant="neutral">Cancelled</Badge>
                    ) : (
                      <Badge variant="warning">Pending</Badge>
                    )}
                    {occ.is_overridden ? (
                      <Badge variant="outline">Modified</Badge>
                    ) : null}
                  </div>
                  <p className="text-xs text-[#8A8A93]">
                    {occ.categoryName ?? "Category"} · {occ.accountName} · Due{" "}
                    <span className="font-mono">
                      {formatFinanceDate(occ.due_date ?? occ.transaction_date)}
                    </span>
                    {occ.settlement_date ? (
                      <>
                        {" "}
                        · Settled{" "}
                        <span className="font-mono text-[#4ADE80]">
                          {formatFinanceDate(occ.settlement_date)}
                        </span>
                      </>
                    ) : null}
                  </p>
                  {occ.expected_amount_cents &&
                  occ.expected_amount_cents !== occ.amount_cents ? (
                    <p className="font-mono text-xs text-[#8A8A93]">
                      Expected {formatCurrencyBRL(occ.expected_amount_cents)} → Actual{" "}
                      {formatCurrencyBRL(occ.amount_cents)}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                  <MoneyDisplay
                    cents={
                      occ.nature === "income"
                        ? occ.amount_cents
                        : -occ.amount_cents
                    }
                    tone={occ.nature === "income" ? "income" : "expense"}
                    showSign
                    showIcon
                    className="text-sm font-semibold"
                  />

                  {!isCancelled ? (
                    <div className="flex items-center gap-1">
                      {!isSettled ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setSettleTarget(occ)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#4ADE80]" />
                          <span>Confirm</span>
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleUndoSettle(occ)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Undo</span>
                        </Button>
                      )}

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditOccurrenceTarget(occ)}
                        title="Edit this occurrence only"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>

                      {!isSettled ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleCancelOccurrence(occ)}
                          title="Skip this month's occurrence"
                        >
                          <Ban className="h-3.5 w-3.5 text-[#F87171]" />
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title="Recurring Income & Bills"
        description="Separate templates from monthly occurrences. Occurrences are never auto-marked paid and always preserve settled history."
        actions={
          <>
            <MonthSelectorBar
              monthKey={data.monthKey}
              currentMonthKey={currentMonthKey}
              onChangeMonth={fetchMonth}
              disabled={loading}
            />
            <Button
              variant="primary"
              onClick={() => {
                setEditingRule(null);
                setRuleModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              <span>New recurring rule</span>
            </Button>
          </>
        }
      />

      {data.rules.length === 0 && data.occurrences.length === 0 ? (
        <EmptyState
          icon={<Repeat className="h-5 w-5" />}
          title="No recurring rules yet"
          description="Set up templates for salary, benefits (VR/VA), rent, internet, or subscriptions. Occurrences generate idempotently per month."
          action={
            <Button
              variant="primary"
              onClick={() => {
                setEditingRule(null);
                setRuleModalOpen(true);
              }}
            >
              Create first recurring rule
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            {renderOccurrenceList(
              `Expected Income · ${data.monthKey}`,
              incomeOccurrences,
            )}
            {renderOccurrenceList(
              `Expected Bills & Fixed Expenses · ${data.monthKey}`,
              expenseOccurrences,
            )}
          </div>

          <section className="rounded-lg border border-[#242424] bg-[#121212]">
            <div className="flex items-center justify-between border-b border-[#242424] px-5 py-4">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
                  Recurring Templates
                </h2>
                <p className="mt-0.5 text-xs text-[#8A8A93]">
                  Editing a template lets you choose whether to update future unsettled occurrences or only newly generated months.
                </p>
              </div>
              <Badge variant="neutral">{data.rules.length}</Badge>
            </div>

            <div className="divide-y divide-[#242424]">
              {data.rules.map((rule) => {
                const cat = categoryById.get(rule.category_id);
                const acc = accountById.get(rule.account_id);

                return (
                  <div
                    key={rule.id}
                    className={cn(
                      "flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#181818] sm:flex-row sm:items-center sm:justify-between",
                      !rule.is_active && "opacity-65",
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-[#F5F5F5]">
                          {rule.description}
                        </span>
                        <Badge
                          variant={rule.is_active ? "success" : "neutral"}
                        >
                          {rule.is_active ? "Active" : "Paused"}
                        </Badge>
                        <Badge variant="outline">{rule.frequency}</Badge>
                        {rule.day_of_month ? (
                          <Badge variant="neutral">
                            Day {rule.day_of_month}
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-[#8A8A93]">
                        {cat?.name ?? "Category"} · {acc?.name ?? "Account"} · Start{" "}
                        <span className="font-mono">
                          {formatFinanceDate(rule.start_date)}
                        </span>
                        {rule.end_date ? (
                          <>
                            {" "}
                            · End{" "}
                            <span className="font-mono">
                              {formatFinanceDate(rule.end_date)}
                            </span>
                          </>
                        ) : null}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                      <MoneyDisplay
                        cents={
                          rule.nature === "income"
                            ? rule.amount_cents
                            : -rule.amount_cents
                        }
                        tone={rule.nature === "income" ? "income" : "expense"}
                        showSign
                        className="text-sm font-semibold"
                      />

                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleToggleActive(rule)}
                          title={rule.is_active ? "Pause rule" : "Resume rule"}
                        >
                          {rule.is_active ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingRule(rule);
                            setRuleModalOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteRuleTarget(rule)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-[#F87171]" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {ruleModalOpen ? (
        <RecurringRuleFormModal
          key={editingRule?.id ?? "new-rule"}
          open={ruleModalOpen}
          rule={editingRule}
          accounts={data.accounts}
          categories={data.categories}
          todayISO={data.todayISO}
          currentMonthKey={data.monthKey}
          onClose={() => {
            setRuleModalOpen(false);
            setEditingRule(null);
          }}
          onSaved={refresh}
        />
      ) : null}

      {settleTarget ? (
        <ConfirmOccurrenceModal
          key={settleTarget.id}
          occ={settleTarget}
          todayISO={data.todayISO}
          onClose={() => setSettleTarget(null)}
          onSaved={refresh}
        />
      ) : null}

      {editOccurrenceTarget ? (
        <EditOccurrenceModal
          key={editOccurrenceTarget.id}
          occ={editOccurrenceTarget}
          onClose={() => setEditOccurrenceTarget(null)}
          onSaved={refresh}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteRuleTarget)}
        onClose={() => setDeleteRuleTarget(null)}
        onConfirm={handleDeleteRule}
        title={`Delete recurring rule "${deleteRuleTarget?.description ?? ""}"?`}
        description="Deleting this rule stops future generation while preserving all existing historical occurrences."
        confirmLabel="Delete rule"
        loading={deletingRule}
      />
    </div>
  );
}

function RecurringRuleFormModal({
  open,
  onClose,
  rule,
  accounts,
  categories,
  todayISO,
  currentMonthKey,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  rule: FinanceRecurringRuleRow | null;
  accounts: FinanceAccountRow[];
  categories: FinanceCategoryRow[];
  todayISO: string;
  currentMonthKey: string;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const isEditing = Boolean(rule);

  const [nature, setNature] = useState<FinanceNature>(rule?.nature ?? "expense");
  const [description, setDescription] = useState(rule?.description ?? "");
  const [amountText, setAmountText] = useState(
    rule ? formatCentsForInput(rule.amount_cents) : "",
  );
  const [accountId, setAccountId] = useState(
    rule?.account_id ?? accounts.find((a) => a.is_active)?.id ?? "",
  );

  const natureCategories = categories.filter(
    (c) => c.nature === nature && (!c.is_archived || c.id === rule?.category_id),
  );
  const [categoryId, setCategoryId] = useState(
    rule?.category_id ?? natureCategories[0]?.id ?? "",
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    rule?.payment_method ?? "pix",
  );
  const [frequency, setFrequency] = useState<RecurringFrequency>(
    rule?.frequency ?? "monthly",
  );
  const [dayOfMonth, setDayOfMonth] = useState(
    rule?.day_of_month ? String(rule.day_of_month) : todayISO.slice(8, 10),
  );
  const [startDate, setStartDate] = useState(rule?.start_date ?? todayISO);
  const [endDate, setEndDate] = useState(rule?.end_date ?? "");
  const [isActive, setIsActive] = useState(rule?.is_active ?? true);
  const [scope, setScope] = useState<"future_unsettled" | "new_only">(
    "future_unsettled",
  );
  const [notes, setNotes] = useState(rule?.notes ?? "");
  const [saving, setSaving] = useState(false);

  const handleNatureChange = (nextNature: FinanceNature) => {
    setNature(nextNature);
    const matching = categories.filter(
      (c) => c.nature === nextNature && !c.is_archived,
    );
    setCategoryId(matching[0]?.id ?? "");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseCurrencyInputToCents(amountText);
    if (!amountCents || amountCents <= 0) {
      toast({ variant: "error", title: "Enter a valid positive BRL amount" });
      return;
    }

    const parsedDay = dayOfMonth.trim() ? Number.parseInt(dayOfMonth, 10) : null;
    if (
      parsedDay !== null &&
      (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > 31)
    ) {
      toast({ variant: "error", title: "Day of month must be 1 to 31" });
      return;
    }

    setSaving(true);
    try {
      const url = rule
        ? `/api/finance/recurring/${rule.id}`
        : "/api/finance/recurring";
      const method = rule ? "PATCH" : "POST";

      const payload = {
        nature,
        description: description.trim(),
        categoryId,
        accountId,
        amountCents,
        paymentMethod,
        frequency,
        dayOfMonth: parsedDay,
        startDate,
        endDate: endDate.trim() || null,
        isActive,
        notes: notes.trim() || null,
        ...(rule
          ? { scope, effectiveMonth: currentMonthKey }
          : {}),
      };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to save recurring rule.");
      }

      toast({
        variant: "success",
        title: rule ? "Recurring rule updated" : "Recurring rule created",
      });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not save rule",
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
      title={rule ? "Edit Recurring Rule" : "New Recurring Rule"}
      description="Occurrences clamp day 29–31 automatically in shorter months like February."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Nature"
            value={nature}
            onChange={(e) => handleNatureChange(e.target.value as FinanceNature)}
          >
            <option value="expense">Fixed Expense</option>
            <option value="income">Fixed Income / Benefit</option>
          </Select>

          <Select
            label="Frequency"
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
          >
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
            <option value="weekly">Weekly</option>
            <option value="one_off">One-off scheduled</option>
          </Select>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              label="Description"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Salary, VR Credit, Rent, Fiber Internet"
            />
          </div>
          <Input
            label="Expected amount (R$)"
            required
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            placeholder="0,00"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Select
            label="Category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            {natureCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>

          <Select
            label="Account / Origin"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>

          <Select
            label="Payment method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
          >
            <option value="bank_transfer">Bank Transfer</option>
            <option value="pix">Pix</option>
            <option value="debit">Debit Card</option>
            <option value="benefit">Benefit Voucher</option>
            <option value="boleto">Boleto</option>
            <option value="cash">Cash</option>
            <option value="other">Other</option>
          </Select>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            label="Day of month (1–31)"
            type="number"
            min={1}
            max={31}
            value={dayOfMonth}
            onChange={(e) => setDayOfMonth(e.target.value)}
          />
          <Input
            label="Start date"
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <Input
            label="End date (optional)"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>

        {isEditing ? (
          <div className="space-y-2 rounded-md border border-[#242424] bg-[#0E0E0E] p-3">
            <span className="block text-xs font-medium text-[#F5F5F5]">
              Update scope (never modifies already-settled history)
            </span>
            <label className="flex items-start gap-2 text-xs text-[#A1A1AA] cursor-pointer">
              <input
                type="radio"
                name="recurring-scope"
                checked={scope === "future_unsettled"}
                onChange={() => setScope("future_unsettled")}
                className="mt-0.5"
              />
              <span>
                Update pending non-overridden occurrences from {currentMonthKey} onward
              </span>
            </label>
            <label className="flex items-start gap-2 text-xs text-[#A1A1AA] cursor-pointer">
              <input
                type="radio"
                name="recurring-scope"
                checked={scope === "new_only"}
                onChange={() => setScope("new_only")}
                className="mt-0.5"
              />
              <span>
                Keep existing occurrences unchanged; apply only to newly generated months
              </span>
            </label>
          </div>
        ) : null}

        <Textarea
          label="Notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <label className="flex items-center gap-2 text-xs text-[#A1A1AA] cursor-pointer">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded border-[#363636] bg-[#121212]"
          />
          <span>Rule active</span>
        </label>

        <div className="flex items-center justify-end gap-2 border-t border-[#242424] pt-4">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {rule ? "Save rule" : "Create rule"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ConfirmOccurrenceModal({
  occ,
  todayISO,
  onClose,
  onSaved,
}: {
  occ: FinanceTransactionView;
  todayISO: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [amountText, setAmountText] = useState(
    formatCentsForInput(occ.amount_cents),
  );
  const [settlementDate, setSettlementDate] = useState(todayISO);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseCurrencyInputToCents(amountText);
    if (!amountCents || amountCents <= 0) {
      toast({ variant: "error", title: "Enter a valid positive BRL amount" });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/finance/transactions/${occ.id}/settle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountCents, settlementDate }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to confirm occurrence.");
      }
      toast({ variant: "success", title: "Occurrence confirmed in Cash" });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Confirmation failed",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Confirm ${occ.nature === "income" ? "Receipt" : "Payment"}`}
      description={`${occ.description} · Expected ${formatCurrencyBRL(occ.expected_amount_cents ?? occ.amount_cents)}`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Actual amount (R$)"
          required
          value={amountText}
          onChange={(e) => setAmountText(e.target.value)}
        />
        <Input
          label="Actual settlement date"
          type="date"
          required
          value={settlementDate}
          onChange={(e) => setSettlementDate(e.target.value)}
        />
        <div className="flex items-center justify-end gap-2 border-t border-[#242424] pt-4">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Confirm
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function EditOccurrenceModal({
  occ,
  onClose,
  onSaved,
}: {
  occ: FinanceTransactionView;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [description, setDescription] = useState(occ.description);
  const [amountText, setAmountText] = useState(
    formatCentsForInput(occ.amount_cents),
  );
  const [dueDate, setDueDate] = useState(occ.due_date ?? occ.transaction_date);
  const [notes, setNotes] = useState(occ.notes ?? "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseCurrencyInputToCents(amountText);
    if (!amountCents || amountCents <= 0) {
      toast({ variant: "error", title: "Enter a valid positive BRL amount" });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/finance/transactions/${occ.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: description.trim(),
          amountCents,
          dueDate,
          notes: notes.trim() || null,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to update occurrence.");
      }
      toast({
        variant: "success",
        title: "Single occurrence updated",
        description: "Other months and the template rule were not changed.",
      });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Update failed",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit This Occurrence Only"
      description="Overrides only this single month without modifying the recurring rule or other months."
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Description"
          required
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Amount (R$)"
            required
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
          />
          <Input
            label="Due / expected date"
            type="date"
            required
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </div>
        <Textarea
          label="Notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        <div className="flex items-center justify-end gap-2 border-t border-[#242424] pt-4">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Save occurrence
          </Button>
        </div>
      </form>
    </Modal>
  );
}
