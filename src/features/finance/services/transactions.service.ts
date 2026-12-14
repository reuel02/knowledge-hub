import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/supabase/server";
import { getFinanceTodayISO, getMonthKeyFromISODate } from "../domain/dates";
import { enrichTransactions } from "../domain/metrics";
import type {
  AccountBalancesSummary,
  DerivedTransactionStatus,
  FinanceAccountRow,
  FinanceCategoryRow,
  FinanceNature,
  FinanceTransactionRow,
  FinanceTransactionView,
  PaymentMethod,
  TransactionKind,
  TransferPairView,
} from "../domain/types";
import { listAccountsWithBalances, listTransfers } from "./accounts.service";
import { listCategories } from "./categories.service";
import { ensureRecurringOccurrencesForMonth } from "./recurring.service";

export interface TransactionFilters {
  nature?: FinanceNature;
  status?: DerivedTransactionStatus;
  categoryId?: string;
  accountId?: string;
  search?: string;
}

export interface TransactionsWorkspaceData {
  monthKey: string;
  todayISO: string;
  transactions: FinanceTransactionView[];
  transfers: TransferPairView[];
  balances: AccountBalancesSummary;
  accounts: FinanceAccountRow[];
  categories: FinanceCategoryRow[];
  accrualSummary: {
    plannedIncomeCents: number;
    committedExpensesCents: number;
  };
  cashSummary: {
    receivedIncomeCents: number;
    paidExpensesCents: number;
  };
}

export async function listTransactionsWorkspaceData(
  supabase: SupabaseClient,
  userId: string,
  monthKey: string,
  filters: TransactionFilters,
  profileTimeZone: string,
): Promise<TransactionsWorkspaceData> {
  await ensureRecurringOccurrencesForMonth(supabase, userId, monthKey);
  const todayISO = getFinanceTodayISO(profileTimeZone);

  const [txRes, balances, categories, transfers] = await Promise.all([
    supabase
      .from("finance_transactions")
      .select("*")
      .eq("user_id", userId)
      .neq("kind", "transfer")
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .returns<FinanceTransactionRow[]>(),
    listAccountsWithBalances(supabase, userId),
    listCategories(supabase, userId, { includeArchived: true }),
    listTransfers(supabase, userId),
  ]);

  if (txRes.error) {
    throw new AppError(txRes.error.message, 500, "TRANSACTIONS_FETCH_FAILED");
  }

  const accounts = balances.accounts.map((b) => b.account);
  const allRows = txRes.data ?? [];
  const enrichedAll = enrichTransactions({
    transactions: allRows,
    accounts,
    categories,
    todayISO,
  });

  // Include transactions whose competence_month === monthKey OR settled in monthKey
  const inMonth = enrichedAll.filter((tx) => {
    const inCompetence = tx.competence_month === monthKey;
    const inCash =
      tx.status === "settled" &&
      tx.settlement_date !== null &&
      getMonthKeyFromISODate(tx.settlement_date) === monthKey;
    return inCompetence || inCash;
  });

  // Compute non-transfer direct accrual vs cash summaries for this month
  let plannedIncomeCents = 0;
  let committedExpensesCents = 0;
  let receivedIncomeCents = 0;
  let paidExpensesCents = 0;

  for (const tx of inMonth) {
    if (tx.status === "cancelled") continue;
    const inCompetence = tx.competence_month === monthKey;
    const inCash =
      tx.status === "settled" &&
      tx.settlement_date !== null &&
      getMonthKeyFromISODate(tx.settlement_date) === monthKey;

    if (tx.nature === "income") {
      if (inCompetence) plannedIncomeCents += tx.amount_cents;
      if (inCash) receivedIncomeCents += tx.amount_cents;
    } else {
      if (inCompetence) committedExpensesCents += tx.amount_cents;
      if (inCash) paidExpensesCents += tx.amount_cents;
    }
  }

  const searchLower = filters.search?.trim().toLowerCase() ?? "";
  const filtered = inMonth.filter((tx) => {
    if (filters.nature && tx.nature !== filters.nature) return false;
    if (filters.status && tx.derivedStatus !== filters.status) return false;
    if (filters.categoryId && tx.category_id !== filters.categoryId) return false;
    if (filters.accountId && tx.account_id !== filters.accountId) return false;
    if (searchLower) {
      const hay = `${tx.description} ${tx.categoryName ?? ""} ${tx.accountName} ${tx.notes ?? ""}`.toLowerCase();
      if (!hay.includes(searchLower)) return false;
    }
    return true;
  });

  return {
    monthKey,
    todayISO,
    transactions: filtered,
    transfers: transfers.filter((t) => t.competenceMonth === monthKey),
    balances,
    accounts,
    categories,
    accrualSummary: {
      plannedIncomeCents,
      committedExpensesCents,
    },
    cashSummary: {
      receivedIncomeCents,
      paidExpensesCents,
    },
  };
}

export async function createTransaction(
  supabase: SupabaseClient,
  userId: string,
  input: {
    kind?: Exclude<TransactionKind, "transfer" | "recurring_occurrence">;
    nature: FinanceNature;
    description: string;
    amountCents: number;
    categoryId: string;
    accountId: string;
    competenceMonth?: string;
    transactionDate: string;
    dueDate?: string | null;
    settlementDate?: string | null;
    status: "pending" | "settled";
    paymentMethod: PaymentMethod;
    relatedTransactionId?: string | null;
    relatedPurchaseId?: string | null;
    notes?: string | null;
    idempotencyKey?: string;
  },
): Promise<FinanceTransactionRow> {
  if (input.idempotencyKey) {
    const { data: existing } = await supabase
      .from("finance_transactions")
      .select("*")
      .eq("user_id", userId)
      .eq("idempotency_key", input.idempotencyKey)
      .maybeSingle<FinanceTransactionRow>();

    if (existing) {
      return existing;
    }
  }

  const competenceMonth =
    input.competenceMonth ?? getMonthKeyFromISODate(input.transactionDate);

  const { data, error } = await supabase
    .from("finance_transactions")
    .insert({
      user_id: userId,
      kind: input.kind ?? "standard",
      nature: input.nature,
      description: input.description.trim(),
      amount_cents: input.amountCents,
      expected_amount_cents: input.amountCents,
      category_id: input.categoryId,
      account_id: input.accountId,
      competence_month: competenceMonth,
      transaction_date: input.transactionDate,
      due_date: input.dueDate ?? input.transactionDate,
      settlement_date:
        input.status === "settled"
          ? input.settlementDate ?? input.transactionDate
          : null,
      settled_at: input.status === "settled" ? new Date().toISOString() : null,
      status: input.status,
      payment_method: input.paymentMethod,
      related_transaction_id: input.relatedTransactionId ?? null,
      related_purchase_id: input.relatedPurchaseId ?? null,
      notes: input.notes?.trim() || null,
      idempotency_key: input.idempotencyKey ?? null,
    })
    .select("*")
    .single<FinanceTransactionRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? "Failed to create transaction.",
      400,
      "TRANSACTION_CREATE_FAILED",
    );
  }

  return data;
}

export async function updateTransaction(
  supabase: SupabaseClient,
  userId: string,
  transactionId: string,
  input: {
    description?: string;
    amountCents?: number;
    categoryId?: string;
    accountId?: string;
    competenceMonth?: string;
    transactionDate?: string;
    dueDate?: string | null;
    settlementDate?: string | null;
    paymentMethod?: PaymentMethod;
    notes?: string | null;
  },
): Promise<FinanceTransactionRow> {
  const { data: existing, error: fetchErr } = await supabase
    .from("finance_transactions")
    .select("*")
    .eq("id", transactionId)
    .eq("user_id", userId)
    .single<FinanceTransactionRow>();

  if (fetchErr || !existing) {
    throw new AppError("Transaction not found.", 404, "TRANSACTION_NOT_FOUND");
  }

  if (existing.kind === "transfer") {
    throw new AppError(
      "Transfers cannot be edited individually; cancel and recreate the transfer.",
      400,
      "TRANSFER_EDIT_FORBIDDEN",
    );
  }

  const updates: Record<string, unknown> = {};
  if (input.description !== undefined) updates.description = input.description.trim();
  if (input.amountCents !== undefined) updates.amount_cents = input.amountCents;
  if (input.categoryId !== undefined) updates.category_id = input.categoryId;
  if (input.accountId !== undefined) updates.account_id = input.accountId;
  if (input.competenceMonth !== undefined) {
    updates.competence_month = input.competenceMonth;
  } else if (input.transactionDate !== undefined && existing.kind !== "recurring_occurrence") {
    updates.competence_month = getMonthKeyFromISODate(input.transactionDate);
  }
  if (input.transactionDate !== undefined) {
    updates.transaction_date = input.transactionDate;
  }
  if (input.dueDate !== undefined) updates.due_date = input.dueDate;
  if (input.settlementDate !== undefined && existing.status === "settled") {
    updates.settlement_date = input.settlementDate;
  }
  if (input.paymentMethod !== undefined) updates.payment_method = input.paymentMethod;
  if (input.notes !== undefined) updates.notes = input.notes?.trim() || null;

  if (existing.kind === "recurring_occurrence") {
    updates.is_overridden = true;
  }

  const { data, error } = await supabase
    .from("finance_transactions")
    .update(updates)
    .eq("id", transactionId)
    .eq("user_id", userId)
    .select("*")
    .single<FinanceTransactionRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? "Failed to update transaction.",
      400,
      "TRANSACTION_UPDATE_FAILED",
    );
  }

  return data;
}

export async function settleTransaction(
  supabase: SupabaseClient,
  userId: string,
  transactionId: string,
  input: {
    amountCents?: number;
    settlementDate: string;
    notes?: string | null;
  },
): Promise<FinanceTransactionRow> {
  const { data: existing, error: fetchErr } = await supabase
    .from("finance_transactions")
    .select("*")
    .eq("id", transactionId)
    .eq("user_id", userId)
    .single<FinanceTransactionRow>();

  if (fetchErr || !existing) {
    throw new AppError("Transaction not found.", 404, "TRANSACTION_NOT_FOUND");
  }

  if (existing.status === "cancelled") {
    throw new AppError(
      "Cancelled entries cannot be settled.",
      400,
      "INVALID_SETTLEMENT_STATE",
    );
  }

  const updates: Record<string, unknown> = {
    status: "settled",
    settlement_date: input.settlementDate,
    settled_at: new Date().toISOString(),
    expected_amount_cents: existing.expected_amount_cents ?? existing.amount_cents,
  };

  if (input.amountCents !== undefined) {
    updates.amount_cents = input.amountCents;
    if (existing.kind === "recurring_occurrence" && input.amountCents !== existing.amount_cents) {
      updates.is_overridden = true;
    }
  }
  if (input.notes !== undefined) {
    updates.notes = input.notes?.trim() || null;
  }

  const { data, error } = await supabase
    .from("finance_transactions")
    .update(updates)
    .eq("id", transactionId)
    .eq("user_id", userId)
    .select("*")
    .single<FinanceTransactionRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? "Failed to settle transaction.",
      400,
      "SETTLEMENT_FAILED",
    );
  }

  return data;
}

export async function undoTransactionSettlement(
  supabase: SupabaseClient,
  userId: string,
  transactionId: string,
): Promise<FinanceTransactionRow> {
  const { data: existing, error: fetchErr } = await supabase
    .from("finance_transactions")
    .select("*")
    .eq("id", transactionId)
    .eq("user_id", userId)
    .single<FinanceTransactionRow>();

  if (fetchErr || !existing) {
    throw new AppError("Transaction not found.", 404, "TRANSACTION_NOT_FOUND");
  }

  if (existing.status !== "settled") {
    throw new AppError(
      "Only settled transactions can be reverted to pending.",
      400,
      "NOT_SETTLED",
    );
  }

  if (existing.kind === "transfer") {
    throw new AppError(
      "Transfers cannot be set to pending; cancel the transfer instead.",
      400,
      "TRANSFER_UNDO_FORBIDDEN",
    );
  }

  const { data, error } = await supabase
    .from("finance_transactions")
    .update({
      status: "pending",
      settlement_date: null,
      settled_at: null,
      amount_cents: existing.expected_amount_cents ?? existing.amount_cents,
    })
    .eq("id", transactionId)
    .eq("user_id", userId)
    .select("*")
    .single<FinanceTransactionRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? "Failed to undo settlement.",
      400,
      "UNDO_SETTLEMENT_FAILED",
    );
  }

  return data;
}

export async function cancelTransaction(
  supabase: SupabaseClient,
  userId: string,
  transactionId: string,
  input: {
    reason?: string | null;
    createRefund?: boolean;
    refundDate?: string;
    refundCategoryId?: string;
  },
  profileTimeZone: string,
): Promise<{
  transaction: FinanceTransactionRow;
  refundTransaction: FinanceTransactionRow | null;
}> {
  const { data: existing, error: fetchErr } = await supabase
    .from("finance_transactions")
    .select("*")
    .eq("id", transactionId)
    .eq("user_id", userId)
    .single<FinanceTransactionRow>();

  if (fetchErr || !existing) {
    throw new AppError("Transaction not found.", 404, "TRANSACTION_NOT_FOUND");
  }

  if (existing.kind === "transfer") {
    throw new AppError(
      "Use transfer cancellation to cancel both legs of a transfer.",
      400,
      "TRANSFER_CANCEL_USE_ENDPOINT",
    );
  }

  if (existing.status === "cancelled") {
    throw new AppError("Transaction is already cancelled.", 400, "ALREADY_CANCELLED");
  }

  // When reversing a settled transaction with refund requested, preserve the
  // settled historical record and create a linked refund entry of opposite nature.
  if (existing.status === "settled" && input.createRefund) {
    const oppositeNature: FinanceNature =
      existing.nature === "expense" ? "income" : "expense";
    const refundDate = input.refundDate ?? getFinanceTodayISO(profileTimeZone);

    let refundCategoryId = input.refundCategoryId;
    if (!refundCategoryId) {
      const { data: matchingCats } = await supabase
        .from("finance_categories")
        .select("id, name")
        .eq("user_id", userId)
        .eq("nature", oppositeNature)
        .eq("is_archived", false)
        .order("sort_order", { ascending: true })
        .returns<Array<{ id: string; name: string }>>();

      const preferred =
        matchingCats?.find((c) => c.name.toLowerCase().includes("other")) ??
        matchingCats?.[0];

      if (!preferred) {
        throw new AppError(
          `Create an ${oppositeNature} category before recording a refund.`,
          400,
          "REFUND_CATEGORY_REQUIRED",
        );
      }
      refundCategoryId = preferred.id;
    }

    const refundTransaction = await createTransaction(supabase, userId, {
      kind: "refund",
      nature: oppositeNature,
      description: `Refund: ${existing.description}`.slice(0, 200),
      amountCents: existing.amount_cents,
      categoryId: refundCategoryId,
      accountId: existing.account_id,
      competenceMonth: getMonthKeyFromISODate(refundDate),
      transactionDate: refundDate,
      settlementDate: refundDate,
      status: "settled",
      paymentMethod: existing.payment_method,
      relatedTransactionId: existing.id,
      notes: input.reason?.trim() || `Linked reversal of transaction ${existing.id}`,
    });

    return {
      transaction: existing,
      refundTransaction,
    };
  }

  const { data: cancelled, error: cancelErr } = await supabase
    .from("finance_transactions")
    .update({
      status: "cancelled",
      cancelled_at: new Date().toISOString(),
      cancellation_reason: input.reason?.trim() || "Cancelled by user",
    })
    .eq("id", transactionId)
    .eq("user_id", userId)
    .select("*")
    .single<FinanceTransactionRow>();

  if (cancelErr || !cancelled) {
    throw new AppError(
      cancelErr?.message ?? "Failed to cancel transaction.",
      400,
      "CANCEL_FAILED",
    );
  }

  return {
    transaction: cancelled,
    refundTransaction: null,
  };
}
