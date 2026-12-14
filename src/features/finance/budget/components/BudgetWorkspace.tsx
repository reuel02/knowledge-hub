"use client";

import React, { useCallback, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  Copy,
  Lock,
  Pencil,
  PieChart,
  Plus,
  Settings2,
  Target,
  Trash2,
  Unlock,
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
  bpsToPercent,
  computePercentageTargetCents,
  formatBpsPercent,
  formatCentsForInput,
  formatCurrencyBRL,
  parseCurrencyInputToCents,
  percentToBps,
} from "../../domain/money";
import type {
  BudgetBaseMode,
  BudgetGroupType,
  ContributionDirection,
  FinanceAccountRow,
  FinanceCategoryRow,
  FinanceContributionRow,
  FinanceGoalTrackingMode,
  FinanceGoalType,
  GoalProgressView,
} from "../../domain/types";
import type { BudgetWorkspaceData } from "../../services/budget.service";

export function BudgetWorkspace({
  initialData,
  currentMonthKey,
}: {
  initialData: BudgetWorkspaceData;
  currentMonthKey: string;
}) {
  const { toast } = useToast();
  const [data, setData] = useState<BudgetWorkspaceData>(initialData);
  const [loading, setLoading] = useState(false);

  const [configOpen, setConfigOpen] = useState(false);
  const [contribModalState, setContribModalState] = useState<{
    direction: ContributionDirection;
    budgetGroupId?: string;
    goalId?: string;
    relatedContributionId?: string;
    defaultDescription?: string;
    defaultAmountCents?: number;
  } | null>(null);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<GoalProgressView | null>(null);
  const [deleteGoalTarget, setDeleteGoalTarget] =
    useState<GoalProgressView | null>(null);
  const [deletingGoal, setDeletingGoal] = useState(false);
  const [manualProgressTarget, setManualProgressTarget] =
    useState<GoalProgressView | null>(null);

  const fetchMonth = useCallback(
    async (monthKey: string) => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/finance/budget?month=${encodeURIComponent(monthKey)}`,
        );
        if (!res.ok) throw new Error("Failed to load budget.");
        const next = (await res.json()) as BudgetWorkspaceData;
        setData(next);
      } catch (err) {
        toast({
          variant: "error",
          title: "Could not load budget",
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

  const handleCopyPreviousBudget = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/finance/budget", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "copy_previous",
          targetMonthKey: data.monthKey,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Could not copy previous budget.");
      }
      toast({
        variant: "success",
        title: "Budget configuration copied from previous month",
        description: "Only percentages and category mappings were copied.",
      });
      await refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Copy failed",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSnapshot = async () => {
    try {
      const res = await fetch("/api/finance/budget", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_snapshot",
          monthKey: data.monthKey,
          close: !data.budgetView.isClosedSnapshot,
          snapshotBaseCents: data.budgetView.effectiveBaseCents,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Could not update snapshot lock.");
      }
      toast({
        variant: "success",
        title: data.budgetView.isClosedSnapshot
          ? "Month budget unlocked"
          : "Month snapshot locked",
      });
      await refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Snapshot update failed",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleCancelContribution = async (contrib: FinanceContributionRow) => {
    try {
      const res = await fetch(`/api/finance/contributions/${contrib.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Could not cancel contribution.");
      }
      toast({ variant: "success", title: "Contribution cancelled" });
      await refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Cancel failed",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleDeleteGoal = async () => {
    if (!deleteGoalTarget) return;
    setDeletingGoal(true);
    try {
      const res = await fetch(`/api/finance/goals/${deleteGoalTarget.goal.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to delete goal.");
      }
      toast({ variant: "success", title: "Goal deleted" });
      setDeleteGoalTarget(null);
      await refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not delete goal",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeletingGoal(false);
    }
  };

  const handleCopyGoalsToNext = async () => {
    try {
      const res = await fetch("/api/finance/goals/copy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceMonthKey: data.monthKey }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to copy goals.");
      }
      const result = (await res.json()) as {
        copiedCount: number;
        targetMonthKey: string;
      };
      toast({
        variant: "success",
        title: `${result.copiedCount} goal(s) copied to ${result.targetMonthKey}`,
      });
    } catch (err) {
      toast({
        variant: "error",
        title: "Copy failed",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const { budgetView } = data;
  const expenseSlices = budgetView.slices.filter(
    (s) => s.group.group_type === "expense_limit",
  );
  const allocationSlices = budgetView.slices.filter(
    (s) => s.group.group_type === "allocation",
  );

  const baseModeLabel = (mode: BudgetBaseMode) => {
    switch (mode) {
      case "received_free_income":
        return "Received Free Income (Cash)";
      case "manual":
        return "Manual Base Amount";
      default:
        return "Planned Free Income (Accrual)";
    }
  };

  const accountById = new Map(data.freeAccounts.map((a) => [a.id, a]));
  const groupById = new Map(budgetView.slices.map((s) => [s.group.id, s.group]));

  return (
    <div className="space-y-8">
      <PageHeader
        title="Budget & Goals"
        description="Percentage-based monthly allocation built from free income (excluding restricted benefits), plus reserve contributions and independent monthly goals."
        actions={
          <>
            <MonthSelectorBar
              monthKey={data.monthKey}
              currentMonthKey={currentMonthKey}
              onChangeMonth={fetchMonth}
              disabled={loading}
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={handleCopyPreviousBudget}
              disabled={loading}
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copy previous budget</span>
            </Button>
            <Button
              variant="primary"
              onClick={() => setConfigOpen(true)}
            >
              <Settings2 className="h-4 w-4" />
              <span>Configure budget</span>
            </Button>
          </>
        }
      />

      {/* Active Base & Summary Strip */}
      <section className="grid divide-y divide-[#242424] rounded-lg border border-[#242424] bg-[#121212] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#8A8A93]">Free Budget Base</span>
            {budgetView.budget ? (
              <button
                type="button"
                onClick={handleToggleSnapshot}
                className="inline-flex items-center gap-1 rounded border border-[#242424] bg-[#181818] px-2 py-0.5 text-[11px] text-[#A1A1AA] hover:text-[#F5F5F5] cursor-pointer"
                title={
                  budgetView.isClosedSnapshot
                    ? "Unlock snapshot to follow dynamic income"
                    : "Lock current base as closed-month snapshot"
                }
              >
                {budgetView.isClosedSnapshot ? (
                  <>
                    <Lock className="h-3 w-3" />
                    <span>Locked</span>
                  </>
                ) : (
                  <>
                    <Unlock className="h-3 w-3" />
                    <span>Dynamic</span>
                  </>
                )}
              </button>
            ) : null}
          </div>
          <MoneyDisplay
            cents={budgetView.effectiveBaseCents}
            className="mt-1.5 text-xl font-semibold"
          />
          <span className="mt-1 block text-[11px] text-[#8A8A93]">
            {baseModeLabel(budgetView.baseMode)}
          </span>
        </div>

        <div className="p-4">
          <span className="block text-xs text-[#8A8A93]">Allocated</span>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-xl font-semibold tabular-nums text-[#F5F5F5]">
              {formatBpsPercent(budgetView.totalAllocatedBps)}
            </span>
            <MoneyDisplay
              cents={budgetView.totalAllocatedCents}
              className="text-sm text-[#A1A1AA]"
            />
          </div>
          <span className="mt-1 block text-[11px] text-[#8A8A93]">
            {budgetView.slices.length} active slice(s)
          </span>
        </div>

        <div className="p-4">
          <span className="block text-xs text-[#8A8A93]">Unallocated</span>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-xl font-semibold tabular-nums text-[#A1A1AA]">
              {formatBpsPercent(budgetView.unallocatedBps)}
            </span>
            <MoneyDisplay
              cents={budgetView.unallocatedCents}
              className="text-sm text-[#8A8A93]"
            />
          </div>
          <span className="mt-1 block text-[11px] text-[#8A8A93]">
            Free margin not assigned to a slice
          </span>
        </div>

        <div className="p-4">
          <span className="block text-xs text-[#8A8A93]">
            Restricted Benefits (Excluded)
          </span>
          <MoneyDisplay
            cents={data.restrictedBenefitsPlannedCents}
            tone="income"
            className="mt-1.5 text-xl font-semibold"
          />
          <span className="mt-1 block text-[11px] text-[#8A8A93]">
            Received: {formatCurrencyBRL(data.restrictedBenefitsReceivedCents)} · Excluded from free base
          </span>
        </div>
      </section>

      {/* Budget Slices */}
      {budgetView.slices.length === 0 ? (
        <EmptyState
          icon={<PieChart className="h-5 w-5" />}
          title={`No budget slices configured for ${data.monthKey}`}
          description="Create custom percentage slices for fixed expenses, variable spending, leisure, or savings/investments (total up to 100%)."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button variant="primary" onClick={() => setConfigOpen(true)}>
                Configure monthly budget
              </Button>
              <Button variant="secondary" onClick={handleCopyPreviousBudget}>
                Copy previous month
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Expense Limits */}
          <section className="rounded-lg border border-[#242424] bg-[#121212]">
            <div className="flex items-center justify-between border-b border-[#242424] px-5 py-4">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
                  Spending Limit Slices
                </h2>
                <p className="mt-0.5 text-xs text-[#8A8A93]">
                  Each expense category belongs to at most one slice. Exceeding a limit flags a warning without blocking entry.
                </p>
              </div>
              <Badge variant="neutral">{expenseSlices.length}</Badge>
            </div>

            {expenseSlices.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#8A8A93]">
                No expense limit slices configured.
              </div>
            ) : (
              <div className="divide-y divide-[#242424]">
                {expenseSlices.map((slice) => (
                  <div key={slice.group.id} className="space-y-3 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#F5F5F5]">
                          {slice.group.name}
                        </span>
                        <Badge variant="outline">
                          {formatBpsPercent(slice.group.percentage_bps)}
                        </Badge>
                        {slice.isExceeded ? (
                          <Badge variant="danger">Exceeded</Badge>
                        ) : slice.consumedPercent >= 80 ? (
                          <Badge variant="warning">
                            {slice.consumedPercent}% used
                          </Badge>
                        ) : (
                          <Badge variant="neutral">
                            {slice.consumedPercent}% used
                          </Badge>
                        )}
                      </div>

                      <span className="font-mono text-sm font-semibold tabular-nums text-[#F5F5F5]">
                        {formatCurrencyBRL(slice.committedCents)}{" "}
                        <span className="text-xs font-normal text-[#8A8A93]">
                          / {formatCurrencyBRL(slice.targetCents)}
                        </span>
                      </span>
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#1C1C1C]">
                      <div
                        className={cn(
                          "h-full transition-all",
                          slice.isExceeded
                            ? "bg-[#EF4444]"
                            : slice.consumedPercent >= 80
                              ? "bg-[#F59E0B]"
                              : "bg-[#FFFFFF]",
                        )}
                        style={{
                          width: `${Math.min(slice.consumedPercent, 100)}%`,
                        }}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <span className="block text-[#8A8A93]">Paid (Cash)</span>
                        <MoneyDisplay cents={slice.paidCents} />
                      </div>
                      <div>
                        <span className="block text-[#8A8A93]">Available</span>
                        <MoneyDisplay
                          cents={slice.availableToSpendCents}
                          tone={
                            slice.availableToSpendCents < 0
                              ? "expense"
                              : "income"
                          }
                        />
                      </div>
                      <div>
                        <span className="block text-[#8A8A93]">Categories</span>
                        <span className="truncate block text-[#A1A1AA]">
                          {slice.linkedCategoryNames.length > 0
                            ? slice.linkedCategoryNames.join(", ")
                            : "None linked"}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Allocation / Reserve / Investment Slices */}
          <section className="rounded-lg border border-[#242424] bg-[#121212]">
            <div className="flex items-center justify-between border-b border-[#242424] px-5 py-4">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
                  Savings, Reserve & Investment Targets
                </h2>
                <p className="mt-0.5 text-xs text-[#8A8A93]">
                  Contributions move cash from free availability to reserves once, without counting as consumption expenses.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setContribModalState({ direction: "contribution" })
                }
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Contribution</span>
              </Button>
            </div>

            {allocationSlices.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#8A8A93]">
                No savings or reserve slices configured.
              </div>
            ) : (
              <div className="divide-y divide-[#242424]">
                {allocationSlices.map((slice) => (
                  <div key={slice.group.id} className="space-y-3 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#F5F5F5]">
                          {slice.group.name}
                        </span>
                        <Badge variant="outline">
                          {formatBpsPercent(slice.group.percentage_bps)}
                        </Badge>
                        {slice.isGoalReached ? (
                          <Badge variant="success">Goal reached</Badge>
                        ) : (
                          <Badge variant="info">
                            {slice.achievedPercent}% reached
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold tabular-nums text-[#F5F5F5]">
                          {formatCurrencyBRL(slice.contributedCents)}{" "}
                          <span className="text-xs font-normal text-[#8A8A93]">
                            / {formatCurrencyBRL(slice.targetCents)}
                          </span>
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setContribModalState({
                              direction: "contribution",
                              budgetGroupId: slice.group.id,
                              defaultDescription: `${slice.group.name} contribution`,
                            })
                          }
                        >
                          + Aporte
                        </Button>
                      </div>
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#1C1C1C]">
                      <div
                        className={cn(
                          "h-full transition-all",
                          slice.isGoalReached ? "bg-[#22C55E]" : "bg-[#FFFFFF]",
                        )}
                        style={{
                          width: `${Math.min(slice.achievedPercent, 100)}%`,
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs text-[#8A8A93]">
                      <span>
                        Remaining to target:{" "}
                        <strong className="font-mono text-[#F5F5F5]">
                          {formatCurrencyBRL(slice.remainingToGoalCents)}
                        </strong>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Unclassified Expenses Callout */}
      {budgetView.unclassifiedExpensesCents > 0 ? (
        <section className="rounded-lg border border-[#F59E0B]/35 bg-[#121212] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#FBBF24]">
                Unclassified Free Expenses ({formatCurrencyBRL(budgetView.unclassifiedExpensesCents)})
              </h2>
              <p className="mt-0.5 text-xs text-[#A1A1AA]">
                These categories have free-fund spending this month and are not yet assigned to a budget slice.
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setConfigOpen(true)}>
              Assign categories
            </Button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {budgetView.unclassifiedCategories.map((item) => (
              <Badge key={item.categoryId} variant="warning">
                {item.categoryName}: {formatCurrencyBRL(item.committedCents)}
              </Badge>
            ))}
          </div>
        </section>
      ) : null}

      {/* Monthly Independent Goals */}
      <section className="rounded-lg border border-[#242424] bg-[#121212]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242424] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
              Monthly Financial Goals · {data.monthKey}
            </h2>
            <p className="mt-0.5 text-xs text-[#8A8A93]">
              Independent targets for saving/investing or capping spending in a specific category.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {data.goals.length > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleCopyGoalsToNext}
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy to next month</span>
              </Button>
            ) : null}
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingGoal(null);
                setGoalModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New goal</span>
            </Button>
          </div>
        </div>

        {data.goals.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#8A8A93]">
            No monthly financial goals yet. Example: Save R$ 300 or Limit Meals out to R$ 200.
          </div>
        ) : (
          <div className="divide-y divide-[#242424]">
            {data.goals.map((item) => {
              const isSave = item.goal.goal_type === "save_or_invest";

              return (
                <div key={item.goal.id} className="space-y-3 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Target className="h-4 w-4 text-[#A1A1AA]" />
                      <span className="text-sm font-semibold text-[#F5F5F5]">
                        {item.goal.title}
                      </span>
                      <Badge variant={isSave ? "info" : "outline"}>
                        {isSave ? "Save / Invest" : "Spending limit"}
                      </Badge>
                      <Badge variant="neutral">
                        {item.goal.tracking_mode === "linked"
                          ? "Auto-linked"
                          : "Manual"}
                      </Badge>
                      {item.isExceeded ? (
                        <Badge variant="danger">Limit exceeded</Badge>
                      ) : isSave && item.isAchieved ? (
                        <Badge variant="success">Achieved</Badge>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold tabular-nums text-[#F5F5F5]">
                        {formatCurrencyBRL(item.currentAmountCents)}{" "}
                        <span className="text-xs font-normal text-[#8A8A93]">
                          / {formatCurrencyBRL(item.goal.target_amount_cents)}
                        </span>
                      </span>

                      {item.goal.tracking_mode === "manual" ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setManualProgressTarget(item)}
                        >
                          Update progress
                        </Button>
                      ) : isSave ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setContribModalState({
                              direction: "contribution",
                              goalId: item.goal.id,
                              budgetGroupId: item.goal.budget_group_id ?? undefined,
                              defaultDescription: item.goal.title,
                            })
                          }
                        >
                          + Record
                        </Button>
                      ) : null}

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditingGoal(item);
                          setGoalModalOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteGoalTarget(item)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[#F87171]" />
                      </Button>
                    </div>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#1C1C1C]">
                    <div
                      className={cn(
                        "h-full transition-all",
                        item.isExceeded
                          ? "bg-[#EF4444]"
                          : isSave && item.isAchieved
                            ? "bg-[#22C55E]"
                            : "bg-[#FFFFFF]",
                      )}
                      style={{ width: `${Math.min(item.percentage, 100)}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A8A93]">
                    <span>
                      {item.categoryName
                        ? `Category: ${item.categoryName}`
                        : item.budgetGroupName
                          ? `Slice: ${item.budgetGroupName}`
                          : "Direct goal tracking"}
                    </span>
                    <span className="font-mono">
                      {item.percentage}% · Remaining{" "}
                      {formatCurrencyBRL(item.remainingAmountCents)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Contributions & Withdrawals Ledger */}
      <section className="rounded-lg border border-[#242424] bg-[#121212]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242424] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
              Contributions & Withdrawals · {data.monthKey}
            </h2>
            <p className="mt-0.5 text-xs text-[#8A8A93]">
              Manual reserve & investment allocations. Withdrawals/reversals restore free cash availability traceably.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                setContribModalState({ direction: "withdrawal" })
              }
            >
              Record withdrawal
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                setContribModalState({ direction: "contribution" })
              }
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Record contribution</span>
            </Button>
          </div>
        </div>

        {data.contributions.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#8A8A93]">
            No contributions or withdrawals recorded in {data.monthKey}.
          </div>
        ) : (
          <div className="divide-y divide-[#242424]">
            {data.contributions.map((c) => {
              const isCancelled = c.status === "cancelled";
              const isWithdrawal = c.direction === "withdrawal";
              const acc = accountById.get(c.account_id);
              const group = c.budget_group_id
                ? groupById.get(c.budget_group_id)
                : undefined;

              return (
                <div
                  key={c.id}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-3 px-5 py-3.5",
                    isCancelled && "opacity-55",
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {isWithdrawal ? (
                        <ArrowDownLeft className="h-3.5 w-3.5 text-[#4ADE80]" />
                      ) : (
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#60A5FA]" />
                      )}
                      <span className="text-sm font-medium text-[#F5F5F5]">
                        {c.description}
                      </span>
                      <Badge variant={isWithdrawal ? "success" : "info"}>
                        {isWithdrawal ? "Withdrawal" : "Contribution"}
                      </Badge>
                      {group ? (
                        <Badge variant="outline">{group.name}</Badge>
                      ) : null}
                      {isCancelled ? (
                        <Badge variant="neutral">Cancelled</Badge>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-[#8A8A93]">
                      {acc?.name ?? "Free Account"} ·{" "}
                      <span className="font-mono">
                        {formatFinanceDate(c.contribution_date)}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <MoneyDisplay
                      cents={isWithdrawal ? c.amount_cents : -c.amount_cents}
                      tone={isWithdrawal ? "income" : "neutral"}
                      showSign
                      className="text-sm font-semibold"
                    />
                    {!isCancelled ? (
                      <>
                        {!isWithdrawal ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setContribModalState({
                                direction: "withdrawal",
                                budgetGroupId: c.budget_group_id ?? undefined,
                                goalId: c.goal_id ?? undefined,
                                relatedContributionId: c.id,
                                defaultDescription: `Withdrawal: ${c.description}`,
                                defaultAmountCents: c.amount_cents,
                              })
                            }
                          >
                            Withdraw
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleCancelContribution(c)}
                          title="Cancel entry"
                        >
                          <Ban className="h-3.5 w-3.5 text-[#F87171]" />
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {configOpen ? (
        <BudgetConfigModal
          key={`${data.monthKey}:${budgetView.budget?.id ?? "new"}`}
          monthKey={data.monthKey}
          budgetView={budgetView}
          expenseCategories={data.expenseCategories}
          plannedFreeIncomeCents={data.plannedFreeIncomeCents}
          receivedFreeIncomeCents={data.receivedFreeIncomeCents}
          onClose={() => setConfigOpen(false)}
          onSaved={refresh}
        />
      ) : null}

      {contribModalState ? (
        <ContributionModal
          key={`${contribModalState.direction}:${contribModalState.budgetGroupId ?? ""}:${contribModalState.goalId ?? ""}:${contribModalState.relatedContributionId ?? ""}`}
          state={contribModalState}
          monthKey={data.monthKey}
          todayISO={data.todayISO}
          freeAccounts={data.freeAccounts}
          allocationSlices={allocationSlices.map((s) => s.group)}
          saveGoals={data.goals
            .filter((g) => g.goal.goal_type === "save_or_invest")
            .map((g) => g.goal)}
          onClose={() => setContribModalState(null)}
          onSaved={refresh}
        />
      ) : null}

      {goalModalOpen ? (
        <FinanceGoalModal
          key={editingGoal?.goal.id ?? "new-fin-goal"}
          monthKey={data.monthKey}
          goal={editingGoal?.goal ?? null}
          expenseCategories={data.expenseCategories}
          budgetGroups={budgetView.slices.map((s) => s.group)}
          onClose={() => {
            setGoalModalOpen(false);
            setEditingGoal(null);
          }}
          onSaved={refresh}
        />
      ) : null}

      {manualProgressTarget ? (
        <ManualGoalProgressModal
          key={manualProgressTarget.goal.id}
          goal={manualProgressTarget}
          onClose={() => setManualProgressTarget(null)}
          onSaved={refresh}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteGoalTarget)}
        onClose={() => setDeleteGoalTarget(null)}
        onConfirm={handleDeleteGoal}
        title={`Delete goal "${deleteGoalTarget?.goal.title ?? ""}"?`}
        description="This deletes the monthly goal target without affecting any transactions or contributions."
        confirmLabel="Delete goal"
        loading={deletingGoal}
      />
    </div>
  );
}

interface EditableSliceDraft {
  localKey: string;
  id?: string;
  name: string;
  percentText: string;
  groupType: BudgetGroupType;
  categoryIds: string[];
}

function BudgetConfigModal({
  monthKey,
  budgetView,
  expenseCategories,
  plannedFreeIncomeCents,
  receivedFreeIncomeCents,
  onClose,
  onSaved,
}: {
  monthKey: string;
  budgetView: BudgetWorkspaceData["budgetView"];
  expenseCategories: FinanceCategoryRow[];
  plannedFreeIncomeCents: number;
  receivedFreeIncomeCents: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [baseMode, setBaseMode] = useState<BudgetBaseMode>(budgetView.baseMode);
  const [manualBaseText, setManualBaseText] = useState(
    budgetView.budget?.manual_base_cents !== null &&
      budgetView.budget?.manual_base_cents !== undefined
      ? formatCentsForInput(budgetView.budget.manual_base_cents)
      : formatCentsForInput(plannedFreeIncomeCents),
  );

  const [slices, setSlices] = useState<EditableSliceDraft[]>(() =>
    budgetView.slices.length > 0
      ? budgetView.slices.map((s) => ({
          localKey: s.group.id,
          id: s.group.id,
          name: s.group.name,
          percentText: String(bpsToPercent(s.group.percentage_bps)),
          groupType: s.group.group_type,
          categoryIds: s.linkedCategoryIds,
        }))
      : [
          {
            localKey: "s1",
            name: "Fixed Expenses",
            percentText: "50",
            groupType: "expense_limit",
            categoryIds: expenseCategories
              .filter((c) => c.default_budget_group === "Fixed Expenses")
              .map((c) => c.id),
          },
          {
            localKey: "s2",
            name: "Investments",
            percentText: "20",
            groupType: "allocation",
            categoryIds: [],
          },
          {
            localKey: "s3",
            name: "Leisure",
            percentText: "15",
            groupType: "expense_limit",
            categoryIds: expenseCategories
              .filter((c) => c.default_budget_group === "Leisure")
              .map((c) => c.id),
          },
          {
            localKey: "s4",
            name: "Variable Expenses",
            percentText: "10",
            groupType: "expense_limit",
            categoryIds: expenseCategories
              .filter((c) => c.default_budget_group === "Variable Expenses")
              .map((c) => c.id),
          },
          {
            localKey: "s5",
            name: "Reserve",
            percentText: "5",
            groupType: "allocation",
            categoryIds: [],
          },
        ],
  );
  const [saving, setSaving] = useState(false);

  const previewBaseCents =
    baseMode === "manual"
      ? parseCurrencyInputToCents(manualBaseText) ?? 0
      : baseMode === "received_free_income"
        ? receivedFreeIncomeCents
        : plannedFreeIncomeCents;

  const totalBps = slices.reduce((sum, s) => {
    const num = Number.parseFloat(s.percentText.replace(",", "."));
    return sum + (Number.isFinite(num) && num > 0 ? percentToBps(num) : 0);
  }, 0);

  const isOver100 = totalBps > 10_000;

  const assignedCategoryOwner = new Map<string, string>();
  for (const s of slices) {
    if (s.groupType === "expense_limit") {
      for (const catId of s.categoryIds) {
        assignedCategoryOwner.set(catId, s.localKey);
      }
    }
  }

  const toggleCategory = (sliceKey: string, categoryId: string) => {
    setSlices((prev) =>
      prev.map((s) => {
        if (s.localKey !== sliceKey) return s;
        const exists = s.categoryIds.includes(categoryId);
        return {
          ...s,
          categoryIds: exists
            ? s.categoryIds.filter((id) => id !== categoryId)
            : [...s.categoryIds, categoryId],
        };
      }),
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isOver100) {
      toast({
        variant: "error",
        title: "Total percentages cannot exceed 100%",
      });
      return;
    }

    let manualBaseCents: number | null = null;
    if (baseMode === "manual") {
      const parsed = parseCurrencyInputToCents(manualBaseText);
      if (parsed === null) {
        toast({ variant: "error", title: "Enter a valid manual base amount" });
        return;
      }
      manualBaseCents = parsed;
    }

    const formattedGroups = slices.map((s) => {
      const pct = Number.parseFloat(s.percentText.replace(",", "."));
      return {
        id: s.id,
        name: s.name.trim(),
        percentageBps: Number.isFinite(pct) ? percentToBps(pct) : 0,
        groupType: s.groupType,
        categoryIds: s.groupType === "expense_limit" ? s.categoryIds : [],
      };
    });

    if (formattedGroups.some((g) => !g.name || g.percentageBps < 1)) {
      toast({
        variant: "error",
        title: "Every slice needs a name and a positive percentage",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/finance/budget", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monthKey,
          baseMode,
          manualBaseCents,
          groups: formattedGroups,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to save budget.");
      }

      toast({ variant: "success", title: "Monthly budget saved" });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not save budget",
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
      title={`Configure Budget · ${monthKey}`}
      description="Customize percentage slices up to 100%. Restricted benefits are excluded from the free budget base."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSave} className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Budget base source"
            value={baseMode}
            onChange={(e) => setBaseMode(e.target.value as BudgetBaseMode)}
          >
            <option value="planned_free_income">
              Planned Free Income ({formatCurrencyBRL(plannedFreeIncomeCents)})
            </option>
            <option value="received_free_income">
              Received Free Income ({formatCurrencyBRL(receivedFreeIncomeCents)})
            </option>
            <option value="manual">Manual base amount</option>
          </Select>

          {baseMode === "manual" ? (
            <Input
              label="Manual base (R$)"
              required
              value={manualBaseText}
              onChange={(e) => setManualBaseText(e.target.value)}
            />
          ) : (
            <div className="rounded-md border border-[#242424] bg-[#0E0E0E] px-3 py-2">
              <span className="block text-xs text-[#8A8A93]">
                Active free base
              </span>
              <MoneyDisplay
                cents={previewBaseCents}
                className="mt-0.5 text-sm font-semibold"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#242424] bg-[#0E0E0E] px-3.5 py-2.5 text-xs">
          <span
            className={cn(
              "font-mono font-medium",
              isOver100 ? "text-[#F87171]" : "text-[#F5F5F5]",
            )}
          >
            Total allocated: {formatBpsPercent(totalBps)}{" "}
            {isOver100
              ? "(Exceeds 100%!)"
              : `· Unallocated: ${formatBpsPercent(10_000 - totalBps)}`}
          </span>

          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              setSlices((prev) => [
                ...prev,
                {
                  localKey: `new-${Date.now()}`,
                  name: "",
                  percentText: "10",
                  groupType: "expense_limit",
                  categoryIds: [],
                },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add slice</span>
          </Button>
        </div>

        <div className="space-y-3 max-h-[45dvh] overflow-y-auto pr-1">
          {slices.map((s) => {
            const pct = Number.parseFloat(s.percentText.replace(",", "."));
            const bps = Number.isFinite(pct) && pct > 0 ? percentToBps(pct) : 0;
            const targetPreview = computePercentageTargetCents(
              previewBaseCents,
              bps,
            );

            return (
              <div
                key={s.localKey}
                className="space-y-3 rounded-md border border-[#242424] bg-[#0E0E0E] p-3.5"
              >
                <div className="grid gap-2.5 sm:grid-cols-12 sm:items-end">
                  <div className="sm:col-span-5">
                    <Input
                      label="Slice name"
                      required
                      value={s.name}
                      onChange={(e) =>
                        setSlices((prev) =>
                          prev.map((item) =>
                            item.localKey === s.localKey
                              ? { ...item, name: e.target.value }
                              : item,
                          ),
                        )
                      }
                      placeholder="e.g. Fixed Expenses"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <Input
                      label="% of base"
                      required
                      value={s.percentText}
                      onChange={(e) =>
                        setSlices((prev) =>
                          prev.map((item) =>
                            item.localKey === s.localKey
                              ? { ...item, percentText: e.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <Select
                      label="Slice nature"
                      value={s.groupType}
                      onChange={(e) =>
                        setSlices((prev) =>
                          prev.map((item) =>
                            item.localKey === s.localKey
                              ? {
                                  ...item,
                                  groupType: e.target.value as BudgetGroupType,
                                  categoryIds:
                                    e.target.value === "allocation"
                                      ? []
                                      : item.categoryIds,
                                }
                              : item,
                          ),
                        )
                      }
                    >
                      <option value="expense_limit">Spending Limit</option>
                      <option value="allocation">
                        Savings / Investment / Reserve
                      </option>
                    </Select>
                  </div>

                  <div className="sm:col-span-1 flex justify-end">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setSlices((prev) =>
                          prev.filter((item) => item.localKey !== s.localKey),
                        )
                      }
                      aria-label="Remove slice"
                    >
                      <Trash2 className="h-4 w-4 text-[#F87171]" />
                    </Button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-[#8A8A93]">
                  <span>
                    Target:{" "}
                    <strong className="font-mono text-[#F5F5F5]">
                      {formatCurrencyBRL(targetPreview)}
                    </strong>
                  </span>
                </div>

                {s.groupType === "expense_limit" ? (
                  <div>
                    <span className="mb-1.5 block text-[11px] text-[#8A8A93]">
                      Linked expense categories (exclusive per slice):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {expenseCategories.map((cat) => {
                        const checked = s.categoryIds.includes(cat.id);
                        const owner = assignedCategoryOwner.get(cat.id);
                        const lockedByOther = Boolean(
                          owner && owner !== s.localKey,
                        );

                        return (
                          <button
                            key={cat.id}
                            type="button"
                            disabled={lockedByOther}
                            onClick={() => toggleCategory(s.localKey, cat.id)}
                            className={cn(
                              "rounded border px-2 py-1 text-xs transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-35",
                              checked
                                ? "border-[#FFFFFF] bg-[#FFFFFF] font-medium text-[#090909]"
                                : "border-[#242424] bg-[#121212] text-[#A1A1AA] hover:border-[#363636]",
                            )}
                          >
                            {cat.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#242424] pt-4">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={saving}
            disabled={isOver100}
          >
            Save budget
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ContributionModal({
  state,
  monthKey,
  todayISO,
  freeAccounts,
  allocationSlices,
  saveGoals,
  onClose,
  onSaved,
}: {
  state: {
    direction: ContributionDirection;
    budgetGroupId?: string;
    goalId?: string;
    relatedContributionId?: string;
    defaultDescription?: string;
    defaultAmountCents?: number;
  };
  monthKey: string;
  todayISO: string;
  freeAccounts: FinanceAccountRow[];
  allocationSlices: Array<{ id: string; name: string }>;
  saveGoals: Array<{ id: string; title: string }>;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [accountId, setAccountId] = useState(freeAccounts[0]?.id ?? "");
  const [budgetGroupId, setBudgetGroupId] = useState(state.budgetGroupId ?? "");
  const [goalId, setGoalId] = useState(state.goalId ?? "");
  const [amountText, setAmountText] = useState(
    state.defaultAmountCents
      ? formatCentsForInput(state.defaultAmountCents)
      : "",
  );
  const [contributionDate, setContributionDate] = useState(todayISO);
  const [description, setDescription] = useState(
    state.defaultDescription ??
      (state.direction === "withdrawal"
        ? "Reserve withdrawal"
        : "Reserve contribution"),
  );
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseCurrencyInputToCents(amountText);
    if (!amountCents || amountCents <= 0) {
      toast({ variant: "error", title: "Enter a valid positive BRL amount" });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/finance/contributions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId,
          budgetGroupId: budgetGroupId || null,
          goalId: goalId || null,
          competenceMonth: monthKey,
          contributionDate,
          direction: state.direction,
          amountCents,
          description: description.trim(),
          relatedContributionId: state.relatedContributionId ?? null,
          notes: notes.trim() || null,
          idempotencyKey,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to record entry.");
      }

      toast({
        variant: "success",
        title:
          state.direction === "withdrawal"
            ? "Withdrawal recorded"
            : "Contribution recorded",
        description:
          state.direction === "withdrawal"
            ? "Free cash availability restored."
            : "Deducted from available free cash without counting as consumption expense.",
      });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not record entry",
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
      title={
        state.direction === "withdrawal"
          ? "Record Reserve Withdrawal"
          : "Record Contribution / Reserve"
      }
      description="Allocates free funds without inflating consumption spending."
      maxWidthClass="max-w-md"
    >
      {freeAccounts.length === 0 ? (
        <p className="text-sm text-[#FBBF24]">
          Create at least one active free-funds account first.
        </p>
      ) : (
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
              placeholder="0,00"
            />
            <Input
              label="Date"
              type="date"
              required
              value={contributionDate}
              onChange={(e) => setContributionDate(e.target.value)}
            />
          </div>

          <Select
            label="Free-funds account"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {freeAccounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name}
              </option>
            ))}
          </Select>

          {allocationSlices.length > 0 ? (
            <Select
              label="Linked budget slice (optional)"
              value={budgetGroupId}
              onChange={(e) => setBudgetGroupId(e.target.value)}
            >
              <option value="">None</option>
              {allocationSlices.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          ) : null}

          {saveGoals.length > 0 ? (
            <Select
              label="Linked savings goal (optional)"
              value={goalId}
              onChange={(e) => setGoalId(e.target.value)}
            >
              <option value="">None</option>
              {saveGoals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </Select>
          ) : null}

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
              Save
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function FinanceGoalModal({
  monthKey,
  goal,
  expenseCategories,
  budgetGroups,
  onClose,
  onSaved,
}: {
  monthKey: string;
  goal: BudgetWorkspaceData["goals"][number]["goal"] | null;
  expenseCategories: FinanceCategoryRow[];
  budgetGroups: Array<{ id: string; name: string; group_type: BudgetGroupType }>;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [title, setTitle] = useState(goal?.title ?? "");
  const [goalType, setGoalType] = useState<FinanceGoalType>(
    goal?.goal_type ?? "save_or_invest",
  );
  const [targetText, setTargetText] = useState(
    goal ? formatCentsForInput(goal.target_amount_cents) : "",
  );
  const [trackingMode, setTrackingMode] = useState<FinanceGoalTrackingMode>(
    goal?.tracking_mode ?? "linked",
  );
  const [categoryId, setCategoryId] = useState(goal?.category_id ?? "");
  const [budgetGroupId, setBudgetGroupId] = useState(
    goal?.budget_group_id ?? "",
  );
  const [manualText, setManualText] = useState(
    goal ? formatCentsForInput(goal.manual_progress_cents) : "0,00",
  );
  const [notes, setNotes] = useState(goal?.notes ?? "");
  const [saving, setSaving] = useState(false);

  const relevantGroups = budgetGroups.filter((g) =>
    goalType === "save_or_invest"
      ? g.group_type === "allocation"
      : g.group_type === "expense_limit",
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetAmountCents = parseCurrencyInputToCents(targetText);
    if (!targetAmountCents || targetAmountCents <= 0) {
      toast({ variant: "error", title: "Enter a positive BRL target" });
      return;
    }

    const manualProgressCents =
      trackingMode === "manual"
        ? parseCurrencyInputToCents(manualText) ?? 0
        : 0;

    setSaving(true);
    try {
      const url = goal
        ? `/api/finance/goals/${goal.id}`
        : "/api/finance/goals";
      const method = goal ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monthKey,
          title: title.trim(),
          goalType,
          targetAmountCents,
          trackingMode,
          categoryId:
            goalType === "spending_limit" && categoryId ? categoryId : null,
          budgetGroupId: budgetGroupId || null,
          manualProgressCents,
          notes: notes.trim() || null,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to save goal.");
      }

      toast({
        variant: "success",
        title: goal ? "Goal updated" : "Monthly goal created",
      });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not save goal",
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
      title={goal ? "Edit Monthly Goal" : `New Monthly Goal · ${monthKey}`}
      description="Linked goals derive progress from actual entries/contributions automatically; manual goals track an explicit manual balance."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Goal title"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Save R$ 300 or Cap dining out at R$ 200"
        />

        <div className="grid gap-3 sm:grid-cols-3">
          <Select
            label="Goal type"
            value={goalType}
            onChange={(e) => {
              setGoalType(e.target.value as FinanceGoalType);
              setCategoryId("");
              setBudgetGroupId("");
            }}
          >
            <option value="save_or_invest">Save / Invest</option>
            <option value="spending_limit">Spending Limit</option>
          </Select>

          <Input
            label="Target (R$)"
            required
            value={targetText}
            onChange={(e) => setTargetText(e.target.value)}
            placeholder="300,00"
          />

          <Select
            label="Tracking mode"
            value={trackingMode}
            onChange={(e) =>
              setTrackingMode(e.target.value as FinanceGoalTrackingMode)
            }
          >
            <option value="linked">Auto-linked</option>
            <option value="manual">Manual only</option>
          </Select>
        </div>

        {trackingMode === "linked" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {goalType === "spending_limit" ? (
              <Select
                label="Linked expense category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">None</option>
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            ) : null}

            {relevantGroups.length > 0 ? (
              <Select
                label="Linked budget slice (optional)"
                value={budgetGroupId}
                onChange={(e) => setBudgetGroupId(e.target.value)}
              >
                <option value="">None</option>
                {relevantGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
            ) : null}
          </div>
        ) : (
          <Input
            label="Current manual progress (R$)"
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
          />
        )}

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
            {goal ? "Save goal" : "Create goal"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ManualGoalProgressModal({
  goal,
  onClose,
  onSaved,
}: {
  goal: GoalProgressView;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [amountText, setAmountText] = useState(
    formatCentsForInput(goal.goal.manual_progress_cents),
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseCurrencyInputToCents(amountText);
    if (parsed === null) {
      toast({ variant: "error", title: "Enter a valid BRL amount" });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/finance/goals/${goal.goal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ manualProgressCents: parsed }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to update goal progress.");
      }
      toast({ variant: "success", title: "Manual goal progress updated" });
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
      title={`Update "${goal.goal.title}"`}
      maxWidthClass="max-w-sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Current progress (R$)"
          required
          value={amountText}
          onChange={(e) => setAmountText(e.target.value)}
        />
        <div className="flex items-center justify-end gap-2 border-t border-[#242424] pt-4">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Save progress
          </Button>
        </div>
      </form>
    </Modal>
  );
}
