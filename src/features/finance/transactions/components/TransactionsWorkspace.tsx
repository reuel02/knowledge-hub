"use client";

import React, { useCallback, useState } from "react";
import {
  ArrowLeftRight,
  Ban,
  CheckCircle2,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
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
import { useToast } from "@/hooks/useToast";
import { cn } from "@/utils/cn";
import { AccountFormModal } from "../../components/AccountFormModal";
import { FinanceQuickEntryModal } from "../../components/FinanceQuickEntryModal";
import { MoneyDisplay } from "../../components/MoneyDisplay";
import { MonthSelectorBar } from "../../components/MonthSelectorBar";
import { TransferModal } from "../../components/TransferModal";
import { formatFinanceDate } from "../../domain/dates";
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
  FinanceTransactionView,
  PaymentMethod,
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
}: {
  initialData: TransactionsWorkspaceData;
  currentMonthKey: string;
  cards: FinanceCreditCardRow[];
  initialTab?: ActiveTab;
  initialCategoryFilter?: string;
  initialAccountFilter?: string;
  initialStatusFilter?: string;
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

  // Modals
  const [quickEntryOpen, setQuickEntryOpen] = useState(false);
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

  const handleUndoSettle = async (tx: FinanceTransactionView) => {
    try {
      const res = await fetch(`/api/finance/transactions/${tx.id}/undo`, {
        method: "POST",
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to undo confirmation.");
      }
      toast({ variant: "success", title: "Reverted to pending" });
      await refreshCurrentMonth();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not undo settlement",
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

  const statusBadge = (status: DerivedTransactionStatus) => {
    switch (status) {
      case "settled":
        return <Badge variant="success">Settled</Badge>;
      case "overdue":
        return <Badge variant="danger">Overdue</Badge>;
      case "cancelled":
        return <Badge variant="neutral">Cancelled</Badge>;
      default:
        return <Badge variant="warning">Pending</Badge>;
    }
  };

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
        title="Transactions & Accounts"
        description="Track direct income and expenses with separate Accrual (competence) and Cash (settlement) views, accounts, and transfers."
        actions={
          <>
            <MonthSelectorBar
              monthKey={data.monthKey}
              currentMonthKey={currentMonthKey}
              onChangeMonth={fetchMonthData}
              disabled={loading}
            />
            <Button
              variant="secondary"
              onClick={() => setTransferModalOpen(true)}
            >
              <ArrowLeftRight className="h-4 w-4" />
              <span>Transfer</span>
            </Button>
            <Button variant="primary" onClick={() => setQuickEntryOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>New entry</span>
            </Button>
          </>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242424] pb-3">
        <div className="inline-flex rounded-md border border-[#242424] bg-[#121212] p-1">
          {(
            [
              { id: "entries", label: `Entries (${filteredTransactions.length})` },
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
      </div>

      {tab === "entries" ? (
        <div className="space-y-6">
          {/* Accrual vs Cash Strip (never mixed) */}
          <section className="grid divide-y divide-[#242424] rounded-lg border border-[#242424] bg-[#121212] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
            <div className="p-4">
              <span className="block text-xs text-[#8A8A93]">
                Planned Income · Accrual
              </span>
              <MoneyDisplay
                cents={data.accrualSummary.plannedIncomeCents}
                tone="income"
                className="mt-1.5 text-xl font-semibold"
              />
            </div>
            <div className="p-4">
              <span className="block text-xs text-[#8A8A93]">
                Received Income · Cash
              </span>
              <MoneyDisplay
                cents={data.cashSummary.receivedIncomeCents}
                tone="income"
                className="mt-1.5 text-xl font-semibold"
              />
            </div>
            <div className="p-4">
              <span className="block text-xs text-[#8A8A93]">
                Committed Direct Expenses · Accrual
              </span>
              <MoneyDisplay
                cents={data.accrualSummary.committedExpensesCents}
                tone="expense"
                className="mt-1.5 text-xl font-semibold"
              />
            </div>
            <div className="p-4">
              <span className="block text-xs text-[#8A8A93]">
                Paid Direct Expenses · Cash
              </span>
              <MoneyDisplay
                cents={data.cashSummary.paidExpensesCents}
                tone="expense"
                className="mt-1.5 text-xl font-semibold"
              />
            </div>
          </section>

          {/* Filters */}
          <section className="grid gap-3 rounded-lg border border-[#242424] bg-[#121212] p-4 sm:grid-cols-2 lg:grid-cols-5">
            <Input
              label="Search"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Description, note..."
            />

            <Select
              label="Nature"
              value={natureFilter}
              onChange={(e) => setNatureFilter(e.target.value)}
            >
              <option value="">All natures</option>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </Select>

            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="overdue">Overdue</option>
              <option value="settled">Settled</option>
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
              label="Origin / Account"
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
          </section>

          {/* Ledger */}
          {filteredTransactions.length === 0 ? (
            <EmptyState
              icon={<Receipt className="h-5 w-5" />}
              title="No direct entries for this view"
              description="Record an income or expense entry, or adjust your month and filters."
              action={
                <Button variant="primary" onClick={() => setQuickEntryOpen(true)}>
                  Record first entry
                </Button>
              }
            />
          ) : (
            <section className="overflow-hidden rounded-lg border border-[#242424] bg-[#121212]">
              <div className="divide-y divide-[#242424]">
                {filteredTransactions.map((tx) => {
                  const isSettled = tx.status === "settled";
                  const isCancelled = tx.status === "cancelled";

                  return (
                    <div
                      key={tx.id}
                      className={cn(
                        "flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#181818] sm:flex-row sm:items-center sm:justify-between",
                        isCancelled && "opacity-60",
                      )}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-medium text-[#F5F5F5]">
                            {tx.description}
                          </span>
                          {statusBadge(tx.derivedStatus)}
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
                          <span>{tx.categoryName ?? "Uncategorized"}</span>
                          <span>·</span>
                          <span>{tx.accountName}</span>
                          <span>·</span>
                          <span>{tx.payment_method.replace(/_/g, " ")}</span>
                          <span>·</span>
                          <span className="font-mono">
                            Comp {tx.competence_month}
                          </span>
                          {tx.due_date ? (
                            <>
                              <span>·</span>
                              <span className="font-mono">
                                Due {formatFinanceDate(tx.due_date)}
                              </span>
                            </>
                          ) : null}
                          {tx.settlement_date ? (
                            <>
                              <span>·</span>
                              <span className="font-mono text-[#4ADE80]">
                                Cash {formatFinanceDate(tx.settlement_date)}
                              </span>
                            </>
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
                                <span>Confirm</span>
                              </Button>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleUndoSettle(tx)}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>Undo</span>
                              </Button>
                            )}

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditTarget(tx)}
                              aria-label={`Edit ${tx.description}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setCancelTarget(tx)}
                              aria-label={`Cancel ${tx.description}`}
                            >
                              <Ban className="h-3.5 w-3.5 text-[#F87171]" />
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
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

      {quickEntryOpen ? (
        <FinanceQuickEntryModal
          open={quickEntryOpen}
          onClose={() => setQuickEntryOpen(false)}
          accounts={data.accounts}
          categories={data.categories}
          cards={cards}
          todayISO={data.todayISO}
          onSaved={refreshCurrentMonth}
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
          onSaved={refreshCurrentMonth}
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
      toast({ variant: "success", title: "Entry confirmed in Cash" });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Settlement failed",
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
      title={`Confirm ${tx.nature === "income" ? "Receipt" : "Payment"}`}
      description={`${tx.description} · Competence ${tx.competence_month}`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Actual settled amount (R$)"
          required
          value={amountText}
          onChange={(e) => setAmountText(e.target.value)}
        />
        <Input
          label="Settlement date (Cash)"
          type="date"
          required
          value={settlementDate}
          onChange={(e) => setSettlementDate(e.target.value)}
          hint="Cash flow is recorded on this date while keeping competence linked to the original month."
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
            Confirm settlement
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function EditTransactionModal({
  tx,
  accounts,
  categories,
  onClose,
  onSaved,
}: {
  tx: FinanceTransactionView;
  accounts: FinanceAccountRow[];
  categories: Array<{ id: string; name: string; nature: FinanceNature; is_archived: boolean }>;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [description, setDescription] = useState(tx.description);
  const [amountText, setAmountText] = useState(
    formatCentsForInput(tx.amount_cents),
  );
  const [categoryId, setCategoryId] = useState(tx.category_id ?? "");
  const [accountId, setAccountId] = useState(tx.account_id);
  const [transactionDate, setTransactionDate] = useState(tx.transaction_date);
  const [competenceMonth, setCompetenceMonth] = useState(tx.competence_month);
  const [dueDate, setDueDate] = useState(tx.due_date ?? tx.transaction_date);
  const [settlementDate, setSettlementDate] = useState(
    tx.settlement_date ?? tx.transaction_date,
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    tx.payment_method,
  );
  const [notes, setNotes] = useState(tx.notes ?? "");
  const [saving, setSaving] = useState(false);

  const sameNatureCategories = categories.filter(
    (c) => c.nature === tx.nature && (!c.is_archived || c.id === tx.category_id),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseCurrencyInputToCents(amountText);
    if (!amountCents || amountCents <= 0) {
      toast({ variant: "error", title: "Enter a valid positive BRL amount" });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/finance/transactions/${tx.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: description.trim(),
          amountCents,
          categoryId,
          accountId,
          competenceMonth,
          transactionDate,
          dueDate: dueDate || null,
          settlementDate: tx.status === "settled" ? settlementDate : undefined,
          paymentMethod,
          notes: notes.trim() || null,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to update entry.");
      }
      toast({ variant: "success", title: "Entry updated" });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not update entry",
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
      title="Edit Entry"
      description={
        tx.kind === "recurring_occurrence"
          ? "Edits only this occurrence without changing the recurring rule or other months."
          : undefined
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              label="Description"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <Input
            label="Amount (R$)"
            required
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            {sameNatureCategories.map((c) => (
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
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            label="Entry date"
            type="date"
            required
            value={transactionDate}
            onChange={(e) => setTransactionDate(e.target.value)}
          />
          <Input
            label="Competence month"
            type="month"
            required
            value={competenceMonth}
            onChange={(e) => setCompetenceMonth(e.target.value)}
          />
          <Input
            label="Due date"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Payment method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
          >
            <option value="pix">Pix</option>
            <option value="debit">Debit Card</option>
            <option value="cash">Cash</option>
            <option value="benefit">Benefit Voucher</option>
            <option value="bank_transfer">Bank Transfer</option>
            <option value="boleto">Boleto</option>
            <option value="other">Other</option>
          </Select>

          {tx.status === "settled" ? (
            <Input
              label="Settlement date (Cash)"
              type="date"
              required
              value={settlementDate}
              onChange={(e) => setSettlementDate(e.target.value)}
            />
          ) : null}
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
            Save changes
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
