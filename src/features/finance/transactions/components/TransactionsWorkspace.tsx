"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  Ban,
  CheckCircle2,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Wallet,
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
import { useRefreshOnReturn } from "@/hooks/useRefreshOnReturn";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/utils/cn";
import { AccountFormModal } from "../../components/AccountFormModal";
import { EditTransactionModal } from "../../components/EditTransactionModal";
import { EntryStatusBadge } from "../../components/EntryStatusBadge";
import {
  FinanceQuickEntryModal,
  type QuickEntryMode,
} from "../../components/FinanceQuickEntryModal";
import { MoneyDisplay } from "../../components/MoneyDisplay";
import { MonthSelectorBar } from "../../components/MonthSelectorBar";
import { TransferModal } from "../../components/TransferModal";
import {
  formatFinanceDate,
  formatMonthKeyLabel,
  formatMonthKeyShort,
} from "../../domain/dates";
import { isEntryInMonth } from "../../domain/entry-form";
import {
  formatCentsForInput,
  formatCurrencyBRL,
  parseCurrencyInputToCents,
} from "../../domain/money";
import type {
  AccountBalanceView,
  DerivedTransactionStatus,
  FinanceAccountRow,
  FinanceCreditCardRow,
  FinanceNature,
  FinanceTransactionRow,
  FinanceTransactionView,
} from "../../domain/types";
import type { TransactionsWorkspaceData } from "../../services/transactions.service";

type ActiveTab = "entries" | "accounts" | "transfers";

export function TransactionsWorkspace({
  initialData,
  currentMonthKey,
  cards,
  initialTab = "entries",
  initialCategoryFilter = "",
  initialAccountFilter = "",
  initialStatusFilter = "",
  initialHighlightedId = null,
}: {
  initialData: TransactionsWorkspaceData;
  currentMonthKey: string;
  cards: FinanceCreditCardRow[];
  initialTab?: ActiveTab;
  initialCategoryFilter?: string;
  initialAccountFilter?: string;
  initialStatusFilter?: string;
  initialHighlightedId?: string | null;
}) {
  const { toast } = useToast();
  const [data, setData] = useState<TransactionsWorkspaceData>(initialData);
  const [tab, setTab] = useState<ActiveTab>(initialTab);
  const [loading, setLoading] = useState(false);

  // Filters
  const [natureFilter, setNatureFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>(initialStatusFilter);
  const [categoryFilter, setCategoryFilter] = useState<string>(
    initialCategoryFilter,
  );
  const [accountFilter, setAccountFilter] = useState<string>(
    initialAccountFilter,
  );
  const [searchFilter, setSearchFilter] = useState<string>("");
  // Only affects small screens, where the selects would push the list away.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const selectFilterCount = [
    natureFilter,
    statusFilter,
    categoryFilter,
    accountFilter,
  ].filter(Boolean).length;
  const hasActiveFilters = selectFilterCount > 0 || searchFilter.trim() !== "";

  const clearFilters = useCallback(() => {
    setNatureFilter("");
    setStatusFilter("");
    setCategoryFilter("");
    setAccountFilter("");
    setSearchFilter("");
  }, []);

  // Entry the user just saved (or followed a link to), so it is easy to spot
  const [highlightedId, setHighlightedId] = useState<string | null>(
    initialHighlightedId,
  );
  const highlightedRowRef = useRef<HTMLLIElement>(null);
  const scrolledToIdRef = useRef<string | null>(null);

  // Modals
  const [quickEntryMode, setQuickEntryMode] = useState<QuickEntryMode | null>(
    null,
  );
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] =
    useState<FinanceAccountRow | null>(null);
  const [deleteAccountTarget, setDeleteAccountTarget] =
    useState<FinanceAccountRow | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);

  const [settleTarget, setSettleTarget] =
    useState<FinanceTransactionView | null>(null);
  const [editTarget, setEditTarget] = useState<FinanceTransactionView | null>(
    null,
  );
  const [cancelTarget, setCancelTarget] =
    useState<FinanceTransactionView | null>(null);

  const fetchMonthData = useCallback(
    async (targetMonthKey: string) => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/finance/transactions?month=${encodeURIComponent(targetMonthKey)}`,
        );
        if (!res.ok) {
          throw new Error("Failed to load transactions.");
        }
        const next = (await res.json()) as TransactionsWorkspaceData;
        setData(next);
      } catch (err) {
        toast({
          variant: "error",
          title: "Could not refresh transactions",
          description: err instanceof Error ? err.message : undefined,
        });
      } finally {
        setLoading(false);
      }
    },
    [toast],
  );

  const refreshCurrentMonth = useCallback(
    () => fetchMonthData(data.monthKey),
    [data.monthKey, fetchMonthData],
  );

  useRefreshOnReturn(() => void refreshCurrentMonth());

  // Bring the entry into view once, when its row first shows up in the list.
  useEffect(() => {
    if (!highlightedId || scrolledToIdRef.current === highlightedId) return;
    if (!highlightedRowRef.current) return;
    highlightedRowRef.current.scrollIntoView({ block: "center" });
    scrolledToIdRef.current = highlightedId;
  }, [highlightedId, data]);

  // Always lands on the saved entry, even when it belongs to another month or
  // would be hidden by the current filters.
  const showSavedEntry = async (entry: FinanceTransactionRow | null) => {
    if (!entry) {
      await refreshCurrentMonth();
      return;
    }
    clearFilters();
    setTab("entries");
    setHighlightedId(entry.id);
    await fetchMonthData(
      isEntryInMonth(entry, data.monthKey)
        ? data.monthKey
        : entry.competence_month,
    );
  };

  const changeMonth = (monthKey: string) => {
    setHighlightedId(null);
    void fetchMonthData(monthKey);
  };

  const handleUndoSettle = async (tx: FinanceTransactionView) => {
    try {
      const res = await fetch(`/api/finance/transactions/${tx.id}/undo`, {
        method: "POST",
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to undo confirmation.");
      }
      toast({
        variant: "success",
        title:
          tx.nature === "income" ? "Marked as not received" : "Marked as not paid",
        description: tx.description,
      });
      await refreshCurrentMonth();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not update entry",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleDeleteAccount = async () => {
    if (!deleteAccountTarget) return;
    setDeletingAccount(true);
    try {
      const res = await fetch(
        `/api/finance/accounts/${deleteAccountTarget.id}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to delete account.");
      }
      toast({ variant: "success", title: "Account deleted" });
      setDeleteAccountTarget(null);
      await refreshCurrentMonth();
    } catch (err) {
      toast({
        variant: "error",
        title: "Cannot delete account",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleCancelTransfer = async (transferGroupId: string) => {
    try {
      const res = await fetch(
        `/api/finance/transfers/${transferGroupId}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: "Cancelled by user" }),
        },
      );
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to cancel transfer.");
      }
      toast({ variant: "success", title: "Transfer cancelled" });
      await refreshCurrentMonth();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not cancel transfer",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const filteredTransactions = data.transactions.filter((tx) => {
    if (natureFilter && tx.nature !== (natureFilter as FinanceNature)) {
      return false;
    }
    if (
      statusFilter &&
      tx.derivedStatus !== (statusFilter as DerivedTransactionStatus)
    ) {
      return false;
    }
    if (categoryFilter && tx.category_id !== categoryFilter) {
      return false;
    }
    if (accountFilter && tx.account_id !== accountFilter) {
      return false;
    }
    if (searchFilter.trim()) {
      const q = searchFilter.trim().toLowerCase();
      const hay = `${tx.description} ${tx.categoryName ?? ""} ${tx.accountName} ${tx.notes ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const renderAccountRow = (item: AccountBalanceView) => (
    <div
      key={item.account.id}
      className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-[#181818]"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-[#F5F5F5]">
            {item.account.name}
          </span>
          <Badge variant="outline">
            {item.account.account_type.replace(/_/g, " ")}
          </Badge>
          {!item.account.is_active ? (
            <Badge variant="neutral">Inactive</Badge>
          ) : null}
        </div>
        <p className="mt-1 text-xs text-[#8A8A93]">
          {item.hasInitialBalance
            ? `Initial balance ${formatCurrencyBRL(item.account.initial_balance_cents ?? 0)} on ${formatFinanceDate(item.account.initial_balance_date!)}`
            : "No initial balance registered · showing recorded net flow"}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="text-right">
          <span className="block text-[11px] uppercase tracking-wide text-[#8A8A93]">
            {item.hasInitialBalance ? "Current balance" : "Recorded net flow"}
          </span>
          <MoneyDisplay
            cents={
              item.hasInitialBalance
                ? (item.currentBalanceCents ?? 0)
                : item.recordedNetFlowCents
            }
            tone="auto"
            className="text-base font-semibold"
          />
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setEditingAccount(item.account);
              setAccountModalOpen(true);
            }}
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Edit</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDeleteAccountTarget(item.account)}
          >
            <Trash2 className="h-3.5 w-3.5 text-[#F87171]" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title="Transactions"
        description="Record, check, and correct your income and expenses."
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
              onClick={() => setTransferModalOpen(true)}
            >
              <ArrowLeftRight className="h-4 w-4" />
              <span>Transfer</span>
            </Button>
          </>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242424] pb-3">
        <div className="inline-flex rounded-md border border-[#242424] bg-[#121212] p-1">
          {(
            [
              { id: "entries", label: `Entries (${data.transactions.length})` },
              {
                id: "accounts",
                label: `Accounts & Benefits (${data.balances.accounts.length})`,
              },
              {
                id: "transfers",
                label: `Transfers (${data.transfers.length})`,
              },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={tab === item.id}
              onClick={() => setTab(item.id)}
              className={cn(
                "rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                tab === item.id
                  ? "bg-[#FFFFFF] text-[#090909]"
                  : "text-[#A1A1AA] hover:text-[#F5F5F5]",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        {tab !== "accounts" ? (
          <MonthSelectorBar
            monthKey={data.monthKey}
            currentMonthKey={currentMonthKey}
            onChangeMonth={changeMonth}
            disabled={loading}
          />
        ) : null}
      </div>

      {tab === "entries" ? (
        <div className="space-y-6">
          {/* Accrual vs Cash Strip (never mixed) */}
          <section
            aria-label="Month totals"
            className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[#242424] bg-[#242424] lg:grid-cols-4"
          >
            <div className="bg-[#121212] p-3 sm:p-4">
              <span className="block text-xs text-[#8A8A93]">
                Planned Income · Accrual
              </span>
              <MoneyDisplay
                cents={data.accrualSummary.plannedIncomeCents}
                tone="income"
                className="mt-1.5 text-base font-semibold sm:text-xl"
              />
            </div>
            <div className="bg-[#121212] p-3 sm:p-4">
              <span className="block text-xs text-[#8A8A93]">
                Received Income · Cash
              </span>
              <MoneyDisplay
                cents={data.cashSummary.receivedIncomeCents}
                tone="income"
                className="mt-1.5 text-base font-semibold sm:text-xl"
              />
            </div>
            <div className="bg-[#121212] p-3 sm:p-4">
              <span className="block text-xs text-[#8A8A93]">
                Committed Direct Expenses · Accrual
              </span>
              <MoneyDisplay
                cents={data.accrualSummary.committedExpensesCents}
                tone="expense"
                className="mt-1.5 text-base font-semibold sm:text-xl"
              />
            </div>
            <div className="bg-[#121212] p-3 sm:p-4">
              <span className="block text-xs text-[#8A8A93]">
                Paid Direct Expenses · Cash
              </span>
              <MoneyDisplay
                cents={data.cashSummary.paidExpensesCents}
                tone="expense"
                className="mt-1.5 text-base font-semibold sm:text-xl"
              />
            </div>
          </section>

          {/* Filters */}
          <section
            aria-label="Filter entries"
            className="space-y-3 rounded-lg border border-[#242424] bg-[#121212] p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Input
                label="Search"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Description, note..."
              />

              <Button
                variant="secondary"
                className="sm:hidden"
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen((prev) => !prev)}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                {filtersOpen
                  ? "Hide filters"
                  : selectFilterCount > 0
                    ? `Filters (${selectFilterCount} on)`
                    : "Filters"}
              </Button>

              <div className={cn(filtersOpen ? "contents" : "hidden", "sm:contents")}>
                <Select
                  label="Type"
                  value={natureFilter}
                  onChange={(e) => setNatureFilter(e.target.value)}
                >
                  <option value="">All types</option>
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </Select>

                <Select
                  label="Status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="">All statuses</option>
                  <option value="pending">Not paid or received</option>
                  <option value="overdue">Overdue</option>
                  <option value="settled">Paid or received</option>
                  <option value="cancelled">Cancelled</option>
                </Select>

                <Select
                  label="Category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                >
                  <option value="">All categories</option>
                  {data.categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name} ({cat.nature})
                    </option>
                  ))}
                </Select>

                <Select
                  label="Account"
                  value={accountFilter}
                  onChange={(e) => setAccountFilter(e.target.value)}
                >
                  <option value="">All accounts</option>
                  {data.accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            {hasActiveFilters ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#242424] pt-3 text-xs text-[#A1A1AA]">
                <span role="status">
                  Showing {filteredTransactions.length} of{" "}
                  {data.transactions.length} entries
                </span>
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              </div>
            ) : null}
          </section>

          {/* Ledger */}
          {filteredTransactions.length === 0 ? (
            hasActiveFilters && data.transactions.length > 0 ? (
              <EmptyState
                icon={<Receipt className="h-5 w-5" />}
                title="No entries match these filters"
                description={`There are ${data.transactions.length} entries in ${formatMonthKeyLabel(data.monthKey)} outside these filters.`}
                action={
                  <Button variant="primary" onClick={clearFilters}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<Receipt className="h-5 w-5" />}
                title={`No entries in ${formatMonthKeyLabel(data.monthKey)}`}
                description="Add an expense or income, or choose another month above."
                action={
                  <Button
                    variant="primary"
                    onClick={() => setQuickEntryMode("expense")}
                  >
                    Add expense
                  </Button>
                }
              />
            )
          ) : (
            <section
              aria-label="Entries"
              aria-busy={loading}
              className="overflow-hidden rounded-lg border border-[#242424] bg-[#121212]"
            >
              <ul className="divide-y divide-[#242424]">
                {filteredTransactions.map((tx) => {
                  const isSettled = tx.status === "settled";
                  const isCancelled = tx.status === "cancelled";
                  const isIncome = tx.nature === "income";
                  const isHighlighted = tx.id === highlightedId;

                  return (
                    <li
                      key={tx.id}
                      ref={isHighlighted ? highlightedRowRef : undefined}
                      className={cn(
                        "flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-[#181818] sm:flex-row sm:items-center sm:justify-between sm:px-5",
                        isCancelled && "opacity-60",
                        isHighlighted && "bg-[#181818]",
                      )}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-medium text-[#F5F5F5]">
                            {tx.description}
                          </span>
                          <EntryStatusBadge
                            nature={tx.nature}
                            status={tx.derivedStatus}
                          />
                          {isHighlighted ? (
                            <Badge variant="outline">Last saved</Badge>
                          ) : null}
                          {tx.kind === "recurring_occurrence" ? (
                            <Badge variant="outline">Recurring</Badge>
                          ) : null}
                          {tx.kind === "refund" ? (
                            <Badge variant="info">Refund</Badge>
                          ) : null}
                          {tx.kind === "card_charge" ? (
                            <Badge variant="warning">Card fee/interest</Badge>
                          ) : null}
                          {tx.accountFundType === "restricted" ? (
                            <Badge variant="info">Restricted</Badge>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#8A8A93]">
                          <span className="font-mono text-[#A1A1AA]">
                            {formatFinanceDate(tx.transaction_date)}
                          </span>
                          <span>{tx.categoryName ?? "Uncategorized"}</span>
                          <span>{tx.accountName}</span>
                          <span className="capitalize">
                            {tx.payment_method.replace(/_/g, " ")}
                          </span>
                          <span>
                            Counts in {formatMonthKeyShort(tx.competence_month)}
                          </span>
                          {tx.due_date &&
                          (!isSettled || tx.due_date !== tx.transaction_date) ? (
                            <span>Due {formatFinanceDate(tx.due_date)}</span>
                          ) : null}
                          {tx.settlement_date ? (
                            <span className="text-[#4ADE80]">
                              {isIncome ? "Received" : "Paid"}{" "}
                              {formatFinanceDate(tx.settlement_date)}
                            </span>
                          ) : null}
                        </div>

                        {tx.cancellation_reason ? (
                          <p className="text-xs text-[#8A8A93]">
                            Reason: {tx.cancellation_reason}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                        <MoneyDisplay
                          cents={
                            tx.nature === "income"
                              ? tx.amount_cents
                              : -tx.amount_cents
                          }
                          tone={tx.nature === "income" ? "income" : "expense"}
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
                                onClick={() => setSettleTarget(tx)}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#4ADE80]" />
                                <span>{isIncome ? "Mark received" : "Mark paid"}</span>
                              </Button>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleUndoSettle(tx)}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>
                                  {isIncome ? "Mark not received" : "Mark not paid"}
                                </span>
                              </Button>
                            )}

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditTarget(tx)}
                              aria-label={`Edit ${tx.description}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </Button>

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setCancelTarget(tx)}
                              aria-label={`Cancel or refund ${tx.description}`}
                              title="Cancel or refund"
                            >
                              <Ban className="h-3.5 w-3.5 text-[#F87171]" />
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <p className="text-xs text-[#8A8A93]">
            Credit card purchases are listed in{" "}
            <Link
              href="/finance/cards"
              className="text-[#F5F5F5] underline underline-offset-4"
            >
              Credit Cards
            </Link>
            .
          </p>
        </div>
      ) : null}

      {tab === "accounts" ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#A1A1AA]">
              Free funds and restricted benefits are always tracked separately so vouchers never inflate available free cash.
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingAccount(null);
                setAccountModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add account / benefit</span>
            </Button>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-lg border border-[#242424] bg-[#121212]">
              <div className="flex items-center justify-between border-b border-[#242424] px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-[#F5F5F5]">
                    Free Funds
                  </h2>
                  <p className="mt-0.5 text-xs text-[#8A8A93]">
                    Checking accounts, cash, and unrestricted funds.
                  </p>
                </div>
                <div className="text-right">
                  <span className="block text-[11px] text-[#8A8A93]">
                    {data.balances.hasCompleteInitialBalance
                      ? "Available free balance"
                      : "Free recorded net flow"}
                  </span>
                  <MoneyDisplay
                    cents={
                      data.balances.hasCompleteInitialBalance
                        ? (data.balances.availableFreeBalanceCents ?? 0)
                        : data.balances.freeRecordedNetFlowCents
                    }
                    tone="auto"
                    className="text-sm font-semibold"
                  />
                </div>
              </div>
              {data.balances.freeAccounts.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#8A8A93]">
                  No free-fund accounts yet.
                </div>
              ) : (
                <div className="divide-y divide-[#242424]">
                  {data.balances.freeAccounts.map(renderAccountRow)}
                </div>
              )}
            </section>

            <section className="rounded-lg border border-[#242424] bg-[#121212]">
              <div className="flex items-center justify-between border-b border-[#242424] px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-[#F5F5F5]">
                    Restricted Benefits
                  </h2>
                  <p className="mt-0.5 text-xs text-[#8A8A93]">
                    Meal Voucher (VR), Food Voucher (VA), and Mobility allowances.
                  </p>
                </div>
                <div className="text-right">
                  <span className="block text-[11px] text-[#8A8A93]">
                    {data.balances.restrictedBalanceCents !== null
                      ? "Restricted balance"
                      : "Restricted net flow"}
                  </span>
                  <MoneyDisplay
                    cents={
                      data.balances.restrictedBalanceCents !== null
                        ? data.balances.restrictedBalanceCents
                        : data.balances.restrictedRecordedNetFlowCents
                    }
                    tone="auto"
                    className="text-sm font-semibold"
                  />
                </div>
              </div>
              {data.balances.restrictedAccounts.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#8A8A93]">
                  No restricted benefit wallets configured.
                </div>
              ) : (
                <div className="divide-y divide-[#242424]">
                  {data.balances.restrictedAccounts.map(renderAccountRow)}
                </div>
              )}
            </section>
          </div>
        </div>
      ) : null}

      {tab === "transfers" ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-[#A1A1AA]">
              Transfers move funds between your own accounts without inflating monthly income or expense totals.
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setTransferModalOpen(true)}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>New transfer</span>
            </Button>
          </div>

          {data.transfers.length === 0 ? (
            <EmptyState
              icon={<Wallet className="h-5 w-5" />}
              title="No transfers in this month"
              description="Move funds between your accounts when transferring money to pay bills or keep cash."
            />
          ) : (
            <section className="overflow-hidden rounded-lg border border-[#242424] bg-[#121212] divide-y divide-[#242424]">
              {data.transfers.map((tr) => (
                <div
                  key={tr.transferGroupId}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-3 px-5 py-4",
                    tr.status === "cancelled" && "opacity-60",
                  )}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[#F5F5F5]">
                        {tr.fromAccountName} → {tr.toAccountName}
                      </span>
                      <Badge
                        variant={
                          tr.status === "cancelled" ? "neutral" : "success"
                        }
                      >
                        {tr.status === "cancelled" ? "Cancelled" : "Completed"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-[#8A8A93]">
                      {tr.description} ·{" "}
                      <span className="font-mono">
                        {formatFinanceDate(tr.transferDate)}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <MoneyDisplay
                      cents={tr.amountCents}
                      className="text-sm font-semibold"
                    />
                    {tr.status !== "cancelled" ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCancelTransfer(tr.transferGroupId)}
                      >
                        <Ban className="h-3.5 w-3.5 text-[#F87171]" />
                        <span>Cancel</span>
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </section>
          )}
        </div>
      ) : null}

      {quickEntryMode ? (
        <FinanceQuickEntryModal
          open
          initialMode={quickEntryMode}
          onClose={() => setQuickEntryMode(null)}
          accounts={data.accounts}
          categories={data.categories}
          cards={cards}
          todayISO={data.todayISO}
          onSaved={showSavedEntry}
        />
      ) : null}

      {accountModalOpen ? (
        <AccountFormModal
          key={editingAccount?.id ?? "new-account"}
          open={accountModalOpen}
          onClose={() => {
            setAccountModalOpen(false);
            setEditingAccount(null);
          }}
          account={editingAccount}
          todayISO={data.todayISO}
          onSaved={refreshCurrentMonth}
        />
      ) : null}

      {transferModalOpen ? (
        <TransferModal
          open={transferModalOpen}
          onClose={() => setTransferModalOpen(false)}
          accounts={data.accounts}
          todayISO={data.todayISO}
          onSaved={refreshCurrentMonth}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteAccountTarget)}
        onClose={() => setDeleteAccountTarget(null)}
        onConfirm={handleDeleteAccount}
        title={`Delete "${deleteAccountTarget?.name ?? ""}"?`}
        description="Accounts with historical entries cannot be deleted directly; deactivate them instead to preserve historical integrity."
        confirmLabel="Delete account"
        loading={deletingAccount}
      />

      {settleTarget ? (
        <SettleTransactionModal
          key={settleTarget.id}
          tx={settleTarget}
          todayISO={data.todayISO}
          onClose={() => setSettleTarget(null)}
          onSaved={refreshCurrentMonth}
        />
      ) : null}

      {editTarget ? (
        <EditTransactionModal
          key={editTarget.id}
          tx={editTarget}
          accounts={data.accounts}
          categories={data.categories}
          onClose={() => setEditTarget(null)}
          onSaved={showSavedEntry}
        />
      ) : null}

      {cancelTarget ? (
        <CancelTransactionModal
          key={cancelTarget.id}
          tx={cancelTarget}
          todayISO={data.todayISO}
          onClose={() => setCancelTarget(null)}
          onSaved={refreshCurrentMonth}
        />
      ) : null}
    </div>
  );
}

function SettleTransactionModal({
  tx,
  todayISO,
  onClose,
  onSaved,
}: {
  tx: FinanceTransactionView;
  todayISO: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [amountText, setAmountText] = useState(
    formatCentsForInput(tx.amount_cents),
  );
  const [settlementDate, setSettlementDate] = useState(
    tx.settlement_date ?? todayISO,
  );
  const [notes, setNotes] = useState(tx.notes ?? "");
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
      const res = await fetch(`/api/finance/transactions/${tx.id}/settle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountCents,
          settlementDate,
          notes: notes.trim() || null,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to confirm settlement.");
      }
      toast({ variant: "success", title:
          tx.nature === "income" ? "Marked as received" : "Marked as paid" });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not save",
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
      title={tx.nature === "income" ? "Mark as received" : "Mark as paid"}
      description={`${tx.description} · counts in ${formatMonthKeyLabel(tx.competence_month)}`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label={tx.nature === "income" ? "Amount received (R$)" : "Amount paid (R$)"}
          required
          value={amountText}
          onChange={(e) => setAmountText(e.target.value)}
        />
        <Input
          label={tx.nature === "income" ? "Received on" : "Paid on"}
          type="date"
          required
          value={settlementDate}
          onChange={(e) => setSettlementDate(e.target.value)}
          hint="The entry still counts in its original month."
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
            {tx.nature === "income" ? "Mark as received" : "Mark as paid"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function CancelTransactionModal({
  tx,
  todayISO,
  onClose,
  onSaved,
}: {
  tx: FinanceTransactionView;
  todayISO: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const isSettled = tx.status === "settled";
  const [reason, setReason] = useState("");
  const [createRefund, setCreateRefund] = useState(isSettled);
  const [refundDate, setRefundDate] = useState(todayISO);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/finance/transactions/${tx.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: reason.trim() || null,
          createRefund: isSettled ? createRefund : false,
          refundDate: isSettled && createRefund ? refundDate : undefined,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to cancel entry.");
      }
      toast({
        variant: "success",
        title:
          isSettled && createRefund
            ? "Linked refund recorded"
            : "Entry cancelled",
      });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Operation failed",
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
      title={isSettled ? "Cancel or Refund Settled Entry" : "Cancel Pending Entry"}
      description="Settled entries are never silently deleted; they are cancelled with a reason or reversed via a linked refund."
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {isSettled ? (
          <div className="space-y-2 rounded-md border border-[#242424] bg-[#0E0E0E] p-3">
            <label className="flex items-start gap-2 text-xs text-[#F5F5F5] cursor-pointer">
              <input
                type="checkbox"
                checked={createRefund}
                onChange={(e) => setCreateRefund(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#363636] bg-[#121212]"
              />
              <span>
                Record linked refund (preserves original settled row and creates an offsetting refund entry)
              </span>
            </label>
            {createRefund ? (
              <Input
                label="Refund date"
                type="date"
                value={refundDate}
                onChange={(e) => setRefundDate(e.target.value)}
              />
            ) : null}
          </div>
        ) : null}

        <Textarea
          label="Reason (optional)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why is this entry being cancelled or refunded?"
        />

        <div className="flex items-center justify-end gap-2 border-t border-[#242424] pt-4">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Close
          </Button>
          <Button type="submit" variant="danger" loading={saving}>
            {isSettled && createRefund ? "Record refund" : "Confirm cancel"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
