import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/supabase/server";
import type { FinanceCategoryRow, FinanceNature } from "../domain/types";

export interface CreateCategoryInput {
  name: string;
  nature: FinanceNature;
  icon?: string | null;
  color?: string | null;
  defaultBudgetGroup?: string | null;
  isArchived?: boolean;
  sortOrder?: number;
}

export interface UpdateCategoryInput {
  name?: string;
  icon?: string | null;
  color?: string | null;
  defaultBudgetGroup?: string | null;
  isArchived?: boolean;
  sortOrder?: number;
}

export async function listCategories(
  supabase: SupabaseClient,
  userId: string,
  options?: { includeArchived?: boolean; nature?: FinanceNature },
): Promise<FinanceCategoryRow[]> {
  let query = supabase
    .from("finance_categories")
    .select("*")
    .eq("user_id", userId)
    .order("nature", { ascending: true })
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (!options?.includeArchived) {
    query = query.eq("is_archived", false);
  }
  if (options?.nature) {
    query = query.eq("nature", options.nature);
  }

  const { data, error } = await query.returns<FinanceCategoryRow[]>();
  if (error) {
    throw new AppError(error.message, 500, "CATEGORIES_FETCH_FAILED");
  }
  return data ?? [];
}

export async function createCategory(
  supabase: SupabaseClient,
  userId: string,
  input: CreateCategoryInput,
): Promise<FinanceCategoryRow> {
  const { data, error } = await supabase
    .from("finance_categories")
    .insert({
      user_id: userId,
      name: input.name.trim(),
      nature: input.nature,
      icon: input.icon?.trim() || null,
      color: input.color?.trim() || null,
      default_budget_group:
        input.nature === "expense"
          ? input.defaultBudgetGroup?.trim() || null
          : null,
      is_archived: input.isArchived ?? false,
      sort_order: input.sortOrder ?? 0,
    })
    .select("*")
    .single<FinanceCategoryRow>();

  if (error || !data) {
    if (error?.code === "23505") {
      throw new AppError(
        "A category with this name already exists for this nature.",
        409,
        "DUPLICATE_CATEGORY",
      );
    }
    throw new AppError(
      error?.message ?? "Failed to create category.",
      500,
      "CATEGORY_CREATE_FAILED",
    );
  }

  return data;
}

export async function updateCategory(
  supabase: SupabaseClient,
  userId: string,
  categoryId: string,
  input: UpdateCategoryInput,
): Promise<FinanceCategoryRow> {
  const { data: existing, error: fetchError } = await supabase
    .from("finance_categories")
    .select("*")
    .eq("id", categoryId)
    .eq("user_id", userId)
    .single<FinanceCategoryRow>();

  if (fetchError || !existing) {
    throw new AppError("Category not found.", 404, "CATEGORY_NOT_FOUND");
  }

  const updates: Record<string, unknown> = {};
  if (input.name !== undefined) updates.name = input.name.trim();
  if (input.icon !== undefined) updates.icon = input.icon?.trim() || null;
  if (input.color !== undefined) updates.color = input.color?.trim() || null;
  if (input.defaultBudgetGroup !== undefined) {
    updates.default_budget_group =
      existing.nature === "expense"
        ? input.defaultBudgetGroup?.trim() || null
        : null;
  }
  if (input.isArchived !== undefined) updates.is_archived = input.isArchived;
  if (input.sortOrder !== undefined) updates.sort_order = input.sortOrder;

  const { data, error } = await supabase
    .from("finance_categories")
    .update(updates)
    .eq("id", categoryId)
    .eq("user_id", userId)
    .select("*")
    .single<FinanceCategoryRow>();

  if (error || !data) {
    if (error?.code === "23505") {
      throw new AppError(
        "Another category with this name already exists.",
        409,
        "DUPLICATE_CATEGORY",
      );
    }
    throw new AppError(
      error?.message ?? "Failed to update category.",
      500,
      "CATEGORY_UPDATE_FAILED",
    );
  }

  return data;
}

export async function getCategoryUsageCount(
  supabase: SupabaseClient,
  userId: string,
  categoryId: string,
): Promise<number> {
  const [txRes, ruleRes, purRes, instRes, goalRes, linkRes] = await Promise.all([
    supabase
      .from("finance_transactions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("category_id", categoryId),
    supabase
      .from("finance_recurring_rules")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("category_id", categoryId),
    supabase
      .from("finance_card_purchases")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("category_id", categoryId),
    supabase
      .from("finance_installments")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("category_id", categoryId),
    supabase
      .from("finance_goals")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("category_id", categoryId),
    supabase
      .from("finance_budget_category_links")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("category_id", categoryId),
  ]);

  return (
    (txRes.count ?? 0) +
    (ruleRes.count ?? 0) +
    (purRes.count ?? 0) +
    (instRes.count ?? 0) +
    (goalRes.count ?? 0) +
    (linkRes.count ?? 0)
  );
}

export async function deleteCategory(
  supabase: SupabaseClient,
  userId: string,
  categoryId: string,
  reclassifyToId?: string,
): Promise<{ deleted: true; reclassified: boolean }> {
  const { data: source, error: sourceErr } = await supabase
    .from("finance_categories")
    .select("*")
    .eq("id", categoryId)
    .eq("user_id", userId)
    .single<FinanceCategoryRow>();

  if (sourceErr || !source) {
    throw new AppError("Category not found.", 404, "CATEGORY_NOT_FOUND");
  }

  const usageCount = await getCategoryUsageCount(supabase, userId, categoryId);

  if (usageCount > 0 && !reclassifyToId) {
    throw new AppError(
      `This category is used in ${usageCount} record(s). Choose a replacement category to reclassify them or archive this category instead.`,
      409,
      "CATEGORY_IN_USE",
    );
  }

  if (usageCount > 0 && reclassifyToId) {
    if (reclassifyToId === categoryId) {
      throw new AppError(
        "Replacement category must be different from the deleted category.",
        400,
        "INVALID_RECLASSIFICATION",
      );
    }

    const { data: target, error: targetErr } = await supabase
      .from("finance_categories")
      .select("*")
      .eq("id", reclassifyToId)
      .eq("user_id", userId)
      .single<FinanceCategoryRow>();

    if (targetErr || !target) {
      throw new AppError("Target category not found.", 404, "CATEGORY_NOT_FOUND");
    }

    if (target.nature !== source.nature) {
      throw new AppError(
        "Replacement category must have the same nature (income/expense).",
        400,
        "NATURE_MISMATCH",
      );
    }

    // Reclassify references across all tables cleanly
    const [txUpd, ruleUpd, purUpd, instUpd, goalUpd] = await Promise.all([
      supabase
        .from("finance_transactions")
        .update({ category_id: reclassifyToId })
        .eq("user_id", userId)
        .eq("category_id", categoryId),
      supabase
        .from("finance_recurring_rules")
        .update({ category_id: reclassifyToId })
        .eq("user_id", userId)
        .eq("category_id", categoryId),
      supabase
        .from("finance_card_purchases")
        .update({ category_id: reclassifyToId })
        .eq("user_id", userId)
        .eq("category_id", categoryId),
      supabase
        .from("finance_installments")
        .update({ category_id: reclassifyToId })
        .eq("user_id", userId)
        .eq("category_id", categoryId),
      supabase
        .from("finance_goals")
        .update({ category_id: reclassifyToId })
        .eq("user_id", userId)
        .eq("category_id", categoryId),
    ]);

    for (const res of [txUpd, ruleUpd, purUpd, instUpd, goalUpd]) {
      if (res.error) {
        throw new AppError(res.error.message, 500, "RECLASSIFY_FAILED");
      }
    }

    // Handle budget category links safely (budget_id + category_id is unique)
    const { data: oldLinks } = await supabase
      .from("finance_budget_category_links")
      .select("id, budget_id")
      .eq("user_id", userId)
      .eq("category_id", categoryId);

    if (oldLinks && oldLinks.length > 0) {
      const { data: existingTargetLinks } = await supabase
        .from("finance_budget_category_links")
        .select("budget_id")
        .eq("user_id", userId)
        .eq("category_id", reclassifyToId);

      const targetBudgetIds = new Set(
        (existingTargetLinks ?? []).map((l) => l.budget_id as string),
      );

      for (const link of oldLinks) {
        if (targetBudgetIds.has(link.budget_id as string)) {
          await supabase
            .from("finance_budget_category_links")
            .delete()
            .eq("id", link.id as string)
            .eq("user_id", userId);
        } else {
          await supabase
            .from("finance_budget_category_links")
            .update({ category_id: reclassifyToId })
            .eq("id", link.id as string)
            .eq("user_id", userId);
        }
      }
    }
  }

  const { error: delError } = await supabase
    .from("finance_categories")
    .delete()
    .eq("id", categoryId)
    .eq("user_id", userId);

  if (delError) {
    throw new AppError(delError.message, 500, "CATEGORY_DELETE_FAILED");
  }

  return { deleted: true, reclassified: Boolean(reclassifyToId && usageCount > 0) };
}
