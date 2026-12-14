import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/supabase/server";
import {
  computeBudgetMonthView,
  computeGoalProgressView,
} from "../domain/budget-and-goals";
import { addMonthsToMonthKey, getFinanceTodayISO, getMonthKeyFromISODate } from "../domain/dates";
import { buildFreeExpenseMapsForMonth } from "../domain/metrics";
import type {
  BudgetBaseMode,
  BudgetGroupType,
  BudgetMonthView,
  ContributionDirection,
  FinanceAccountRow,
  FinanceBudgetCategoryLinkRow,
  FinanceBudgetGroupRow,
  FinanceBudgetRow,
  FinanceCategoryRow,
  FinanceContributionRow,
  FinanceGoalRow,
  FinanceGoalTrackingMode,
  FinanceGoalType,
  FinanceInstallmentRow,
  FinanceTransactionRow,
  GoalProgressView,
} from "../domain/types";
import { listAccounts } from "./accounts.service";
import { listCategories } from "./categories.service";
import { ensureRecurringOccurrencesForMonth } from "./recurring.service";

export interface BudgetWorkspaceData {
  monthKey: string;
  todayISO: string;
  budgetView: BudgetMonthView;
  goals: GoalProgressView[];
  contributions: FinanceContributionRow[];
  freeAccounts: FinanceAccountRow[];
  expenseCategories: FinanceCategoryRow[];
  allCategories: FinanceCategoryRow[];
  plannedFreeIncomeCents: number;
  receivedFreeIncomeCents: number;
  restrictedBenefitsPlannedCents: number;
  restrictedBenefitsReceivedCents: number;
}

export async function getBudgetWorkspaceData(
  supabase: SupabaseClient,
  userId: string,
  monthKey: string,
  profileTimeZone: string,
): Promise<BudgetWorkspaceData> {
  await ensureRecurringOccurrencesForMonth(supabase, userId, monthKey);
  const todayISO = getFinanceTodayISO(profileTimeZone);

  const [
    accounts,
    categories,
    txRes,
    instRes,
    budgetRes,
    goalsRes,
    contribRes,
  ] = await Promise.all([
    listAccounts(supabase, userId),
    listCategories(supabase, userId, { includeArchived: true }),
    supabase
      .from("finance_transactions")
      .select("*")
      .eq("user_id", userId)
      .neq("kind", "transfer")
      .neq("status", "cancelled")
      .returns<FinanceTransactionRow[]>(),
    supabase
      .from("finance_installments")
      .select("*")
      .eq("user_id", userId)
      .eq("billing_month", monthKey)
      .neq("status", "cancelled")
      .returns<FinanceInstallmentRow[]>(),
    supabase
      .from("finance_budgets")
      .select("*")
      .eq("user_id", userId)
      .eq("month_key", monthKey)
      .maybeSingle<FinanceBudgetRow>(),
    supabase
      .from("finance_goals")
      .select("*")
      .eq("user_id", userId)
      .eq("month_key", monthKey)
      .order("created_at", { ascending: true })
      .returns<FinanceGoalRow[]>(),
    supabase
      .from("finance_contributions")
      .select("*")
      .eq("user_id", userId)
      .eq("competence_month", monthKey)
      .order("contribution_date", { ascending: false })
      .order("created_at", { ascending: false })
      .returns<FinanceContributionRow[]>(),
  ]);

  for (const res of [txRes, instRes, budgetRes, goalsRes, contribRes]) {
    if (res.error) {
      throw new AppError(res.error.message, 500, "BUDGET_FETCH_FAILED");
    }
  }

  const budget = budgetRes.data ?? null;
  let groups: FinanceBudgetGroupRow[] = [];
  let links: FinanceBudgetCategoryLinkRow[] = [];

  if (budget) {
    const [groupsRes, linksRes] = await Promise.all([
      supabase
        .from("finance_budget_groups")
        .select("*")
        .eq("user_id", userId)
        .eq("budget_id", budget.id)
        .order("sort_order", { ascending: true })
        .returns<FinanceBudgetGroupRow[]>(),
      supabase
        .from("finance_budget_category_links")
        .select("*")
        .eq("user_id", userId)
        .eq("budget_id", budget.id)
        .returns<FinanceBudgetCategoryLinkRow[]>(),
    ]);

    if (groupsRes.error) {
      throw new AppError(groupsRes.error.message, 500, "BUDGET_GROUPS_FETCH_FAILED");
    }
    if (linksRes.error) {
      throw new AppError(linksRes.error.message, 500, "BUDGET_LINKS_FETCH_FAILED");
    }

    groups = groupsRes.data ?? [];
    links = linksRes.data ?? [];
  }

  const transactions = txRes.data ?? [];
  const installments = instRes.data ?? [];
  const contributions = contribRes.data ?? [];
  const accountById = new Map(accounts.map((a) => [a.id, a]));

  let plannedFreeIncomeCents = 0;
  let receivedFreeIncomeCents = 0;
  let restrictedBenefitsPlannedCents = 0;
  let restrictedBenefitsReceivedCents = 0;

  for (const tx of transactions) {
    if (tx.nature !== "income") continue;
    const acc = accountById.get(tx.account_id);
    if (!acc) continue;

    const inComp = tx.competence_month === monthKey;
    const inCash =
      tx.status === "settled" &&
      tx.settlement_date !== null &&
      getMonthKeyFromISODate(tx.settlement_date) === monthKey;

    if (acc.fund_type === "free") {
      if (inComp) plannedFreeIncomeCents += tx.amount_cents;
      if (inCash) receivedFreeIncomeCents += tx.amount_cents;
    } else {
      if (inComp) restrictedBenefitsPlannedCents += tx.amount_cents;
      if (inCash) restrictedBenefitsReceivedCents += tx.amount_cents;
    }
  }

  const { committedByCategory, paidDirectByCategory } =
    buildFreeExpenseMapsForMonth({
      monthKey,
      accounts,
      transactions,
      installments,
    });

  const budgetView = computeBudgetMonthView({
    monthKey,
    budget,
    groups,
    links,
    categories,
    freeCommittedExpensesByCategory: committedByCategory,
    freePaidExpensesByCategory: paidDirectByCategory,
    contributions,
    plannedFreeIncomeCents,
    receivedFreeIncomeCents,
  });

  const goals = computeGoalProgressView({
    monthKey,
    goals: goalsRes.data ?? [],
    categories,
    groups,
    links,
    freeCommittedExpensesByCategory: committedByCategory,
    contributions,
  });

  return {
    monthKey,
    todayISO,
    budgetView,
    goals,
    contributions,
    freeAccounts: accounts.filter((a) => a.fund_type === "free" && a.is_active),
    expenseCategories: categories.filter(
      (c) => c.nature === "expense" && !c.is_archived,
    ),
    allCategories: categories,
    plannedFreeIncomeCents,
    receivedFreeIncomeCents,
    restrictedBenefitsPlannedCents,
    restrictedBenefitsReceivedCents,
  };
}

export async function saveMonthlyBudget(
  supabase: SupabaseClient,
  userId: string,
  input: {
    monthKey: string;
    baseMode: BudgetBaseMode;
    manualBaseCents?: number | null;
    notes?: string | null;
    groups: Array<{
      id?: string;
      name: string;
      percentageBps: number;
      groupType: BudgetGroupType;
      categoryIds: string[];
    }>;
  },
): Promise<FinanceBudgetRow> {
  const { data: budget, error: budgetErr } = await supabase
    .from("finance_budgets")
    .upsert(
      {
        user_id: userId,
        month_key: input.monthKey,
        base_mode: input.baseMode,
        manual_base_cents:
          input.baseMode === "manual" ? input.manualBaseCents ?? 0 : null,
        notes: input.notes?.trim() || null,
      },
      { onConflict: "user_id,month_key" },
    )
    .select("*")
    .single<FinanceBudgetRow>();

  if (budgetErr || !budget) {
    throw new AppError(
      budgetErr?.message ?? "Failed to save monthly budget.",
      400,
      "BUDGET_SAVE_FAILED",
    );
  }

  // Fetch existing groups so we preserve IDs when editing existing slices
  const { data: existingGroups } = await supabase
    .from("finance_budget_groups")
    .select("*")
    .eq("user_id", userId)
    .eq("budget_id", budget.id)
    .returns<FinanceBudgetGroupRow[]>();

  const existingIds = new Set((existingGroups ?? []).map((g) => g.id));
  const retainedIds = new Set(
    input.groups
      .map((g) => g.id)
      .filter((id): id is string => Boolean(id && existingIds.has(id))),
  );

  // Remove old links first so group/category reassignment never hits uniqueness
  await supabase
    .from("finance_budget_category_links")
    .delete()
    .eq("user_id", userId)
    .eq("budget_id", budget.id);

  // Delete removed groups before inserting/updating new percentages so deferred/statement total checks stay valid
  const toDeleteIds = Array.from(existingIds).filter((id) => !retainedIds.has(id));
  if (toDeleteIds.length > 0) {
    await supabase
      .from("finance_budget_groups")
      .delete()
      .eq("user_id", userId)
      .in("id", toDeleteIds);
  }

  // Temporarily shrink retained groups' percentages? Wait: trg_validate_finance_budget_percentage_total
  // is DEFERRABLE INITIALLY DEFERRED, so within a single transaction it validates at commit!
  // However, Supabase PostgREST runs each HTTP call in its own transaction, so if a user swaps
  // percentages (e.g. Group A 50% -> 40%, Group B 50% -> 60%), updating B before A would temporarily sum to 110%.
  // Ordering updates by decreasing delta (shrinks first, then grows, then new inserts) guarantees intermediate sums NEVER exceed 100%!
  const existingMap = new Map((existingGroups ?? []).map((g) => [g.id, g]));

  const existingUpdates = input.groups
    .map((g, idx) => ({ ...g, sortOrder: idx }))
    .filter((g) => g.id && retainedIds.has(g.id))
    .sort((a, b) => {
      const prevA = existingMap.get(a.id!)?.percentage_bps ?? 0;
      const prevB = existingMap.get(b.id!)?.percentage_bps ?? 0;
      return a.percentageBps - prevA - (b.percentageBps - prevB);
    });

  const resolvedGroupIds: Array<{ groupId: string; categoryIds: string[] }> = [];

  for (const g of existingUpdates) {
    const { data: updatedGroup, error: updErr } = await supabase
      .from("finance_budget_groups")
      .update({
        name: g.name.trim(),
        percentage_bps: g.percentageBps,
        group_type: g.groupType,
        sort_order: g.sortOrder,
      })
      .eq("id", g.id!)
      .eq("user_id", userId)
      .select("id")
      .single<{ id: string }>();

    if (updErr || !updatedGroup) {
      throw new AppError(
        updErr?.message ?? "Failed to update budget slice.",
        400,
        "BUDGET_GROUP_UPDATE_FAILED",
      );
    }

    if (g.groupType === "expense_limit") {
      resolvedGroupIds.push({
        groupId: updatedGroup.id,
        categoryIds: g.categoryIds,
      });
    }
  }

  const newInserts = input.groups
    .map((g, idx) => ({ ...g, sortOrder: idx }))
    .filter((g) => !g.id || !retainedIds.has(g.id));

  for (const g of newInserts) {
    const { data: insertedGroup, error: insErr } = await supabase
      .from("finance_budget_groups")
      .insert({
        budget_id: budget.id,
        user_id: userId,
        name: g.name.trim(),
        percentage_bps: g.percentageBps,
        group_type: g.groupType,
        sort_order: g.sortOrder,
      })
      .select("id")
      .single<{ id: string }>();

    if (insErr || !insertedGroup) {
      throw new AppError(
        insErr?.message ?? "Failed to create budget slice.",
        400,
        "BUDGET_GROUP_CREATE_FAILED",
      );
    }

    if (g.groupType === "expense_limit") {
      resolvedGroupIds.push({
        groupId: insertedGroup.id,
        categoryIds: g.categoryIds,
      });
    }
  }

  const linksToInsert = resolvedGroupIds.flatMap((item) =>
    item.categoryIds.map((categoryId) => ({
      budget_id: budget.id,
      budget_group_id: item.groupId,
      category_id: categoryId,
      user_id: userId,
    })),
  );

  if (linksToInsert.length > 0) {
    const { error: linkErr } = await supabase
      .from("finance_budget_category_links")
      .insert(linksToInsert);

    if (linkErr) {
      throw new AppError(linkErr.message, 400, "BUDGET_LINKS_SAVE_FAILED");
    }
  }

  return budget;
}

export async function copyPreviousMonthBudget(
  supabase: SupabaseClient,
  userId: string,
  targetMonthKey: string,
): Promise<FinanceBudgetRow> {
  const prevMonthKey = addMonthsToMonthKey(targetMonthKey, -1);
  const { data: prevBudget, error: prevErr } = await supabase
    .from("finance_budgets")
    .select("*")
    .eq("user_id", userId)
    .eq("month_key", prevMonthKey)
    .maybeSingle<FinanceBudgetRow>();

  if (prevErr) {
    throw new AppError(prevErr.message, 500, "PREV_BUDGET_FETCH_FAILED");
  }

  if (!prevBudget) {
    throw new AppError(
      `No budget configuration found for ${prevMonthKey} to copy.`,
      404,
      "PREV_BUDGET_NOT_FOUND",
    );
  }

  const [groupsRes, linksRes] = await Promise.all([
    supabase
      .from("finance_budget_groups")
      .select("*")
      .eq("user_id", userId)
      .eq("budget_id", prevBudget.id)
      .order("sort_order", { ascending: true })
      .returns<FinanceBudgetGroupRow[]>(),
    supabase
      .from("finance_budget_category_links")
      .select("*")
      .eq("user_id", userId)
      .eq("budget_id", prevBudget.id)
      .returns<FinanceBudgetCategoryLinkRow[]>(),
  ]);

  if (groupsRes.error || linksRes.error) {
    throw new AppError("Failed to read previous month budget slices.", 500, "PREV_BUDGET_GROUPS_FAILED");
  }

  const linksByGroup = new Map<string, string[]>();
  for (const l of linksRes.data ?? []) {
    const arr = linksByGroup.get(l.budget_group_id) ?? [];
    arr.push(l.category_id);
    linksByGroup.set(l.budget_group_id, arr);
  }

  return saveMonthlyBudget(supabase, userId, {
    monthKey: targetMonthKey,
    baseMode: prevBudget.base_mode,
    manualBaseCents: prevBudget.manual_base_cents,
    notes: prevBudget.notes,
    groups: (groupsRes.data ?? []).map((g) => ({
      name: g.name,
      percentageBps: g.percentage_bps,
      groupType: g.group_type,
      categoryIds: linksByGroup.get(g.id) ?? [],
    })),
  });
}

export async function toggleBudgetClosedSnapshot(
  supabase: SupabaseClient,
  userId: string,
  monthKey: string,
  close: boolean,
  snapshotBaseCents: number,
): Promise<FinanceBudgetRow> {
  const { data: existing } = await supabase
    .from("finance_budgets")
    .select("*")
    .eq("user_id", userId)
    .eq("month_key", monthKey)
    .maybeSingle<FinanceBudgetRow>();

  if (!existing) {
    throw new AppError(
      "Configure the monthly budget before locking a closed snapshot.",
      404,
      "BUDGET_NOT_FOUND",
    );
  }

  const { data, error } = await supabase
    .from("finance_budgets")
    .update({
      closed_at: close ? new Date().toISOString() : null,
      snapshot_base_cents: close ? Math.max(snapshotBaseCents, 0) : null,
    })
    .eq("id", existing.id)
    .eq("user_id", userId)
    .select("*")
    .single<FinanceBudgetRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? "Failed to update budget snapshot.",
      400,
      "BUDGET_SNAPSHOT_FAILED",
    );
  }

  return data;
}

export async function createContribution(
  supabase: SupabaseClient,
  userId: string,
  input: {
    accountId: string;
    budgetGroupId?: string | null;
    goalId?: string | null;
    competenceMonth?: string;
    contributionDate: string;
    direction: ContributionDirection;
    amountCents: number;
    description: string;
    relatedContributionId?: string | null;
    notes?: string | null;
    idempotencyKey?: string;
  },
): Promise<FinanceContributionRow> {
  if (input.idempotencyKey) {
    const { data: existing } = await supabase
      .from("finance_contributions")
      .select("*")
      .eq("user_id", userId)
      .eq("idempotency_key", input.idempotencyKey)
      .maybeSingle<FinanceContributionRow>();

    if (existing) return existing;
  }

  const competenceMonth =
    input.competenceMonth ?? getMonthKeyFromISODate(input.contributionDate);

  const { data, error } = await supabase
    .from("finance_contributions")
    .insert({
      user_id: userId,
      account_id: input.accountId,
      budget_group_id: input.budgetGroupId ?? null,
      goal_id: input.goalId ?? null,
      competence_month: competenceMonth,
      contribution_date: input.contributionDate,
      direction: input.direction,
      amount_cents: input.amountCents,
      status: "settled",
      description: input.description.trim(),
      related_contribution_id: input.relatedContributionId ?? null,
      notes: input.notes?.trim() || null,
      idempotency_key: input.idempotencyKey ?? null,
    })
    .select("*")
    .single<FinanceContributionRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? "Failed to record contribution.",
      400,
      "CONTRIBUTION_CREATE_FAILED",
    );
  }

  return data;
}

export async function cancelContribution(
  supabase: SupabaseClient,
  userId: string,
  contributionId: string,
): Promise<FinanceContributionRow> {
  const { data, error } = await supabase
    .from("finance_contributions")
    .update({ status: "cancelled" })
    .eq("id", contributionId)
    .eq("user_id", userId)
    .select("*")
    .single<FinanceContributionRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? "Failed to cancel contribution.",
      400,
      "CONTRIBUTION_CANCEL_FAILED",
    );
  }

  return data;
}

export async function createFinanceGoal(
  supabase: SupabaseClient,
  userId: string,
  input: {
    monthKey: string;
    title: string;
    goalType: FinanceGoalType;
    targetAmountCents: number;
    trackingMode: FinanceGoalTrackingMode;
    categoryId?: string | null;
    budgetGroupId?: string | null;
    manualProgressCents?: number;
    notes?: string | null;
  },
): Promise<FinanceGoalRow> {
  const { data, error } = await supabase
    .from("finance_goals")
    .insert({
      user_id: userId,
      month_key: input.monthKey,
      title: input.title.trim(),
      goal_type: input.goalType,
      target_amount_cents: input.targetAmountCents,
      tracking_mode: input.trackingMode,
      category_id: input.categoryId ?? null,
      budget_group_id: input.budgetGroupId ?? null,
      manual_progress_cents:
        input.trackingMode === "manual" ? input.manualProgressCents ?? 0 : 0,
      notes: input.notes?.trim() || null,
    })
    .select("*")
    .single<FinanceGoalRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? "Failed to create finance goal.",
      400,
      "FINANCE_GOAL_CREATE_FAILED",
    );
  }

  return data;
}

export async function updateFinanceGoal(
  supabase: SupabaseClient,
  userId: string,
  goalId: string,
  input: Partial<{
    title: string;
    goalType: FinanceGoalType;
    targetAmountCents: number;
    trackingMode: FinanceGoalTrackingMode;
    categoryId: string | null;
    budgetGroupId: string | null;
    manualProgressCents: number;
    notes: string | null;
  }>,
): Promise<FinanceGoalRow> {
  const updates: Record<string, unknown> = {};
  if (input.title !== undefined) updates.title = input.title.trim();
  if (input.goalType !== undefined) updates.goal_type = input.goalType;
  if (input.targetAmountCents !== undefined) updates.target_amount_cents = input.targetAmountCents;
  if (input.trackingMode !== undefined) updates.tracking_mode = input.trackingMode;
  if (input.categoryId !== undefined) updates.category_id = input.categoryId;
  if (input.budgetGroupId !== undefined) updates.budget_group_id = input.budgetGroupId;
  if (input.manualProgressCents !== undefined) {
    updates.manual_progress_cents = input.manualProgressCents;
  }
  if (input.notes !== undefined) updates.notes = input.notes?.trim() || null;

  const { data, error } = await supabase
    .from("finance_goals")
    .update(updates)
    .eq("id", goalId)
    .eq("user_id", userId)
    .select("*")
    .single<FinanceGoalRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? "Failed to update finance goal.",
      400,
      "FINANCE_GOAL_UPDATE_FAILED",
    );
  }

  return data;
}

export async function deleteFinanceGoal(
  supabase: SupabaseClient,
  userId: string,
  goalId: string,
): Promise<void> {
  const { error } = await supabase
    .from("finance_goals")
    .delete()
    .eq("id", goalId)
    .eq("user_id", userId);

  if (error) {
    throw new AppError(error.message, 500, "FINANCE_GOAL_DELETE_FAILED");
  }
}

export async function copyFinanceGoalsToNextMonth(
  supabase: SupabaseClient,
  userId: string,
  sourceMonthKey: string,
): Promise<{ copiedCount: number; targetMonthKey: string }> {
  const targetMonthKey = addMonthsToMonthKey(sourceMonthKey, 1);

  const [sourceRes, targetBudgetRes] = await Promise.all([
    supabase
      .from("finance_goals")
      .select("*")
      .eq("user_id", userId)
      .eq("month_key", sourceMonthKey)
      .returns<FinanceGoalRow[]>(),
    supabase
      .from("finance_budgets")
      .select("id")
      .eq("user_id", userId)
      .eq("month_key", targetMonthKey)
      .maybeSingle<{ id: string }>(),
  ]);

  if (sourceRes.error) {
    throw new AppError(sourceRes.error.message, 500, "GOALS_COPY_FAILED");
  }

  const sourceGoals = sourceRes.data ?? [];
  if (sourceGoals.length === 0) {
    return { copiedCount: 0, targetMonthKey };
  }

  // Remap budget_group_id by group name if target month already has a budget
  const groupNameMap = new Map<string, string>();
  const sourceGroupIds = sourceGoals
    .map((g) => g.budget_group_id)
    .filter((id): id is string => Boolean(id));

  if (sourceGroupIds.length > 0 && targetBudgetRes.data?.id) {
    const [srcGroupsRes, dstGroupsRes] = await Promise.all([
      supabase
        .from("finance_budget_groups")
        .select("id, name")
        .eq("user_id", userId)
        .in("id", sourceGroupIds),
      supabase
        .from("finance_budget_groups")
        .select("id, name")
        .eq("user_id", userId)
        .eq("budget_id", targetBudgetRes.data.id),
    ]);

    const dstByName = new Map(
      (dstGroupsRes.data ?? []).map((g) => [
        (g.name as string).toLowerCase(),
        g.id as string,
      ]),
    );

    for (const sg of srcGroupsRes.data ?? []) {
      const matchId = dstByName.get((sg.name as string).toLowerCase());
      if (matchId) {
        groupNameMap.set(sg.id as string, matchId);
      }
    }
  }

  const rowsToInsert = sourceGoals.map((g) => ({
    user_id: userId,
    month_key: targetMonthKey,
    title: g.title,
    goal_type: g.goal_type,
    target_amount_cents: g.target_amount_cents,
    tracking_mode: g.tracking_mode,
    category_id: g.category_id,
    budget_group_id: g.budget_group_id
      ? groupNameMap.get(g.budget_group_id) ?? null
      : null,
    manual_progress_cents: 0, // Copy structure, never historical progress
    notes: g.notes,
  }));

  const { data: inserted, error: insErr } = await supabase
    .from("finance_goals")
    .insert(rowsToInsert)
    .select("id");

  if (insErr) {
    throw new AppError(insErr.message, 500, "GOALS_COPY_FAILED");
  }

  return {
    copiedCount: inserted?.length ?? rowsToInsert.length,
    targetMonthKey,
  };
}
