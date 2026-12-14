"use client";

import React, { useCallback, useState } from "react";
import {
  Ban,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Pencil,
  Plus,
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
import { FinanceQuickEntryModal } from "../../components/FinanceQuickEntryModal";
import { InstallmentProjectionChart } from "../../components/InstallmentProjectionChart";
import { MoneyDisplay } from "../../components/MoneyDisplay";
import { MonthSelectorBar } from "../../components/MonthSelectorBar";
import {
  computeFifoAllocations,
  validateExplicitAllocations,
} from "../../domain/credit-cards";
import { formatFinanceDate } from "../../domain/dates";
import {
  formatCentsForInput,
  formatCurrencyBRL,
  parseCurrencyInputToCents,
} from "../../domain/money";
import type {
  CardPurchaseSummary,
  FinanceAccountRow,
  FinanceCategoryRow,
  FinanceCreditCardRow,
  InstallmentView,
  InvoiceSummary,
  PaymentAllocationMode,
} from "../../domain/types";
import type { CardsWorkspaceData } from "../../services/cards.service";

export function CardsWorkspace({
  initialData,
  currentMonthKey,
  allAccounts,
  allCategories,
}: {
  initialData: CardsWorkspaceData;
  currentMonthKey: string;
  allAccounts: FinanceAccountRow[];
  allCategories: FinanceCategoryRow[];
}) {
  const { toast } = useToast();
  const [data, setData] = useState<CardsWorkspaceData>(initialData);
  const [loading, setLoading] = useState(false);

  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<FinanceCreditCardRow | null>(
    null,
  );
  const [deleteCardTarget, setDeleteCardTarget] =
    useState<FinanceCreditCardRow | null>(null);
  const [deletingCard, setDeletingCard] = useState(false);

  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  const [paymentModalState, setPaymentModalState] = useState<{
    invoice: InvoiceSummary;
    initialMode: PaymentAllocationMode;
    preselectInstallmentId?: string;
  } | null>(null);
  const [reverseTarget, setReverseTarget] = useState<{
    paymentId: string;
    amountCents: number;
  } | null>(null);
  const [cardChargeTarget, setCardChargeTarget] =
    useState<InvoiceSummary | null>(null);

  const [editInstTarget, setEditInstTarget] = useState<InstallmentView | null>(
    null,
  );
  const [cancelPurchaseTarget, setCancelPurchaseTarget] =
    useState<CardPurchaseSummary | null>(null);
  const [expandedPurchaseIds, setExpandedPurchaseIds] = useState<Set<string>>(
    () => new Set(),
  );

  const fetchMonth = useCallback(
    async (monthKey: string) => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/finance/cards?month=${encodeURIComponent(monthKey)}`,
        );
        if (!res.ok) throw new Error("Failed to load credit cards.");
        const next = (await res.json()) as CardsWorkspaceData;
        setData(next);
      } catch (err) {
        toast({
          variant: "error",
          title: "Could not load cards data",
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

  const handleDeleteCard = async () => {
    if (!deleteCardTarget) return;
    setDeletingCard(true);
    try {
      const res = await fetch(`/api/finance/cards/${deleteCardTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to delete card.");
      }
      toast({ variant: "success", title: "Credit card deleted" });
      setDeleteCardTarget(null);
      await refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Cannot delete card",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeletingCard(false);
    }
  };

  const toggleExpandPurchase = (id: string) => {
    setExpandedPurchaseIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const invoiceStatusBadge = (inv: InvoiceSummary) => {
    switch (inv.status) {
      case "paid":
        return <Badge variant="success">Paid</Badge>;
      case "partially_paid":
        return <Badge variant="warning">Partially paid</Badge>;
      case "closed":
        return <Badge variant="outline">Closed</Badge>;
      default:
        return <Badge variant="info">Open</Badge>;
    }
  };

  const accountById = new Map(data.freeAccounts.map((a) => [a.id, a]));

  return (
    <div className="space-y-8">
      <PageHeader
        title="Credit Cards & Installments"
        description="Track statements, deterministic installment splits, partial/FIFO/explicit payments, and payment reversals without double counting."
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
              onClick={() => {
                setEditingCard(null);
                setCardModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              <span>Add card</span>
            </Button>
            <Button
              variant="primary"
              disabled={data.cards.filter((c) => c.is_active).length === 0}
              onClick={() => setPurchaseModalOpen(true)}
            >
              <Plus className="h-4 w-4" />
              <span>New card purchase</span>
            </Button>
          </>
        }
      />

      {data.cards.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="h-5 w-5" />}
          title="No credit cards configured"
          description="Add a card with its closing day, due day, and free payment account. No card numbers or sensitive codes are requested."
          action={
            <Button
              variant="primary"
              onClick={() => {
                setEditingCard(null);
                setCardModalOpen(true);
              }}
            >
              Add first credit card
            </Button>
          }
        />
      ) : (
        <>
          {/* Cards Strip */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.cards.map((card) => {
              const usage = data.cardLimitUsageByCardId[card.id] ?? {
                committedCents: 0,
                limitCents: card.credit_limit_cents,
                utilizationPercent: null,
              };
              const payAcc = accountById.get(card.payment_account_id);

              return (
                <div
                  key={card.id}
                  className={cn(
                    "rounded-lg border border-[#242424] bg-[#121212] p-5",
                    !card.is_active && "opacity-65",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold text-[#F5F5F5]">
                          {card.name}
                        </h2>
                        {!card.is_active ? (
                          <Badge variant="neutral">Inactive</Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 font-mono text-xs text-[#8A8A93]">
                        Closes day {card.closing_day} · Due day {card.due_day}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditingCard(card);
                          setCardModalOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteCardTarget(card)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[#F87171]" />
                      </Button>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2 border-t border-[#242424] pt-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#8A8A93]">Open commitments</span>
                      <MoneyDisplay
                        cents={usage.committedCents}
                        className="font-semibold"
                      />
                    </div>
                    {usage.limitCents !== null ? (
                      <>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#8A8A93]">Limit</span>
                          <span className="font-mono text-[#A1A1AA]">
                            {formatCurrencyBRL(usage.limitCents)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1C1C1C]">
                          <div
                            className={cn(
                              "h-full transition-all",
                              (usage.utilizationPercent ?? 0) > 90
                                ? "bg-[#EF4444]"
                                : "bg-[#FFFFFF]",
                            )}
                            style={{
                              width: `${Math.min(usage.utilizationPercent ?? 0, 100)}%`,
                            }}
                          />
                        </div>
                      </>
                    ) : null}
                    <p className="text-[11px] text-[#8A8A93]">
                      Paid from: {payAcc?.name ?? "Free account"}
                    </p>
                  </div>
                </div>
              );
            })}
          </section>

          {/* Monthly Invoices */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
                  Statements for {data.monthKey}
                </h2>
                <p className="mt-0.5 text-xs text-[#8A8A93]">
                  Manual settlement records actual cash outflow and never assumes automated bank confirmation.
                </p>
              </div>
            </div>

            {data.monthlyInvoices.length === 0 ? (
              <EmptyState
                icon={<CreditCard className="h-5 w-5" />}
                title={`No statement installments in ${data.monthKey}`}
                description="Installments attributed to this billing month will appear here automatically."
              />
            ) : (
              <div className="space-y-6">
                {data.monthlyInvoices.map((inv) => (
                  <div
                    key={inv.invoice.id}
                    className="rounded-lg border border-[#242424] bg-[#121212]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#242424] px-5 py-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-[#F5F5F5]">
                            {inv.card.name} · {inv.invoice.billing_month}
                          </h3>
                          {invoiceStatusBadge(inv)}
                          {inv.isOverdue ? (
                            <Badge variant="danger">Overdue</Badge>
                          ) : null}
                        </div>
                        <p className="mt-1 font-mono text-xs text-[#8A8A93]">
                          Closes {formatFinanceDate(inv.invoice.closing_date)} · Due{" "}
                          {formatFinanceDate(inv.invoice.due_date)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {inv.remainingCents > 0 ? (
                          <>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                setPaymentModalState({
                                  invoice: inv,
                                  initialMode: "fifo",
                                })
                              }
                            >
                              Partial payment
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() =>
                                setPaymentModalState({
                                  invoice: inv,
                                  initialMode: "full",
                                })
                              }
                            >
                              Pay full ({formatCurrencyBRL(inv.remainingCents)})
                            </Button>
                          </>
                        ) : null}

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setCardChargeTarget(inv)}
                        >
                          + Interest / fee
                        </Button>
                      </div>
                    </div>

                    {/* Statement totals bar */}
                    <div className="grid divide-y divide-[#242424] border-b border-[#242424] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                      <div className="px-5 py-3">
                        <span className="block text-xs text-[#8A8A93]">
                          Committed
                        </span>
                        <MoneyDisplay
                          cents={inv.totalCents}
                          className="mt-1 text-sm font-semibold"
                        />
                      </div>
                      <div className="px-5 py-3">
                        <span className="block text-xs text-[#8A8A93]">Paid</span>
                        <MoneyDisplay
                          cents={inv.paidCents}
                          tone="income"
                          className="mt-1 text-sm font-semibold"
                        />
                      </div>
                      <div className="px-5 py-3">
                        <span className="block text-xs text-[#8A8A93]">
                          Remaining Balance
                        </span>
                        <MoneyDisplay
                          cents={inv.remainingCents}
                          tone={inv.remainingCents > 0 ? "expense" : "neutral"}
                          className="mt-1 text-sm font-semibold"
                        />
                      </div>
                    </div>

                    {/* Installments in this statement */}
                    <div className="divide-y divide-[#242424]">
                      {inv.installments.map((inst) => (
                        <div
                          key={inst.id}
                          className={cn(
                            "flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm",
                            inst.status === "cancelled" && "opacity-55",
                          )}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-[#F5F5F5]">
                                {inst.purchaseDescription}
                              </span>
                              <Badge variant="outline">
                                {inst.installment_number}/{inst.installment_total}
                              </Badge>
                              <Badge variant="neutral">
                                {inst.categoryName}
                              </Badge>
                              {inst.status === "settled" ? (
                                <Badge variant="success">Settled</Badge>
                              ) : inst.status === "cancelled" ? (
                                <Badge variant="neutral">Cancelled</Badge>
                              ) : inst.paid_amount_cents > 0 ? (
                                <Badge variant="warning">Partial</Badge>
                              ) : (
                                <Badge variant="neutral">Pending</Badge>
                              )}
                            </div>
                            {inst.paid_amount_cents > 0 &&
                            inst.status === "pending" ? (
                              <p className="mt-0.5 font-mono text-xs text-[#8A8A93]">
                                Paid {formatCurrencyBRL(inst.paid_amount_cents)} · Remaining{" "}
                                {formatCurrencyBRL(inst.remainingCents)}
                              </p>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-3">
                            <MoneyDisplay
                              cents={inst.amount_cents}
                              className="font-semibold"
                            />
                            {inst.status === "pending" &&
                            inst.remainingCents > 0 ? (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  setPaymentModalState({
                                    invoice: inv,
                                    initialMode: "explicit",
                                    preselectInstallmentId: inst.id,
                                  })
                                }
                              >
                                Pay item
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Payment History & Reversals */}
                    {inv.payments.length > 0 ? (
                      <div className="border-t border-[#242424] bg-[#0E0E0E] px-5 py-3">
                        <span className="block text-xs font-medium text-[#A1A1AA] mb-2">
                          Payment history
                        </span>
                        <div className="space-y-2">
                          {inv.payments.map((pay) => (
                            <div
                              key={pay.id}
                              className={cn(
                                "flex flex-wrap items-center justify-between gap-2 text-xs",
                                pay.status === "reversed" && "opacity-60",
                              )}
                            >
                              <div className="flex flex-wrap items-center gap-2 text-[#A1A1AA]">
                                <span className="font-mono">
                                  {formatFinanceDate(pay.payment_date)}
                                </span>
                                <span>·</span>
                                <span>{pay.accountName}</span>
                                <span>·</span>
                                <Badge variant="outline">
                                  {pay.allocation_mode}
                                </Badge>
                                {pay.status === "reversed" ? (
                                  <Badge variant="danger">
                                    Reversed
                                    {pay.reversal_reason
                                      ? `: ${pay.reversal_reason}`
                                      : ""}
                                  </Badge>
                                ) : null}
                              </div>
                              <div className="flex items-center gap-2">
                                <MoneyDisplay
                                  cents={pay.amount_cents}
                                  tone={
                                    pay.status === "reversed"
                                      ? "neutral"
                                      : "income"
                                  }
                                />
                                {pay.status === "active" ? (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      setReverseTarget({
                                        paymentId: pay.id,
                                        amountCents: pay.amount_cents,
                                      })
                                    }
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    <span>Reverse</span>
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 6-Month Commitment Projection */}
          <InstallmentProjectionChart points={data.projection} />

          {/* Active & Historical Card Purchases */}
          <section className="rounded-lg border border-[#242424] bg-[#121212]">
            <div className="flex items-center justify-between border-b border-[#242424] px-5 py-4">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
                  Installment Commitments
                </h2>
                <p className="mt-0.5 text-xs text-[#8A8A93]">
                  Inspect progress, edit unpaid future installments, or cancel remaining unpaid installments while keeping settled history.
                </p>
              </div>
              <Badge variant="neutral">{data.activePurchases.length}</Badge>
            </div>

            {data.activePurchases.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#8A8A93]">
                No credit card purchases recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-[#242424]">
                {data.activePurchases.map((item) => {
                  const expanded = expandedPurchaseIds.has(item.purchase.id);

                  return (
                    <div key={item.purchase.id} className="px-5 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                toggleExpandPurchase(item.purchase.id)
                              }
                              className="inline-flex items-center gap-1.5 text-left text-sm font-medium text-[#F5F5F5] hover:underline cursor-pointer"
                            >
                              {expanded ? (
                                <ChevronUp className="h-3.5 w-3.5 text-[#8A8A93]" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5 text-[#8A8A93]" />
                              )}
                              <span>{item.purchase.description}</span>
                            </button>
                            <Badge variant="outline">
                              {item.paidInstallmentsCount}/
                              {item.purchase.installment_count} settled
                            </Badge>
                            {item.purchase.status !== "active" ? (
                              <Badge variant="neutral">
                                {item.purchase.status.replace("_", " ")}
                              </Badge>
                            ) : null}
                          </div>
                          <p className="text-xs text-[#8A8A93]">
                            {item.cardName} · {item.categoryName} · Purchased{" "}
                            <span className="font-mono">
                              {formatFinanceDate(item.purchase.purchase_date)}
                            </span>{" "}
                            · First bill{" "}
                            <span className="font-mono">
                              {item.purchase.first_billing_month}
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-4">
                          <div className="text-right">
                            <span className="block text-[11px] text-[#8A8A93]">
                              Original / Pending
                            </span>
                            <span className="font-mono text-sm font-semibold tabular-nums text-[#F5F5F5]">
                              {formatCurrencyBRL(
                                item.purchase.total_amount_cents,
                              )}{" "}
                              <span className="text-xs font-normal text-[#8A8A93]">
                                / {formatCurrencyBRL(item.remainingAmountCents)}
                              </span>
                            </span>
                          </div>

                          {item.remainingInstallmentsCount > 0 ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setCancelPurchaseTarget(item)}
                              title="Cancel unpaid installments"
                            >
                              <Ban className="h-3.5 w-3.5 text-[#F87171]" />
                            </Button>
                          ) : null}
                        </div>
                      </div>

                      {expanded ? (
                        <div className="mt-3 divide-y divide-[#242424] rounded-md border border-[#242424] bg-[#0E0E0E]">
                          {item.installments.map((inst) => (
                            <div
                              key={inst.id}
                              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs"
                            >
                              <div className="flex items-center gap-2 text-[#A1A1AA]">
                                <span className="font-mono text-[#F5F5F5]">
                                  {inst.installment_number}/
                                  {inst.installment_total}
                                </span>
                                <span className="font-mono">
                                  Bill {inst.billing_month}
                                </span>
                                <span className="font-mono">
                                  Due {formatFinanceDate(inst.due_date)}
                                </span>
                                <Badge
                                  variant={
                                    inst.status === "settled"
                                      ? "success"
                                      : inst.status === "cancelled"
                                        ? "neutral"
                                        : "warning"
                                  }
                                >
                                  {inst.status}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-2">
                                <MoneyDisplay cents={inst.amount_cents} />
                                {inst.status === "pending" &&
                                inst.paid_amount_cents === 0 ? (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setEditInstTarget(inst)}
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {cardModalOpen ? (
        <CreditCardFormModal
          key={editingCard?.id ?? "new-card"}
          open={cardModalOpen}
          card={editingCard}
          freeAccounts={data.freeAccounts}
          onClose={() => {
            setCardModalOpen(false);
            setEditingCard(null);
          }}
          onSaved={refresh}
        />
      ) : null}

      {purchaseModalOpen ? (
        <FinanceQuickEntryModal
          open={purchaseModalOpen}
          onClose={() => setPurchaseModalOpen(false)}
          accounts={allAccounts}
          categories={allCategories}
          cards={data.cards}
          todayISO={data.todayISO}
          initialMode="card_purchase"
          onSaved={refresh}
        />
      ) : null}

      {paymentModalState ? (
        <InvoicePaymentModal
          key={`${paymentModalState.invoice.invoice.id}:${paymentModalState.initialMode}:${paymentModalState.preselectInstallmentId ?? "all"}`}
          invoice={paymentModalState.invoice}
          initialMode={paymentModalState.initialMode}
          preselectInstallmentId={paymentModalState.preselectInstallmentId}
          freeAccounts={data.freeAccounts}
          todayISO={data.todayISO}
          onClose={() => setPaymentModalState(null)}
          onSaved={refresh}
        />
      ) : null}

      {reverseTarget ? (
        <ReversePaymentModal
          key={reverseTarget.paymentId}
          paymentId={reverseTarget.paymentId}
          amountCents={reverseTarget.amountCents}
          onClose={() => setReverseTarget(null)}
          onSaved={refresh}
        />
      ) : null}

      {cardChargeTarget ? (
        <CardChargeModal
          key={cardChargeTarget.invoice.id}
          invoice={cardChargeTarget}
          expenseCategories={data.expenseCategories}
          freeAccounts={data.freeAccounts}
          todayISO={data.todayISO}
          onClose={() => setCardChargeTarget(null)}
          onSaved={refresh}
        />
      ) : null}

      {editInstTarget ? (
        <EditInstallmentModal
          key={editInstTarget.id}
          installment={editInstTarget}
          onClose={() => setEditInstTarget(null)}
          onSaved={refresh}
        />
      ) : null}

      {cancelPurchaseTarget ? (
        <CancelCardPurchaseModal
          key={cancelPurchaseTarget.purchase.id}
          purchase={cancelPurchaseTarget}
          onClose={() => setCancelPurchaseTarget(null)}
          onSaved={refresh}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteCardTarget)}
        onClose={() => setDeleteCardTarget(null)}
        onConfirm={handleDeleteCard}
        title={`Delete card "${deleteCardTarget?.name ?? ""}"?`}
        description="Cards with recorded purchases cannot be deleted directly; deactivate them instead."
        confirmLabel="Delete card"
        loading={deletingCard}
      />
    </div>
  );
}

function CreditCardFormModal({
  open,
  onClose,
  card,
  freeAccounts,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  card: FinanceCreditCardRow | null;
  freeAccounts: FinanceAccountRow[];
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [name, setName] = useState(card?.name ?? "");
  const [closingDay, setClosingDay] = useState(
    card ? String(card.closing_day) : "25",
  );
  const [dueDay, setDueDay] = useState(card ? String(card.due_day) : "5");
  const [paymentAccountId, setPaymentAccountId] = useState(
    card?.payment_account_id ?? freeAccounts[0]?.id ?? "",
  );
  const [limitText, setLimitText] = useState(
    card?.credit_limit_cents !== null && card?.credit_limit_cents !== undefined
      ? formatCentsForInput(card.credit_limit_cents)
      : "",
  );
  const [isActive, setIsActive] = useState(card?.is_active ?? true);
  const [notes, setNotes] = useState(card?.notes ?? "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cDay = Number.parseInt(closingDay, 10);
    const dDay = Number.parseInt(dueDay, 10);
    if (
      !Number.isInteger(cDay) ||
      cDay < 1 ||
      cDay > 31 ||
      !Number.isInteger(dDay) ||
      dDay < 1 ||
      dDay > 31
    ) {
      toast({ variant: "error", title: "Days must be between 1 and 31" });
      return;
    }

    let creditLimitCents: number | null = null;
    if (limitText.trim()) {
      const parsed = parseCurrencyInputToCents(limitText);
      if (parsed === null) {
        toast({ variant: "error", title: "Invalid credit limit amount" });
        return;
      }
      creditLimitCents = parsed;
    }

    setSaving(true);
    try {
      const url = card ? `/api/finance/cards/${card.id}` : "/api/finance/cards";
      const method = card ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          closingDay: cDay,
          dueDay: dDay,
          paymentAccountId,
          creditLimitCents,
          isActive,
          notes: notes.trim() || null,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to save card.");
      }
      toast({
        variant: "success",
        title: card ? "Credit card updated" : "Credit card created",
      });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not save card",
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
      title={card ? "Edit Credit Card" : "Add Credit Card"}
      description="No card numbers, CVV, or passwords are stored. Closing-day purchases roll to the next statement by default."
    >
      {freeAccounts.length === 0 ? (
        <p className="text-sm text-[#FBBF24]">
          Create at least one free-funds account (such as Checking Account) before adding a credit card.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Card label"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Nubank, Itaú Black"
          />

          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Closing day (1–31)"
              type="number"
              min={1}
              max={31}
              required
              value={closingDay}
              onChange={(e) => setClosingDay(e.target.value)}
            />
            <Input
              label="Due day (1–31)"
              type="number"
              min={1}
              max={31}
              required
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
            />
            <Input
              label="Limit (R$, optional)"
              value={limitText}
              onChange={(e) => setLimitText(e.target.value)}
              placeholder="5000,00"
            />
          </div>

          <Select
            label="Default payment account (Free Funds only)"
            value={paymentAccountId}
            onChange={(e) => setPaymentAccountId(e.target.value)}
          >
            {freeAccounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name}
              </option>
            ))}
          </Select>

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
            <span>Active card</span>
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-[#242424] pt-4">
            <Button variant="ghost" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {card ? "Save changes" : "Create card"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function InvoicePaymentModal({
  invoice,
  initialMode,
  preselectInstallmentId,
  freeAccounts,
  todayISO,
  onClose,
  onSaved,
}: {
  invoice: InvoiceSummary;
  initialMode: PaymentAllocationMode;
  preselectInstallmentId?: string;
  freeAccounts: FinanceAccountRow[];
  todayISO: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const pendingInstallments = invoice.installments.filter(
    (i) => i.status === "pending" && i.remainingCents > 0,
  );
  const preselectedInst = pendingInstallments.find(
    (i) => i.id === preselectInstallmentId,
  );

  const [mode, setMode] = useState<PaymentAllocationMode>(initialMode);
  const [accountId, setAccountId] = useState(
    invoice.card.payment_account_id || freeAccounts[0]?.id || "",
  );
  const [paymentDate, setPaymentDate] = useState(todayISO);
  const [amountText, setAmountText] = useState(
    preselectedInst
      ? formatCentsForInput(preselectedInst.remainingCents)
      : formatCentsForInput(invoice.remainingCents),
  );
  const [explicitMap, setExplicitMap] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const inst of pendingInstallments) {
      map[inst.id] =
        preselectedInst && inst.id === preselectedInst.id
          ? formatCentsForInput(inst.remainingCents)
          : "";
    }
    return map;
  });
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const parsedExplicit = Object.entries(explicitMap)
    .map(([installmentId, raw]) => ({
      installmentId,
      amountCents: raw.trim() ? parseCurrencyInputToCents(raw) ?? 0 : 0,
    }))
    .filter((item) => item.amountCents > 0);

  const explicitTotalCents = parsedExplicit.reduce(
    (sum, item) => sum + item.amountCents,
    0,
  );

  const effectiveAmountCents =
    mode === "full"
      ? invoice.remainingCents
      : mode === "explicit"
        ? explicitTotalCents
        : parseCurrencyInputToCents(amountText) ?? 0;

  let fifoPreview: Array<{ installmentId: string; amountCents: number }> = [];
  let fifoError: string | null = null;
  if (mode === "fifo") {
    if (effectiveAmountCents <= 0) {
      fifoError = "Enter a positive BRL amount.";
    } else if (effectiveAmountCents > invoice.remainingCents) {
      fifoError = "Payment cannot exceed remaining invoice balance.";
    } else {
      try {
        fifoPreview = computeFifoAllocations(
          pendingInstallments,
          effectiveAmountCents,
        );
      } catch (err) {
        fifoError = err instanceof Error ? err.message : "Invalid allocation";
      }
    }
  }

  const instById = new Map(pendingInstallments.map((i) => [i.id, i]));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (effectiveAmountCents <= 0) {
      toast({ variant: "error", title: "Enter a positive payment amount" });
      return;
    }

    if (mode === "explicit") {
      const check = validateExplicitAllocations(
        pendingInstallments,
        parsedExplicit,
        effectiveAmountCents,
      );
      if (!check.valid) {
        toast({
          variant: "error",
          title: "Invalid explicit allocation",
          description: check.error,
        });
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch(
        `/api/finance/cards/invoices/${invoice.invoice.id}/pay`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accountId,
            amountCents: effectiveAmountCents,
            paymentDate,
            allocationMode: mode,
            explicitAllocations:
              mode === "explicit" ? parsedExplicit : undefined,
            notes: notes.trim() || null,
            idempotencyKey,
          }),
        },
      );
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to record invoice payment.");
      }

      toast({
        variant: "success",
        title: "Invoice payment recorded",
        description: "Cash outflow updated once without double counting.",
      });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Payment failed",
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
      title={`Pay ${invoice.card.name} · ${invoice.invoice.billing_month}`}
      description={`Remaining statement balance: ${formatCurrencyBRL(invoice.remainingCents)}. Partial payments keep partially paid installments pending until fully covered.`}
      maxWidthClass="max-w-xl"
    >
      <div className="mb-4 grid grid-cols-3 gap-1 rounded-md border border-[#242424] bg-[#0E0E0E] p-1">
        {(
          [
            { id: "full", label: "Full Invoice" },
            { id: "fifo", label: "Partial (FIFO)" },
            { id: "explicit", label: "Explicit Split" },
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
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Payment account (Free Funds)"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {freeAccounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name}
              </option>
            ))}
          </Select>

          <Input
            label="Payment date (Cash)"
            type="date"
            required
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
          />
        </div>

        {mode === "fifo" ? (
          <div className="space-y-3">
            <Input
              label="Partial payment amount (R$)"
              required
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              error={fifoError ?? undefined}
            />
            {fifoPreview.length > 0 ? (
              <div className="rounded-md border border-[#242424] bg-[#0E0E0E] p-3">
                <span className="block text-xs font-medium text-[#F5F5F5] mb-2">
                  Deterministic FIFO allocation preview (by due date, installment #, creation):
                </span>
                <div className="space-y-1">
                  {fifoPreview.map((alloc) => {
                    const inst = instById.get(alloc.installmentId);
                    return (
                      <div
                        key={alloc.installmentId}
                        className="flex items-center justify-between text-xs text-[#A1A1AA]"
                      >
                        <span>
                          {inst?.purchaseDescription} ({inst?.installment_number}/
                          {inst?.installment_total})
                        </span>
                        <span className="font-mono text-[#F5F5F5]">
                          {formatCurrencyBRL(alloc.amountCents)} /{" "}
                          {formatCurrencyBRL(inst?.remainingCents ?? 0)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {mode === "explicit" ? (
          <div className="space-y-2 rounded-md border border-[#242424] bg-[#0E0E0E] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#F5F5F5]">
                Allocate amounts per installment
              </span>
              <span className="font-mono text-[#A1A1AA]">
                Total: {formatCurrencyBRL(explicitTotalCents)}
              </span>
            </div>
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {pendingInstallments.map((inst) => (
                <div
                  key={inst.id}
                  className="flex items-center justify-between gap-3 rounded border border-[#242424] bg-[#121212] px-3 py-2"
                >
                  <div className="min-w-0 text-xs">
                    <span className="block truncate font-medium text-[#F5F5F5]">
                      {inst.purchaseDescription} ({inst.installment_number}/
                      {inst.installment_total})
                    </span>
                    <span className="font-mono text-[#8A8A93]">
                      Remaining: {formatCurrencyBRL(inst.remainingCents)}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={explicitMap[inst.id] ?? ""}
                    onChange={(e) =>
                      setExplicitMap((prev) => ({
                        ...prev,
                        [inst.id]: e.target.value,
                      }))
                    }
                    placeholder="0,00"
                    className="h-8 w-28 rounded border border-[#242424] bg-[#0E0E0E] px-2 text-right font-mono text-xs text-[#F5F5F5]"
                  />
                </div>
              ))}
            </div>
          </div>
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
          <Button
            type="submit"
            variant="primary"
            loading={saving}
            disabled={mode === "fifo" && Boolean(fifoError)}
          >
            Confirm payment ({formatCurrencyBRL(effectiveAmountCents)})
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ReversePaymentModal({
  paymentId,
  amountCents,
  onClose,
  onSaved,
}: {
  paymentId: string;
  amountCents: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/finance/cards/payments/${paymentId}/reverse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() || null }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to reverse payment.");
      }
      toast({ variant: "success", title: "Payment reversed with audit trail" });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Reversal failed",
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
      title="Reverse Invoice Payment"
      description={`Reversing ${formatCurrencyBRL(amountCents)} marks this payment reversed and restores pending balances on the linked installments.`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Textarea
          label="Reason (optional)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Entered wrong date or wrong account"
        />
        <div className="flex items-center justify-end gap-2 border-t border-[#242424] pt-4">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" loading={saving}>
            Reverse payment
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function CardChargeModal({
  invoice,
  expenseCategories,
  freeAccounts,
  todayISO,
  onClose,
  onSaved,
}: {
  invoice: InvoiceSummary;
  expenseCategories: FinanceCategoryRow[];
  freeAccounts: FinanceAccountRow[];
  todayISO: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [description, setDescription] = useState(
    `${invoice.card.name} interest / fee`,
  );
  const [amountText, setAmountText] = useState("");
  const [categoryId, setCategoryId] = useState(
    expenseCategories.find((c) => c.name.toLowerCase() === "other")?.id ??
      expenseCategories[0]?.id ??
      "",
  );
  const [accountId, setAccountId] = useState(
    invoice.card.payment_account_id || freeAccounts[0]?.id || "",
  );
  const [chargeDate, setChargeDate] = useState(todayISO);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseCurrencyInputToCents(amountText);
    if (!amountCents || amountCents <= 0) {
      toast({ variant: "error", title: "Enter a positive BRL amount" });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/finance/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "card_charge",
          nature: "expense",
          description: description.trim(),
          amountCents,
          categoryId,
          accountId,
          competenceMonth: invoice.invoice.billing_month,
          transactionDate: chargeDate,
          dueDate: invoice.invoice.due_date,
          settlementDate: chargeDate,
          status: "settled",
          paymentMethod: "other",
          notes: `Card charge on ${invoice.card.name} (${invoice.invoice.billing_month})`,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to record charge.");
      }
      toast({ variant: "success", title: "Real card charge recorded" });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not save charge",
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
      title="Record Real Card Fee / Interest"
      description="Interest and late fees are never simulated automatically; enter actual bank charges separately."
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
            placeholder="0,00"
          />
          <Input
            label="Date"
            type="date"
            required
            value={chargeDate}
            onChange={(e) => setChargeDate(e.target.value)}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            {expenseCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select
            label="Account"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {freeAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-[#242424] pt-4">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Save charge
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function EditInstallmentModal({
  installment,
  onClose,
  onSaved,
}: {
  installment: InstallmentView;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [amountText, setAmountText] = useState(
    formatCentsForInput(installment.amount_cents),
  );
  const [billingMonth, setBillingMonth] = useState(installment.billing_month);
  const [notes, setNotes] = useState(installment.notes ?? "");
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
      const res = await fetch(
        `/api/finance/cards/installments/${installment.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amountCents,
            billingMonth,
            notes: notes.trim() || null,
          }),
        },
      );
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to update installment.");
      }
      toast({ variant: "success", title: "Unpaid installment updated" });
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
      title={`Edit Installment ${installment.installment_number}/${installment.installment_total}`}
      description={`${installment.purchaseDescription} · Only unpaid pending installments can be adjusted.`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Installment amount (R$)"
            required
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
          />
          <Input
            label="Billing statement"
            type="month"
            required
            value={billingMonth}
            onChange={(e) => setBillingMonth(e.target.value)}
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
            Save changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function CancelCardPurchaseModal({
  purchase,
  onClose,
  onSaved,
}: {
  purchase: CardPurchaseSummary;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(
        `/api/finance/cards/purchases/${purchase.purchase.id}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: reason.trim() || null }),
        },
      );
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to cancel purchase installments.");
      }
      const result = (await res.json()) as {
        cancelledCount: number;
        preservedCount: number;
      };
      toast({
        variant: "success",
        title: "Future unpaid installments cancelled",
        description: `${result.cancelledCount} cancelled, ${result.preservedCount} settled/paid preserved.`,
      });
      await onSaved();
      onClose();
    } catch (err) {
      toast({
        variant: "error",
        title: "Cancellation failed",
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
      title={`Cancel Remaining Installments`}
      description={`${purchase.purchase.description} · Already-settled installments (${purchase.paidInstallmentsCount}) will remain untouched.`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Textarea
          label="Cancellation / refund reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Merchant order cancelled / refunded"
        />
        <div className="flex items-center justify-end gap-2 border-t border-[#242424] pt-4">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Keep installments
          </Button>
          <Button type="submit" variant="danger" loading={saving}>
            Cancel unpaid installments
          </Button>
        </div>
      </form>
    </Modal>
  );
}
