import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/supabase/server";
import {
  computeInstallmentProjection,
  computeInvoiceDates,
  computeInvoiceSummary,
} from "../domain/credit-cards";
import { getFinanceTodayISO } from "../domain/dates";
import type {
  CardPurchaseSummary,
  FinanceAccountRow,
  FinanceCardPurchaseRow,
  FinanceCategoryRow,
  FinanceCreditCardRow,
  FinanceInstallmentRow,
  FinanceInvoiceRow,
  FinancePaymentRow,
  InstallmentProjectionPoint,
  InstallmentView,
  InvoicePaymentView,
  InvoiceSummary,
  PaymentAllocationMode,
} from "../domain/types";
import { listAccounts } from "./accounts.service";
import { listCategories } from "./categories.service";

export interface CardsWorkspaceData {
  monthKey: string;
  todayISO: string;
  cards: FinanceCreditCardRow[];
  freeAccounts: FinanceAccountRow[];
  expenseCategories: FinanceCategoryRow[];
  monthlyInvoices: InvoiceSummary[];
  activePurchases: CardPurchaseSummary[];
  projection: InstallmentProjectionPoint[];
  cardLimitUsageByCardId: Record<
    string,
    { committedCents: number; limitCents: number | null; utilizationPercent: number | null }
  >;
}

export async function listCardsWorkspaceData(
  supabase: SupabaseClient,
  userId: string,
  monthKey: string,
  profileTimeZone: string,
): Promise<CardsWorkspaceData> {
  const todayISO = getFinanceTodayISO(profileTimeZone);

  const [cardsRes, purchasesRes, invoicesRes, installmentsRes, paymentsRes, accounts, categories] =
    await Promise.all([
      supabase
        .from("finance_credit_cards")
        .select("*")
        .eq("user_id", userId)
        .order("is_active", { ascending: false })
        .order("name", { ascending: true })
        .returns<FinanceCreditCardRow[]>(),
      supabase
        .from("finance_card_purchases")
        .select("*")
        .eq("user_id", userId)
        .order("purchase_date", { ascending: false })
        .order("created_at", { ascending: false })
        .returns<FinanceCardPurchaseRow[]>(),
      supabase
        .from("finance_invoices")
        .select("*")
        .eq("user_id", userId)
        .order("billing_month", { ascending: false })
        .returns<FinanceInvoiceRow[]>(),
      supabase
        .from("finance_installments")
        .select("*")
        .eq("user_id", userId)
        .order("billing_month", { ascending: true })
        .order("installment_number", { ascending: true })
        .returns<FinanceInstallmentRow[]>(),
      supabase
        .from("finance_payments")
        .select("*")
        .eq("user_id", userId)
        .order("payment_date", { ascending: false })
        .order("created_at", { ascending: false })
        .returns<FinancePaymentRow[]>(),
      listAccounts(supabase, userId),
      listCategories(supabase, userId, { includeArchived: true }),
    ]);

  for (const res of [cardsRes, purchasesRes, invoicesRes, installmentsRes, paymentsRes]) {
    if (res.error) {
      throw new AppError(res.error.message, 500, "CARDS_WORKSPACE_FETCH_FAILED");
    }
  }

  const cards = cardsRes.data ?? [];
  const purchases = purchasesRes.data ?? [];
  const invoices = invoicesRes.data ?? [];
  const installments = installmentsRes.data ?? [];
  const payments = paymentsRes.data ?? [];

  const cardById = new Map(cards.map((c) => [c.id, c]));
  const purchaseById = new Map(purchases.map((p) => [p.id, p]));
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const accountById = new Map(accounts.map((a) => [a.id, a]));

  const installmentViews: InstallmentView[] = installments.map((inst) => {
    const purchase = purchaseById.get(inst.purchase_id);
    const card = cardById.get(inst.card_id);
    const cat = categoryById.get(inst.category_id);
    const remainingCents = Math.max(inst.amount_cents - inst.paid_amount_cents, 0);

    return {
      ...inst,
      purchaseDescription: purchase?.description ?? "Card purchase",
      purchaseDate: purchase?.purchase_date ?? inst.due_date,
      purchaseStatus: purchase?.status ?? "active",
      cardName: card?.name ?? "Card",
      categoryName: cat?.name ?? "Other",
      categoryColor: cat?.color ?? null,
      remainingCents,
      isOverdue: inst.status === "pending" && inst.due_date < todayISO,
    };
  });

  const paymentViews: InvoicePaymentView[] = payments.map((p) => ({
    ...p,
    accountName: accountById.get(p.account_id)?.name ?? "Account",
  }));

  const monthlyInvoices: InvoiceSummary[] = invoices
    .filter((inv) => inv.billing_month === monthKey)
    .map((inv) => {
      const card = cardById.get(inv.card_id);
      if (!card) return null;

      const invInstallments = installmentViews.filter(
        (i) => i.invoice_id === inv.id,
      );
      const invPayments = paymentViews.filter((p) => p.invoice_id === inv.id);

      return computeInvoiceSummary({
        invoice: inv,
        card,
        installments: invInstallments,
        payments: invPayments,
        todayISO,
      });
    })
    .filter((item): item is InvoiceSummary => item !== null)
    .sort((a, b) => a.card.name.localeCompare(b.card.name));

  const activePurchases: CardPurchaseSummary[] = purchases.map((purchase) => {
    const purInsts = installmentViews
      .filter((i) => i.purchase_id === purchase.id)
      .sort((a, b) => a.installment_number - b.installment_number);

    const nonCancelled = purInsts.filter((i) => i.status !== "cancelled");
    const paidInstallmentsCount = nonCancelled.filter(
      (i) => i.status === "settled",
    ).length;
    const cancelledInstallmentsCount = purInsts.filter(
      (i) => i.status === "cancelled",
    ).length;
    const remainingInstallmentsCount = nonCancelled.filter(
      (i) => i.status === "pending",
    ).length;
    const paidAmountCents = nonCancelled.reduce(
      (sum, i) => sum + i.paid_amount_cents,
      0,
    );
    const remainingAmountCents = nonCancelled.reduce(
      (sum, i) => sum + i.remainingCents,
      0,
    );

    return {
      purchase,
      cardName: cardById.get(purchase.card_id)?.name ?? "Card",
      categoryName: categoryById.get(purchase.category_id)?.name ?? "Other",
      paidInstallmentsCount,
      cancelledInstallmentsCount,
      remainingInstallmentsCount,
      paidAmountCents,
      remainingAmountCents,
      installments: purInsts,
    };
  });

  const projection = computeInstallmentProjection(installments, monthKey, 6);

  const cardLimitUsageByCardId: CardsWorkspaceData["cardLimitUsageByCardId"] = {};
  for (const card of cards) {
    const committedCents = installments
      .filter((i) => i.card_id === card.id && i.status === "pending")
      .reduce((sum, i) => sum + Math.max(i.amount_cents - i.paid_amount_cents, 0), 0);

    cardLimitUsageByCardId[card.id] = {
      committedCents,
      limitCents: card.credit_limit_cents,
      utilizationPercent:
        card.credit_limit_cents && card.credit_limit_cents > 0
          ? Math.round((committedCents / card.credit_limit_cents) * 100)
          : null,
    };
  }

  return {
    monthKey,
    todayISO,
    cards,
    freeAccounts: accounts.filter((a) => a.fund_type === "free" && a.is_active),
    expenseCategories: categories.filter(
      (c) => c.nature === "expense" && !c.is_archived,
    ),
    monthlyInvoices,
    activePurchases,
    projection,
    cardLimitUsageByCardId,
  };
}

export async function createCreditCard(
  supabase: SupabaseClient,
  userId: string,
  input: {
    name: string;
    closingDay: number;
    dueDay: number;
    paymentAccountId: string;
    creditLimitCents?: number | null;
    isActive: boolean;
    notes?: string | null;
  },
): Promise<FinanceCreditCardRow> {
  const { data, error } = await supabase
    .from("finance_credit_cards")
    .insert({
      user_id: userId,
      name: input.name.trim(),
      closing_day: input.closingDay,
      due_day: input.dueDay,
      payment_account_id: input.paymentAccountId,
      credit_limit_cents: input.creditLimitCents ?? null,
      is_active: input.isActive,
      notes: input.notes?.trim() || null,
    })
    .select("*")
    .single<FinanceCreditCardRow>();

  if (error || !data) {
    if (error?.code === "23505") {
      throw new AppError("A credit card with this name already exists.", 409, "DUPLICATE_CARD");
    }
    throw new AppError(error?.message ?? "Failed to create credit card.", 400, "CARD_CREATE_FAILED");
  }

  return data;
}

export async function updateCreditCard(
  supabase: SupabaseClient,
  userId: string,
  cardId: string,
  input: {
    name?: string;
    closingDay?: number;
    dueDay?: number;
    paymentAccountId?: string;
    creditLimitCents?: number | null;
    isActive?: boolean;
    notes?: string | null;
  },
): Promise<FinanceCreditCardRow> {
  const updates: Record<string, unknown> = {};
  if (input.name !== undefined) updates.name = input.name.trim();
  if (input.closingDay !== undefined) updates.closing_day = input.closingDay;
  if (input.dueDay !== undefined) updates.due_day = input.dueDay;
  if (input.paymentAccountId !== undefined) updates.payment_account_id = input.paymentAccountId;
  if (input.creditLimitCents !== undefined) updates.credit_limit_cents = input.creditLimitCents;
  if (input.isActive !== undefined) updates.is_active = input.isActive;
  if (input.notes !== undefined) updates.notes = input.notes?.trim() || null;

  const { data, error } = await supabase
    .from("finance_credit_cards")
    .update(updates)
    .eq("id", cardId)
    .eq("user_id", userId)
    .select("*")
    .single<FinanceCreditCardRow>();

  if (error || !data) {
    throw new AppError(error?.message ?? "Failed to update credit card.", 400, "CARD_UPDATE_FAILED");
  }

  return data;
}

export async function deleteCreditCard(
  supabase: SupabaseClient,
  userId: string,
  cardId: string,
): Promise<void> {
  const { count } = await supabase
    .from("finance_card_purchases")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("card_id", cardId);

  if ((count ?? 0) > 0) {
    throw new AppError(
      "This credit card has recorded purchases. Deactivate it instead to preserve invoice history.",
      409,
      "CARD_IN_USE",
    );
  }

  const { error } = await supabase
    .from("finance_credit_cards")
    .delete()
    .eq("id", cardId)
    .eq("user_id", userId);

  if (error) {
    throw new AppError(error.message, 500, "CARD_DELETE_FAILED");
  }
}

export async function createCardPurchase(
  supabase: SupabaseClient,
  input: {
    cardId: string;
    categoryId: string;
    description: string;
    totalAmountCents: number;
    purchaseDate: string;
    installmentCount: number;
    firstBillingMonth: string;
    notes?: string | null;
    idempotencyKey?: string;
  },
): Promise<string> {
  const { data, error } = await supabase.rpc("create_finance_card_purchase", {
    p_card_id: input.cardId,
    p_category_id: input.categoryId,
    p_description: input.description,
    p_total_amount_cents: input.totalAmountCents,
    p_purchase_date: input.purchaseDate,
    p_installment_count: input.installmentCount,
    p_first_billing_month: input.firstBillingMonth,
    p_notes: input.notes ?? null,
    p_idempotency_key: input.idempotencyKey ?? null,
  });

  if (error || typeof data !== "string") {
    throw new AppError(
      error?.message ?? "Failed to record credit card purchase.",
      400,
      "CARD_PURCHASE_FAILED",
    );
  }

  return data;
}

export async function cancelCardPurchase(
  supabase: SupabaseClient,
  purchaseId: string,
  reason?: string | null,
): Promise<{ cancelledCount: number; preservedCount: number; newStatus: string }> {
  const { data, error } = await supabase.rpc("cancel_finance_card_purchase", {
    p_purchase_id: purchaseId,
    p_reason: reason ?? null,
  });

  if (error || !Array.isArray(data) || data.length === 0) {
    throw new AppError(
      error?.message ?? "Failed to cancel card purchase.",
      400,
      "CARD_PURCHASE_CANCEL_FAILED",
    );
  }

  const row = data[0] as {
    cancelled_count: number;
    preserved_count: number;
    new_status: string;
  };

  return {
    cancelledCount: row.cancelled_count,
    preservedCount: row.preserved_count,
    newStatus: row.new_status,
  };
}

export async function updateUnpaidInstallment(
  supabase: SupabaseClient,
  userId: string,
  installmentId: string,
  input: {
    amountCents?: number;
    billingMonth?: string;
    notes?: string | null;
  },
): Promise<FinanceInstallmentRow> {
  const { data: inst, error: fetchErr } = await supabase
    .from("finance_installments")
    .select("*")
    .eq("id", installmentId)
    .eq("user_id", userId)
    .single<FinanceInstallmentRow>();

  if (fetchErr || !inst) {
    throw new AppError("Installment not found.", 404, "INSTALLMENT_NOT_FOUND");
  }

  if (inst.status !== "pending" || inst.paid_amount_cents > 0) {
    throw new AppError(
      "Only unpaid pending future installments can be modified.",
      400,
      "INSTALLMENT_LOCKED",
    );
  }

  const updates: Record<string, unknown> = {};
  if (input.amountCents !== undefined) updates.amount_cents = input.amountCents;
  if (input.notes !== undefined) updates.notes = input.notes?.trim() || null;

  if (input.billingMonth && input.billingMonth !== inst.billing_month) {
    const { data: card, error: cardErr } = await supabase
      .from("finance_credit_cards")
      .select("*")
      .eq("id", inst.card_id)
      .eq("user_id", userId)
      .single<FinanceCreditCardRow>();

    if (cardErr || !card) {
      throw new AppError("Card not found.", 404, "CARD_NOT_FOUND");
    }

    const { closingDate, dueDate } = computeInvoiceDates(
      input.billingMonth,
      card.closing_day,
      card.due_day,
    );

    const { data: invoice, error: invErr } = await supabase
      .from("finance_invoices")
      .upsert(
        {
          user_id: userId,
          card_id: card.id,
          billing_month: input.billingMonth,
          closing_date: closingDate,
          due_date: dueDate,
        },
        { onConflict: "card_id,billing_month" },
      )
      .select("*")
      .single<FinanceInvoiceRow>();

    if (invErr || !invoice) {
      throw new AppError(invErr?.message ?? "Failed to resolve target invoice.", 500, "INVOICE_UPSERT_FAILED");
    }

    updates.invoice_id = invoice.id;
    updates.billing_month = input.billingMonth;
    updates.due_date = dueDate;
  }

  const { data: updated, error: updErr } = await supabase
    .from("finance_installments")
    .update(updates)
    .eq("id", installmentId)
    .eq("user_id", userId)
    .select("*")
    .single<FinanceInstallmentRow>();

  if (updErr || !updated) {
    throw new AppError(
      updErr?.message ?? "Failed to update installment.",
      400,
      "INSTALLMENT_UPDATE_FAILED",
    );
  }

  // Keep parent purchase total consistent with active installments when amount changes
  if (input.amountCents !== undefined) {
    const { data: siblings } = await supabase
      .from("finance_installments")
      .select("amount_cents, status")
      .eq("purchase_id", inst.purchase_id)
      .eq("user_id", userId)
      .returns<Array<{ amount_cents: number; status: string }>>();

    const newTotal = (siblings ?? [])
      .filter((s) => s.status !== "cancelled")
      .reduce((sum, s) => sum + s.amount_cents, 0);

    if (newTotal > 0) {
      await supabase
        .from("finance_card_purchases")
        .update({ total_amount_cents: newTotal })
        .eq("id", inst.purchase_id)
        .eq("user_id", userId);
    }
  }

  return updated;
}

export async function payInvoice(
  supabase: SupabaseClient,
  invoiceId: string,
  input: {
    accountId: string;
    amountCents: number;
    paymentDate: string;
    allocationMode: PaymentAllocationMode;
    explicitAllocations?: Array<{ installmentId: string; amountCents: number }>;
    notes?: string | null;
    idempotencyKey?: string;
  },
): Promise<string> {
  const { data, error } = await supabase.rpc("pay_finance_invoice", {
    p_invoice_id: invoiceId,
    p_account_id: input.accountId,
    p_amount_cents: input.amountCents,
    p_payment_date: input.paymentDate,
    p_allocation_mode: input.allocationMode,
    p_explicit_allocations: input.explicitAllocations ?? null,
    p_notes: input.notes ?? null,
    p_idempotency_key: input.idempotencyKey ?? null,
  });

  if (error || typeof data !== "string") {
    throw new AppError(
      error?.message ?? "Failed to pay invoice.",
      400,
      "INVOICE_PAYMENT_FAILED",
    );
  }

  return data;
}

export async function reverseInvoicePayment(
  supabase: SupabaseClient,
  paymentId: string,
  reason?: string | null,
): Promise<void> {
  const { error } = await supabase.rpc("reverse_finance_payment", {
    p_payment_id: paymentId,
    p_reason: reason ?? null,
  });

  if (error) {
    throw new AppError(
      error.message,
      400,
      "PAYMENT_REVERSAL_FAILED",
    );
  }
}
