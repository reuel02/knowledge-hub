import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/supabase/server";
import { computeAccountBalances } from "../domain/metrics";
import type {
  AccountBalancesSummary,
  AccountFundType,
  AccountType,
  FinanceAccountRow,
  FinanceContributionRow,
  FinancePaymentRow,
  FinanceTransactionRow,
  TransferPairView,
} from "../domain/types";

export interface UpsertAccountInput {
  name: string;
  accountType: AccountType;
  fundType: AccountFundType;
  initialBalanceCents?: number | null;
  initialBalanceDate?: string | null;
  isActive: boolean;
  notes?: string | null;
}

export async function listAccounts(
  supabase: SupabaseClient,
  userId: string,
): Promise<FinanceAccountRow[]> {
  const { data, error } = await supabase
    .from("finance_accounts")
    .select("*")
    .eq("user_id", userId)
    .order("fund_type", { ascending: true })
    .order("is_active", { ascending: false })
    .order("name", { ascending: true })
    .returns<FinanceAccountRow[]>();

  if (error) {
    throw new AppError(error.message, 500, "FINANCE_ACCOUNTS_FETCH_FAILED");
  }
  return data ?? [];
}

export async function listAccountsWithBalances(
  supabase: SupabaseClient,
  userId: string,
): Promise<AccountBalancesSummary> {
  const [accountsRes, txRes, payRes, contribRes] = await Promise.all([
    supabase
      .from("finance_accounts")
      .select("*")
      .eq("user_id", userId)
      .order("fund_type", { ascending: true })
      .order("is_active", { ascending: false })
      .order("name", { ascending: true })
      .returns<FinanceAccountRow[]>(),
    supabase
      .from("finance_transactions")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "settled")
      .returns<FinanceTransactionRow[]>(),
    supabase
      .from("finance_payments")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "active")
      .returns<FinancePaymentRow[]>(),
    supabase
      .from("finance_contributions")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "settled")
      .returns<FinanceContributionRow[]>(),
  ]);

  if (accountsRes.error) {
    throw new AppError(accountsRes.error.message, 500, "FINANCE_ACCOUNTS_FETCH_FAILED");
  }
  if (txRes.error) {
    throw new AppError(txRes.error.message, 500, "FINANCE_TRANSACTIONS_FETCH_FAILED");
  }
  if (payRes.error) {
    throw new AppError(payRes.error.message, 500, "FINANCE_PAYMENTS_FETCH_FAILED");
  }
  if (contribRes.error) {
    throw new AppError(contribRes.error.message, 500, "FINANCE_CONTRIBUTIONS_FETCH_FAILED");
  }

  return computeAccountBalances({
    accounts: accountsRes.data ?? [],
    transactions: txRes.data ?? [],
    payments: payRes.data ?? [],
    contributions: contribRes.data ?? [],
  });
}

export async function createAccount(
  supabase: SupabaseClient,
  userId: string,
  input: UpsertAccountInput,
): Promise<FinanceAccountRow> {
  const hasBalance =
    input.initialBalanceCents !== null && input.initialBalanceCents !== undefined;

  const { data, error } = await supabase
    .from("finance_accounts")
    .insert({
      user_id: userId,
      name: input.name.trim(),
      account_type: input.accountType,
      fund_type: input.fundType,
      initial_balance_cents: hasBalance ? input.initialBalanceCents : null,
      initial_balance_date: hasBalance ? input.initialBalanceDate ?? null : null,
      is_active: input.isActive,
      notes: input.notes?.trim() || null,
    })
    .select("*")
    .single<FinanceAccountRow>();

  if (error || !data) {
    if (error?.code === "23505") {
      throw new AppError("An account with this name already exists.", 409, "DUPLICATE_ACCOUNT");
    }
    throw new AppError(error?.message ?? "Failed to create account.", 500, "ACCOUNT_CREATE_FAILED");
  }

  return data;
}

export async function updateAccount(
  supabase: SupabaseClient,
  userId: string,
  accountId: string,
  input: Partial<UpsertAccountInput>,
): Promise<FinanceAccountRow> {
  const updates: Record<string, unknown> = {};
  if (input.name !== undefined) updates.name = input.name.trim();
  if (input.accountType !== undefined) updates.account_type = input.accountType;
  if (input.fundType !== undefined) updates.fund_type = input.fundType;
  if (input.isActive !== undefined) updates.is_active = input.isActive;
  if (input.notes !== undefined) updates.notes = input.notes?.trim() || null;

  if (
    input.initialBalanceCents !== undefined ||
    input.initialBalanceDate !== undefined
  ) {
    const hasBalance =
      input.initialBalanceCents !== null &&
      input.initialBalanceCents !== undefined;
    updates.initial_balance_cents = hasBalance ? input.initialBalanceCents : null;
    updates.initial_balance_date = hasBalance
      ? input.initialBalanceDate ?? null
      : null;
  }

  const { data, error } = await supabase
    .from("finance_accounts")
    .update(updates)
    .eq("id", accountId)
    .eq("user_id", userId)
    .select("*")
    .single<FinanceAccountRow>();

  if (error || !data) {
    if (error?.code === "PGRST116") {
      throw new AppError("Account not found.", 404, "ACCOUNT_NOT_FOUND");
    }
    if (error?.code === "23505") {
      throw new AppError("An account with this name already exists.", 409, "DUPLICATE_ACCOUNT");
    }
    throw new AppError(error?.message ?? "Failed to update account.", 500, "ACCOUNT_UPDATE_FAILED");
  }

  return data;
}

export async function deleteAccount(
  supabase: SupabaseClient,
  userId: string,
  accountId: string,
): Promise<void> {
  const [txCount, ruleCount, cardCount, payCount, contribCount] = await Promise.all([
    supabase
      .from("finance_transactions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("account_id", accountId),
    supabase
      .from("finance_recurring_rules")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("account_id", accountId),
    supabase
      .from("finance_credit_cards")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("payment_account_id", accountId),
    supabase
      .from("finance_payments")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("account_id", accountId),
    supabase
      .from("finance_contributions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("account_id", accountId),
  ]);

  const totalRefs =
    (txCount.count ?? 0) +
    (ruleCount.count ?? 0) +
    (cardCount.count ?? 0) +
    (payCount.count ?? 0) +
    (contribCount.count ?? 0);

  if (totalRefs > 0) {
    throw new AppError(
      "This account has linked financial history. Deactivate it instead of deleting to preserve audit trails.",
      409,
      "ACCOUNT_IN_USE",
    );
  }

  const { error } = await supabase
    .from("finance_accounts")
    .delete()
    .eq("id", accountId)
    .eq("user_id", userId);

  if (error) {
    throw new AppError(error.message, 500, "ACCOUNT_DELETE_FAILED");
  }
}

export async function listTransfers(
  supabase: SupabaseClient,
  userId: string,
): Promise<TransferPairView[]> {
  const [accounts, txRes] = await Promise.all([
    listAccounts(supabase, userId),
    supabase
      .from("finance_transactions")
      .select("*")
      .eq("user_id", userId)
      .eq("kind", "transfer")
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .returns<FinanceTransactionRow[]>(),
  ]);

  if (txRes.error) {
    throw new AppError(txRes.error.message, 500, "TRANSFERS_FETCH_FAILED");
  }

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const grouped = new Map<string, FinanceTransactionRow[]>();

  for (const row of txRes.data ?? []) {
    if (!row.transfer_group_id) continue;
    const list = grouped.get(row.transfer_group_id) ?? [];
    list.push(row);
    grouped.set(row.transfer_group_id, list);
  }

  const pairs: TransferPairView[] = [];
  for (const [groupId, rows] of grouped.entries()) {
    const outLeg = rows.find((r) => r.nature === "expense");
    const inLeg = rows.find((r) => r.nature === "income");
    if (!outLeg || !inLeg) continue;

    pairs.push({
      transferGroupId: groupId,
      description: outLeg.description,
      amountCents: outLeg.amount_cents,
      transferDate: outLeg.transaction_date,
      competenceMonth: outLeg.competence_month,
      status: outLeg.status,
      fromAccountId: outLeg.account_id,
      fromAccountName: accountById.get(outLeg.account_id)?.name ?? "Unknown",
      toAccountId: inLeg.account_id,
      toAccountName: accountById.get(inLeg.account_id)?.name ?? "Unknown",
      notes: outLeg.notes,
      cancellationReason: outLeg.cancellation_reason,
    });
  }

  return pairs;
}

export async function createTransfer(
  supabase: SupabaseClient,
  input: {
    fromAccountId: string;
    toAccountId: string;
    amountCents: number;
    transferDate: string;
    description: string;
    notes?: string | null;
    idempotencyKey?: string;
  },
): Promise<string> {
  const { data, error } = await supabase.rpc("create_finance_transfer", {
    p_from_account_id: input.fromAccountId,
    p_to_account_id: input.toAccountId,
    p_amount_cents: input.amountCents,
    p_transfer_date: input.transferDate,
    p_description: input.description,
    p_notes: input.notes ?? null,
    p_idempotency_key: input.idempotencyKey ?? null,
  });

  if (error || typeof data !== "string") {
    throw new AppError(
      error?.message ?? "Failed to create transfer.",
      400,
      "TRANSFER_CREATE_FAILED",
    );
  }

  return data;
}

export async function cancelTransfer(
  supabase: SupabaseClient,
  userId: string,
  transferGroupId: string,
  reason?: string | null,
): Promise<void> {
  const { error } = await supabase
    .from("finance_transactions")
    .update({
      status: "cancelled",
      cancelled_at: new Date().toISOString(),
      cancellation_reason: reason?.trim() || "Cancelled transfer",
    })
    .eq("user_id", userId)
    .eq("kind", "transfer")
    .eq("transfer_group_id", transferGroupId);

  if (error) {
    throw new AppError(error.message, 500, "TRANSFER_CANCEL_FAILED");
  }
}

export async function bootstrapFinanceDefaults(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ accountsCreated: number; categoriesCreated: number }> {
  const starterAccounts = [
    {
      user_id: userId,
      name: "Salary / Bank Account",
      account_type: "bank",
      fund_type: "free",
      initial_balance_cents: null,
      initial_balance_date: null,
      is_active: true,
    },
    {
      user_id: userId,
      name: "Cash",
      account_type: "cash",
      fund_type: "free",
      initial_balance_cents: null,
      initial_balance_date: null,
      is_active: true,
    },
    {
      user_id: userId,
      name: "Meal Voucher (VR)",
      account_type: "meal_voucher",
      fund_type: "restricted",
      initial_balance_cents: null,
      initial_balance_date: null,
      is_active: true,
    },
    {
      user_id: userId,
      name: "Food Voucher (VA)",
      account_type: "food_voucher",
      fund_type: "restricted",
      initial_balance_cents: null,
      initial_balance_date: null,
      is_active: true,
    },
  ];

  const starterCategories = [
    { user_id: userId, name: "Salary", nature: "income", icon: "banknote", color: "#22C55E", default_budget_group: null, sort_order: 1 },
    { user_id: userId, name: "Benefits", nature: "income", icon: "ticket", color: "#3B82F6", default_budget_group: null, sort_order: 2 },
    { user_id: userId, name: "Other Income", nature: "income", icon: "plus-circle", color: "#A1A1AA", default_budget_group: null, sort_order: 3 },
    { user_id: userId, name: "Housing", nature: "expense", icon: "home", color: "#F5F5F5", default_budget_group: "Fixed Expenses", sort_order: 1 },
    { user_id: userId, name: "Utilities", nature: "expense", icon: "zap", color: "#A1A1AA", default_budget_group: "Fixed Expenses", sort_order: 2 },
    { user_id: userId, name: "Transport", nature: "expense", icon: "car", color: "#3B82F6", default_budget_group: "Variable Expenses", sort_order: 3 },
    { user_id: userId, name: "Groceries", nature: "expense", icon: "shopping-cart", color: "#22C55E", default_budget_group: "Variable Expenses", sort_order: 4 },
    { user_id: userId, name: "Meals", nature: "expense", icon: "utensils", color: "#F59E0B", default_budget_group: "Variable Expenses", sort_order: 5 },
    { user_id: userId, name: "Health", nature: "expense", icon: "heart-pulse", color: "#EF4444", default_budget_group: "Fixed Expenses", sort_order: 6 },
    { user_id: userId, name: "Education", nature: "expense", icon: "graduation-cap", color: "#60A5FA", default_budget_group: "Fixed Expenses", sort_order: 7 },
    { user_id: userId, name: "Subscriptions", nature: "expense", icon: "repeat", color: "#A1A1AA", default_budget_group: "Fixed Expenses", sort_order: 8 },
    { user_id: userId, name: "Leisure", nature: "expense", icon: "coffee", color: "#FBBF24", default_budget_group: "Leisure", sort_order: 9 },
    { user_id: userId, name: "Shopping", nature: "expense", icon: "shopping-bag", color: "#D4D4D8", default_budget_group: "Leisure", sort_order: 10 },
    { user_id: userId, name: "Other", nature: "expense", icon: "circle", color: "#8A8A93", default_budget_group: "Variable Expenses", sort_order: 11 },
  ];

  const [accRes, catRes] = await Promise.all([
    supabase
      .from("finance_accounts")
      .upsert(starterAccounts, {
        onConflict: "user_id,name",
        ignoreDuplicates: true,
      })
      .select("id"),
    supabase
      .from("finance_categories")
      .upsert(starterCategories, {
        onConflict: "user_id,nature,name",
        ignoreDuplicates: true,
      })
      .select("id"),
  ]);

  if (accRes.error) {
    throw new AppError(accRes.error.message, 500, "BOOTSTRAP_ACCOUNTS_FAILED");
  }
  if (catRes.error) {
    throw new AppError(catRes.error.message, 500, "BOOTSTRAP_CATEGORIES_FAILED");
  }

  return {
    accountsCreated: accRes.data?.length ?? 0,
    categoriesCreated: catRes.data?.length ?? 0,
  };
}
