"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Pencil,
  Plus,
  Sparkles,
  Wallet,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useRefreshOnReturn } from "@/hooks/useRefreshOnReturn";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/utils/cn";
import { EditTransactionModal } from "../../components/EditTransactionModal";
import { EntryStatusBadge } from "../../components/EntryStatusBadge";
import {
  FinanceQuickEntryModal,
  type QuickEntryMode,
} from "../../components/FinanceQuickEntryModal";
import { InstallmentProjectionChart } from "../../components/InstallmentProjectionChart";
import { MoneyDisplay } from "../../components/MoneyDisplay";
import { MonthSelectorBar } from "../../components/MonthSelectorBar";
import { TransferModal } from "../../components/TransferModal";
import { formatFinanceDate, formatMonthKeyLabel } from "../../domain/dates";
import { formatBpsPercent, formatCurrencyBRL } from "../../domain/money";
import type {
  FinanceOverviewData,
  FinanceTransactionView,
  UpcomingItemView,
} from "../../domain/types";
import { CategoryDonutChart } from "./CategoryDonutChart";
import { IncomeVsExpenseChart } from "./IncomeVsExpenseChart";

export function FinanceOverviewWorkspace({
  initialData,
  currentMonthKey,
}: {
  initialData: FinanceOverviewData;
  currentMonthKey: string;
}) {
  const { toast } = useToast();
  const [data, setData] = useState<FinanceOverviewData>(initialData);
  const [loading, setLoading] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(false);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [quickEntryMode, setQuickEntryMode] = useState<QuickEntryMode | null>(
    null,
  );
  const [editTarget, setEditTarget] = useState<FinanceTransactionView | null>(
    null,
  );
  const [transferOpen, setTransferOpen] = useState(false);

  const fetchMonth = useCallback(
    async (monthKey: string) => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/finance/overview?month=${encodeURIComponent(monthKey)}`,
        );
        if (!res.ok) throw new Error("Failed to load finance overview.");
        const next = (await res.json()) as FinanceOverviewData;
        setData(next);
      } catch (err) {
        toast({
          variant: "error",
          title: "Could not load month overview",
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

  useRefreshOnReturn(() => void refresh());

  const handleBootstrap = async () => {
    setBootstrapping(true);
    try {
      const res = await fetch("/api/finance/bootstrap", { method: "POST" });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to initialize starter defaults.");
      }
      toast({
        variant: "success",
        title: "Starter accounts & categories created",
      });
      await refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Initialization failed",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBootstrapping(false);
    }
  };

  const handleQuickConfirm = async (item: UpcomingItemView) => {
    if (item.sourceType !== "transaction") return;
    setSettlingId(item.id);
    try {
      const res = await fetch(`/api/finance/transactions/${item.id}/settle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settlementDate: data.todayISO,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to confirm item.");
      }
      toast({
        variant: "success",
        title: item.nature === "income" ? "Marked as received" : "Marked as paid",
        description: item.title,
      });
      await refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not update entry",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSettlingId(null);
    }
  };

  const { summary, balances, budget } = data;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Finance Overview"
        description={`${formatMonthKeyLabel(data.monthKey)} at a glance: what is planned, what was paid, and what is still due.`}
        actions={
          <>
            <Button variant="primary" onClick={() => setQuickEntryMode("expense")}>
              <Plus className="h-4 w-4" />
              <span>Add expense</span>
            </Button>
            <Button variant="secondary" onClick={() => setQuickEntryMode("income")}>
              <Plus className="h-4 w-4" />
              <span>Add income</span>
            </Button>
            <Button
              variant="secondary"
              onClick={() => setTransferOpen(true)}
              disabled={data.accounts.filter((a) => a.is_active).length < 2}
            >
              <ArrowLeftRight className="h-4 w-4" />
              <span>Transfer</span>
            </Button>
          </>
        }
      />

      <MonthSelectorBar
        monthKey={data.monthKey}
        currentMonthKey={currentMonthKey}
        onChangeMonth={fetchMonth}
        disabled={loading}
      />

      {!data.hasAnyFinanceData ? (
        <EmptyState
          icon={<Wallet className="h-5 w-5" />}
          title="Welcome to Personal Finance"
          description="Start cleanly with real data only: load editable starter accounts (Bank, Cash, VR, VA) and categories, or create your own structure."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="primary"
                loading={bootstrapping}
                onClick={handleBootstrap}
              >
                <Sparkles className="h-4 w-4" />
                <span>Load starter accounts & categories</span>
              </Button>
              <Link
                href="/finance/transactions?tab=accounts"
                className="inline-flex h-9 items-center rounded-md border border-[#242424] bg-[#121212] px-3.5 text-sm font-medium text-[#F5F5F5] hover:border-[#363636] hover:bg-[#181818]"
              >
                Configure manually
              </Link>
            </div>
          }
        />
      ) : null}

      {/* Primary Metrics Strip — Accrual vs Cash strictly labeled */}
      <section
        aria-label="Free funds monthly metrics"
        className="grid divide-y divide-[#242424] rounded-lg border border-[#242424] bg-[#121212] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4"
      >
        {/* Free Income */}
        <div className="p-4">
          <span className="block text-xs font-medium text-[#A1A1AA]">
            Free Income
          </span>
          <div className="mt-2 space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] text-[#8A8A93]">Planned (Accrual)</span>
              <MoneyDisplay
                cents={summary.plannedFreeIncomeCents}
                tone="income"
                className="text-lg font-semibold"
              />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] text-[#8A8A93]">Received (Cash)</span>
              <MoneyDisplay
                cents={summary.receivedFreeIncomeCents}
                className="text-xs text-[#A1A1AA]"
              />
            </div>
          </div>
        </div>

        {/* Free Expenses */}
        <div className="p-4">
          <span className="block text-xs font-medium text-[#A1A1AA]">
            Free Expenses
          </span>
          <div className="mt-2 space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] text-[#8A8A93]">
                Committed (Accrual)
              </span>
              <MoneyDisplay
                cents={summary.committedFreeExpensesCents}
                tone="expense"
                className="text-lg font-semibold"
              />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] text-[#8A8A93]">Paid (Cash)</span>
              <MoneyDisplay
                cents={summary.paidFreeExpensesCents}
                className="text-xs text-[#A1A1AA]"
              />
            </div>
            <p className="pt-0.5 font-mono text-[11px] text-[#8A8A93]">
              Fix {formatCurrencyBRL(summary.committedFreeDirectFixedCents)} · Var{" "}
              {formatCurrencyBRL(summary.committedFreeDirectVariableCents)} · Card{" "}
              {formatCurrencyBRL(summary.committedFreeCardCents)}
            </p>
          </div>
        </div>

        {/* Monthly Result */}
        <div className="p-4">
          <span className="block text-xs font-medium text-[#A1A1AA]">
            Monthly Result
          </span>
          <div className="mt-2 space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] text-[#8A8A93]">
                Planned Result
              </span>
              <MoneyDisplay
                cents={summary.plannedFreeResultCents}
                tone="auto"
                showSign
                className="text-lg font-semibold"
              />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] text-[#8A8A93]">
                Realized Cash Flow
              </span>
              <MoneyDisplay
                cents={summary.realizedFreeCashFlowCents}
                tone="auto"
                showSign
                className="text-xs"
              />
            </div>
            <p className="pt-0.5 font-mono text-[11px] text-[#8A8A93]">
              Net contributions: {formatCurrencyBRL(summary.netContributionsCents)}
            </p>
          </div>
        </div>

        {/* Free Balance or Recorded Net Flow */}
        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#A1A1AA]">
              {balances.hasCompleteInitialBalance
                ? "Available Free Balance"
                : "Recorded Free Net Flow"}
            </span>
            <Link
              href="/finance/transactions?tab=accounts"
              className="text-[11px] text-[#8A8A93] hover:text-[#F5F5F5]"
            >
              Accounts →
            </Link>
          </div>
          <MoneyDisplay
            cents={
              balances.hasCompleteInitialBalance
                ? (balances.availableFreeBalanceCents ?? 0)
                : balances.freeRecordedNetFlowCents
            }
            tone="auto"
            className="mt-2 text-2xl font-semibold"
          />
          <p className="mt-1 text-[11px] text-[#8A8A93]">
            {balances.hasCompleteInitialBalance
              ? "Based on registered initial balances + settled cash"
              : "No complete initial balance · showing net settled flow"}
          </p>
        </div>
      </section>

      {/* Restricted Benefits Strip (Isolated from Free Funds) */}
      <section className="rounded-lg border border-[#242424] bg-[#121212] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242424] pb-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
              Restricted Benefits (VR / VA / Mobility)
            </h2>
            <p className="mt-0.5 text-xs text-[#8A8A93]">
              Isolated from free cash flow, budget base, and investments.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="text-[#A1A1AA]">
              Planned:{" "}
              <strong className="font-mono text-[#F5F5F5]">
                {formatCurrencyBRL(summary.plannedBenefitsCents)}
              </strong>
            </span>
            <span className="text-[#A1A1AA]">
              Received:{" "}
              <strong className="font-mono text-[#4ADE80]">
                {formatCurrencyBRL(summary.receivedBenefitsCents)}
              </strong>
            </span>
            <span className="text-[#A1A1AA]">
              Spent:{" "}
              <strong className="font-mono text-[#F87171]">
                {formatCurrencyBRL(summary.paidRestrictedExpensesCents)}
              </strong>
            </span>
          </div>
        </div>

        {summary.restrictedAccountsSummary.length === 0 ? (
          <p className="pt-4 text-xs text-[#8A8A93]">
            No restricted benefit origins configured yet. Add VR, VA, or Mobility in{" "}
            <Link
              href="/finance/transactions?tab=accounts"
              className="text-[#F5F5F5] underline underline-offset-4"
            >
              Accounts & Benefits
            </Link>
            .
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {summary.restrictedAccountsSummary.map((item) => (
              <div
                key={item.account.id}
                className="rounded-md border border-[#242424] bg-[#0E0E0E] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-[#F5F5F5]">
                    {item.account.name}
                  </span>
                  <Badge variant="info">Restricted</Badge>
                </div>
                <div className="mt-2 flex items-baseline justify-between text-xs">
                  <span className="text-[#8A8A93]">
                    {item.hasInitialBalance ? "Balance" : "Recorded net"}
                  </span>
                  <MoneyDisplay
                    cents={
                      item.hasInitialBalance
                        ? (item.currentBalanceCents ?? 0)
                        : item.recordedNetFlowCents
                    }
                    className="text-sm font-semibold"
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#8A8A93]">
                  <span>
                    In: {formatCurrencyBRL(item.receivedInflowCents)}
                  </span>
                  <span>
                    Spent: {formatCurrencyBRL(item.paidSpentCents)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Visual Analytics Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <IncomeVsExpenseChart series={data.monthlySeries} />
        </div>
        <div className="lg:col-span-5">
          <CategoryDonutChart
            monthKey={data.monthKey}
            freeItems={data.freeCategoryBreakdown}
            restrictedItems={data.restrictedCategoryBreakdown}
          />
        </div>
      </div>

      {/* Budget Progress + Card Obligations & 6-Month Projection */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-lg border border-[#242424] bg-[#121212] p-5 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#242424] pb-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
                Budget & Goals Progress
              </h2>
              <p className="mt-0.5 text-xs text-[#8A8A93]">
                Base: {formatCurrencyBRL(budget.effectiveBaseCents)} ·{" "}
                {formatBpsPercent(budget.totalAllocatedBps)} allocated
              </p>
            </div>
            <Link
              href="/finance/budget"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#A1A1AA] hover:text-[#FFFFFF]"
            >
              <span>Manage</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {budget.slices.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#8A8A93]">
              No budget slices set for {data.monthKey}.{" "}
              <Link
                href="/finance/budget"
                className="text-[#F5F5F5] underline underline-offset-4"
              >
                Configure budget
              </Link>
            </div>
          ) : (
            <div className="space-y-3.5">
              {budget.slices.map((slice) => {
                const isAlloc = slice.group.group_type === "allocation";
                const pct = isAlloc
                  ? slice.achievedPercent
                  : slice.consumedPercent;
                const current = isAlloc
                  ? slice.contributedCents
                  : slice.committedCents;

                return (
                  <div key={slice.group.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-[#F5F5F5]">
                          {slice.group.name}
                        </span>
                        <Badge variant="outline">
                          {formatBpsPercent(slice.group.percentage_bps)}
                        </Badge>
                        {slice.isExceeded ? (
                          <Badge variant="danger">Exceeded</Badge>
                        ) : isAlloc && slice.isGoalReached ? (
                          <Badge variant="success">Reached</Badge>
                        ) : null}
                      </div>
                      <span className="font-mono tabular-nums text-[#A1A1AA]">
                        {formatCurrencyBRL(current)} /{" "}
                        {formatCurrencyBRL(slice.targetCents)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1C1C1C]">
                      <div
                        className={cn(
                          "h-full",
                          slice.isExceeded
                            ? "bg-[#EF4444]"
                            : isAlloc && slice.isGoalReached
                              ? "bg-[#22C55E]"
                              : "bg-[#FFFFFF]",
                        )}
                        style={{ width: `${Math.min(pct, 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              {data.goals.length > 0 ? (
                <div className="border-t border-[#242424] pt-3">
                  <span className="mb-2 block text-xs font-medium text-[#A1A1AA]">
                    Monthly Goals ({data.goals.length})
                  </span>
                  <div className="space-y-2">
                    {data.goals.slice(0, 3).map((g) => (
                      <div
                        key={g.goal.id}
                        className="flex items-center justify-between text-xs"
                      >
                        <span className="truncate text-[#F5F5F5]">
                          {g.goal.title}
                        </span>
                        <span className="font-mono text-[#A1A1AA]">
                          {formatCurrencyBRL(g.currentAmountCents)} /{" "}
                          {formatCurrencyBRL(g.goal.target_amount_cents)} (
                          {g.percentage}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </section>

        <div className="space-y-4 lg:col-span-6">
          <section className="grid divide-y divide-[#242424] rounded-lg border border-[#242424] bg-[#121212] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#8A8A93]">
                  Pending Card Invoices
                </span>
                <CreditCard className="h-3.5 w-3.5 text-[#8A8A93]" />
              </div>
              <MoneyDisplay
                cents={summary.pendingInvoicesCents}
                tone={summary.pendingInvoicesCents > 0 ? "expense" : "neutral"}
                className="mt-1.5 text-xl font-semibold"
              />
              <span className="mt-1 block text-[11px] text-[#8A8A93]">
                {summary.pendingInvoicesCount} open/unpaid invoice(s) up to {data.monthKey}
              </span>
            </div>
            <div className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#8A8A93]">
                  Future Installments
                </span>
                <Link
                  href="/finance/cards"
                  className="text-[11px] text-[#8A8A93] hover:text-[#F5F5F5]"
                >
                  Cards →
                </Link>
              </div>
              <MoneyDisplay
                cents={summary.futureCardCommitmentsCents}
                className="mt-1.5 text-xl font-semibold"
              />
              <span className="mt-1 block text-[11px] text-[#8A8A93]">
                Committed balance after {data.monthKey}
              </span>
            </div>
          </section>

          <InstallmentProjectionChart points={data.installmentProjection} />
        </div>
      </div>

      {/* Upcoming Obligations & Recent Entries */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-lg border border-[#242424] bg-[#121212] p-5 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between border-b border-[#242424] pb-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
                Upcoming Due & Expected
              </h2>
              <p className="mt-0.5 text-xs text-[#8A8A93]">
                Mark entries as paid or received, or pay open card invoices.
              </p>
            </div>
            <Link
              href="/finance/transactions?status=pending"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#A1A1AA] hover:text-[#FFFFFF]"
            >
              <span>All pending</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {data.upcomingItems.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#8A8A93]">
              No pending receipts, bills, or unpaid invoices up to {data.monthKey}.
            </div>
          ) : (
            <div className="divide-y divide-[#242424]">
              {data.upcomingItems.slice(0, 8).map((item) => (
                <div
                  key={`${item.sourceType}:${item.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-[#F5F5F5]">
                        {item.title}
                      </span>
                      {item.isOverdue ? (
                        <Badge variant="danger">Overdue</Badge>
                      ) : null}
                      {item.fundType === "restricted" ? (
                        <Badge variant="info">Restricted</Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-[#8A8A93]">
                      {item.subtitle} ·{" "}
                      <span className="font-mono">
                        {formatFinanceDate(item.dueDate)}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <MoneyDisplay
                      cents={
                        item.nature === "income"
                          ? item.amountCents
                          : -item.amountCents
                      }
                      tone={item.nature === "income" ? "income" : "expense"}
                      showSign
                      className="text-sm font-semibold"
                    />
                    {item.sourceType === "transaction" ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={settlingId === item.id}
                        onClick={() => handleQuickConfirm(item)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#4ADE80]" />
                        <span>
                          {item.nature === "income" ? "Mark received" : "Mark paid"}
                        </span>
                      </Button>
                    ) : (
                      <Link
                        href="/finance/cards"
                        className="inline-flex h-8 items-center rounded-md border border-[#242424] bg-[#181818] px-2.5 text-xs font-medium text-[#F5F5F5] hover:border-[#363636]"
                      >
                        Pay invoice
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-[#242424] bg-[#121212] p-5 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between border-b border-[#242424] pb-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
                Recent Entries · {data.monthKey}
              </h2>
              <p className="mt-0.5 text-xs text-[#8A8A93]">
                Latest income and direct expense records.
              </p>
            </div>
            <Link
              href={`/finance/transactions?month=${encodeURIComponent(data.monthKey)}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#A1A1AA] hover:text-[#FFFFFF]"
            >
              <span>Full ledger</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {data.recentTransactions.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#8A8A93]">
              No entries in {formatMonthKeyLabel(data.monthKey)} yet.{" "}
              <button
                type="button"
                onClick={() => setQuickEntryMode("expense")}
                className="cursor-pointer text-[#F5F5F5] underline underline-offset-4"
              >
                Add expense
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#242424]">
              {data.recentTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-[#F5F5F5]">
                        {tx.description}
                      </span>
                      <EntryStatusBadge
                        nature={tx.nature}
                        status={tx.derivedStatus}
                      />
                    </div>
                    <p className="mt-0.5 text-xs text-[#8A8A93]">
                      {tx.categoryName ?? "Uncategorized"} · {tx.accountName} ·{" "}
                      <span className="font-mono">
                        {formatFinanceDate(tx.settlement_date ?? tx.transaction_date)}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <MoneyDisplay
                      cents={
                        tx.nature === "income"
                          ? tx.amount_cents
                          : -tx.amount_cents
                      }
                      tone={tx.nature === "income" ? "income" : "expense"}
                      showSign
                      className="text-sm font-semibold"
                    />
                    {tx.status !== "cancelled" ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="px-2"
                        onClick={() => setEditTarget(tx)}
                        aria-label={`Edit ${tx.description}`}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">Edit</span>
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {quickEntryMode ? (
        <FinanceQuickEntryModal
          open
          initialMode={quickEntryMode}
          linkToSavedEntry
          onClose={() => setQuickEntryMode(null)}
          accounts={data.accounts}
          categories={data.categories}
          cards={data.cards}
          todayISO={data.todayISO}
          onSaved={refresh}
        />
      ) : null}

      {editTarget ? (
        <EditTransactionModal
          key={editTarget.id}
          tx={editTarget}
          accounts={data.accounts}
          categories={data.categories}
          linkToSavedEntry
          onClose={() => setEditTarget(null)}
          onSaved={refresh}
        />
      ) : null}

      {transferOpen ? (
        <TransferModal
          open={transferOpen}
          onClose={() => setTransferOpen(false)}
          accounts={data.accounts}
          todayISO={data.todayISO}
          onSaved={refresh}
        />
      ) : null}
    </div>
  );
}
