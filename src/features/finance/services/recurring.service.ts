import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/supabase/server";
import { getCurrentFinanceMonthKey, getFinanceTodayISO } from "../domain/dates";
import { enrichTransactions } from "../domain/metrics";
import { computeRecurringOccurrencesForMonth } from "../domain/recurring";
import type {
  FinanceAccountRow,
  FinanceCategoryRow,
  FinanceNature,
  FinanceRecurringRuleRow,
  FinanceTransactionRow,
  FinanceTransactionView,
  PaymentMethod,
  RecurringFrequency,
} from "../domain/types";
import { listAccounts } from "./accounts.service";
import { listCategories } from "./categories.service";

export interface UpsertRecurringRuleInput {
  nature: FinanceNature;
  description: string;
  categoryId: string;
  accountId: string;
  amountCents: number;
  paymentMethod: PaymentMethod;
  frequency: RecurringFrequency;
  dayOfMonth?: number | null;
  startDate: string;
  endDate?: string | null;
  isActive: boolean;
  notes?: string | null;
}

export async function ensureRecurringOccurrencesForMonth(
  supabase: SupabaseClient,
  userId: string,
  monthKey: string,
): Promise<void> {
  const { data: rules, error: rulesError } = await supabase
    .from("finance_recurring_rules")
    .select("*")
    .eq("user_id", userId)
    .eq("is_active", true)
    .returns<FinanceRecurringRuleRow[]>();

  if (rulesError) {
    throw new AppError(rulesError.message, 500, "RECURRING_RULES_FETCH_FAILED");
  }

  if (!rules || rules.length === 0) return;

  const candidates: Array<{
    rule: FinanceRecurringRuleRow;
    occurrenceDate: string;
    competenceMonth: string;
    periodKey: string;
  }> = [];

  for (const rule of rules) {
    const planned = computeRecurringOccurrencesForMonth(rule, monthKey);
    for (const item of planned) {
      candidates.push({
        rule,
        occurrenceDate: item.occurrenceDate,
        competenceMonth: item.competenceMonth,
        periodKey: item.periodKey,
      });
    }
  }

  if (candidates.length === 0) return;

  const ruleIds = Array.from(new Set(candidates.map((c) => c.rule.id)));
  const { data: existingRows, error: existingErr } = await supabase
    .from("finance_transactions")
    .select("recurring_rule_id, recurring_period_key")
    .eq("user_id", userId)
    .in("recurring_rule_id", ruleIds);

  if (existingErr) {
    throw new AppError(existingErr.message, 500, "RECURRING_CHECK_FAILED");
  }

  const existingKeys = new Set(
    (existingRows ?? []).map(
      (r) => `${r.recurring_rule_id as string}:${r.recurring_period_key as string}`,
    ),
  );

  const toInsert = candidates
    .filter((c) => !existingKeys.has(`${c.rule.id}:${c.periodKey}`))
    .map((c) => ({
      user_id: userId,
      kind: "recurring_occurrence",
      nature: c.rule.nature,
      description: c.rule.description,
      amount_cents: c.rule.amount_cents,
      expected_amount_cents: c.rule.amount_cents,
      category_id: c.rule.category_id,
      account_id: c.rule.account_id,
      competence_month: c.competenceMonth,
      transaction_date: c.occurrenceDate,
      due_date: c.occurrenceDate,
      settlement_date: null,
      settled_at: null,
      status: "pending",
      payment_method: c.rule.payment_method,
      recurring_rule_id: c.rule.id,
      recurring_period_key: c.periodKey,
      is_overridden: false,
      notes: c.rule.notes,
    }));

  if (toInsert.length === 0) return;

  const { error: insertErr } = await supabase
    .from("finance_transactions")
    .upsert(toInsert, {
      onConflict: "recurring_rule_id,recurring_period_key",
      ignoreDuplicates: true,
    });

  if (insertErr) {
    throw new AppError(insertErr.message, 500, "RECURRING_MATERIALIZE_FAILED");
  }
}

export interface RecurringWorkspaceData {
  monthKey: string;
  todayISO: string;
  rules: FinanceRecurringRuleRow[];
  occurrences: FinanceTransactionView[];
  accounts: FinanceAccountRow[];
  categories: FinanceCategoryRow[];
}

export async function listRecurringWorkspaceData(
  supabase: SupabaseClient,
  userId: string,
  monthKey: string,
  profileTimeZone: string,
): Promise<RecurringWorkspaceData> {
  await ensureRecurringOccurrencesForMonth(supabase, userId, monthKey);
  const todayISO = getFinanceTodayISO(profileTimeZone);

  const [rulesRes, occRes, accounts, categories] = await Promise.all([
    supabase
      .from("finance_recurring_rules")
      .select("*")
      .eq("user_id", userId)
      .order("is_active", { ascending: false })
      .order("nature", { ascending: true })
      .order("description", { ascending: true })
      .returns<FinanceRecurringRuleRow[]>(),
    supabase
      .from("finance_transactions")
      .select("*")
      .eq("user_id", userId)
      .eq("kind", "recurring_occurrence")
      .eq("competence_month", monthKey)
      .order("transaction_date", { ascending: true })
      .order("description", { ascending: true })
      .returns<FinanceTransactionRow[]>(),
    listAccounts(supabase, userId),
    listCategories(supabase, userId, { includeArchived: true }),
  ]);

  if (rulesRes.error) {
    throw new AppError(rulesRes.error.message, 500, "RECURRING_RULES_FETCH_FAILED");
  }
  if (occRes.error) {
    throw new AppError(occRes.error.message, 500, "RECURRING_OCCURRENCES_FETCH_FAILED");
  }

  return {
    monthKey,
    todayISO,
    rules: rulesRes.data ?? [],
    occurrences: enrichTransactions({
      transactions: occRes.data ?? [],
      accounts,
      categories,
      todayISO,
    }),
    accounts,
    categories,
  };
}

export async function createRecurringRule(
  supabase: SupabaseClient,
  userId: string,
  input: UpsertRecurringRuleInput,
): Promise<FinanceRecurringRuleRow> {
  const { data, error } = await supabase
    .from("finance_recurring_rules")
    .insert({
      user_id: userId,
      nature: input.nature,
      description: input.description.trim(),
      category_id: input.categoryId,
      account_id: input.accountId,
      amount_cents: input.amountCents,
      payment_method: input.paymentMethod,
      frequency: input.frequency,
      day_of_month: input.dayOfMonth ?? null,
      start_date: input.startDate,
      end_date: input.endDate || null,
      is_active: input.isActive,
      notes: input.notes?.trim() || null,
    })
    .select("*")
    .single<FinanceRecurringRuleRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? "Failed to create recurring rule.",
      400,
      "RECURRING_CREATE_FAILED",
    );
  }

  return data;
}

export async function updateRecurringRule(
  supabase: SupabaseClient,
  userId: string,
  ruleId: string,
  input: Partial<UpsertRecurringRuleInput> & {
    scope?: "future_unsettled" | "new_only";
    effectiveMonth?: string;
  },
  profileTimeZone: string,
): Promise<FinanceRecurringRuleRow> {
  const { data: existing, error: fetchErr } = await supabase
    .from("finance_recurring_rules")
    .select("*")
    .eq("id", ruleId)
    .eq("user_id", userId)
    .single<FinanceRecurringRuleRow>();

  if (fetchErr || !existing) {
    throw new AppError("Recurring rule not found.", 404, "RECURRING_NOT_FOUND");
  }

  const updates: Record<string, unknown> = {};
  if (input.nature !== undefined) updates.nature = input.nature;
  if (input.description !== undefined) updates.description = input.description.trim();
  if (input.categoryId !== undefined) updates.category_id = input.categoryId;
  if (input.accountId !== undefined) updates.account_id = input.accountId;
  if (input.amountCents !== undefined) updates.amount_cents = input.amountCents;
  if (input.paymentMethod !== undefined) updates.payment_method = input.paymentMethod;
  if (input.frequency !== undefined) updates.frequency = input.frequency;
  if (input.dayOfMonth !== undefined) updates.day_of_month = input.dayOfMonth ?? null;
  if (input.startDate !== undefined) updates.start_date = input.startDate;
  if (input.endDate !== undefined) updates.end_date = input.endDate || null;
  if (input.isActive !== undefined) updates.is_active = input.isActive;
  if (input.notes !== undefined) updates.notes = input.notes?.trim() || null;

  const { data: updated, error: updateErr } = await supabase
    .from("finance_recurring_rules")
    .update(updates)
    .eq("id", ruleId)
    .eq("user_id", userId)
    .select("*")
    .single<FinanceRecurringRuleRow>();

  if (updateErr || !updated) {
    throw new AppError(
      updateErr?.message ?? "Failed to update recurring rule.",
      400,
      "RECURRING_UPDATE_FAILED",
    );
  }

  // Only update future unsettled non-overridden occurrences if requested;
  // settled & historical occurrences are NEVER modified.
  if (input.scope === "future_unsettled") {
    const effectiveMonth =
      input.effectiveMonth ?? getCurrentFinanceMonthKey(profileTimeZone);

    const occUpdates: Record<string, unknown> = {};
    if (input.description !== undefined) occUpdates.description = updated.description;
    if (input.amountCents !== undefined) {
      occUpdates.amount_cents = updated.amount_cents;
      occUpdates.expected_amount_cents = updated.amount_cents;
    }
    if (input.categoryId !== undefined) occUpdates.category_id = updated.category_id;
    if (input.accountId !== undefined) occUpdates.account_id = updated.account_id;
    if (input.paymentMethod !== undefined) occUpdates.payment_method = updated.payment_method;

    if (Object.keys(occUpdates).length > 0) {
      await supabase
        .from("finance_transactions")
        .update(occUpdates)
        .eq("user_id", userId)
        .eq("recurring_rule_id", ruleId)
        .eq("status", "pending")
        .eq("is_overridden", false)
        .gte("competence_month", effectiveMonth);
    }
  }

  return updated;
}

export async function deleteRecurringRule(
  supabase: SupabaseClient,
  userId: string,
  ruleId: string,
): Promise<void> {
  // Note: FK on finance_transactions.recurring_rule_id is ON DELETE SET NULL,
  // so historical settled/cancelled occurrences remain preserved.
  const { error } = await supabase
    .from("finance_recurring_rules")
    .delete()
    .eq("id", ruleId)
    .eq("user_id", userId);

  if (error) {
    throw new AppError(error.message, 500, "RECURRING_DELETE_FAILED");
  }
}
