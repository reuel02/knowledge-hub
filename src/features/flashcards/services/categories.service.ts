import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/supabase/server";
import type { CategoryRow } from "@/types/database";
import type { CategorySummary } from "@/types/domain";

export async function listCategories(
  supabase: SupabaseClient,
  userId: string,
): Promise<CategorySummary[]> {
  const { data: categories, error } = await supabase
    .from("categories")
    .select("*")
    .eq("user_id", userId)
    .order("name", { ascending: true })
    .returns<CategoryRow[]>();

  if (error) {
    throw new AppError(error.message, 500, "CATEGORIES_FETCH_FAILED");
  }

  if (!categories || categories.length === 0) {
    return [];
  }

  const { data: links } = await supabase
    .from("flashcard_categories")
    .select("category_id")
    .eq("user_id", userId)
    .returns<{ category_id: string }[]>();

  const counts = new Map<string, number>();
  for (const link of links ?? []) {
    counts.set(link.category_id, (counts.get(link.category_id) ?? 0) + 1);
  }

  return categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    cardCount: counts.get(cat.id) ?? 0,
    createdAt: cat.created_at,
  }));
}

export async function createCategory(
  supabase: SupabaseClient,
  userId: string,
  name: string,
): Promise<CategoryRow> {
  const { data, error } = await supabase
    .from("categories")
    .insert({ user_id: userId, name: name.trim() })
    .select("*")
    .single<CategoryRow>();

  if (error) {
    if (error.code === "23505") {
      throw new AppError(
        "A category with that name already exists.",
        409,
        "DUPLICATE_CATEGORY",
      );
    }
    throw new AppError(error.message, 500, "CATEGORY_CREATE_FAILED");
  }

  return data;
}

export async function updateCategory(
  supabase: SupabaseClient,
  userId: string,
  categoryId: string,
  name: string,
): Promise<CategoryRow> {
  const { data, error } = await supabase
    .from("categories")
    .update({ name: name.trim() })
    .eq("id", categoryId)
    .eq("user_id", userId)
    .select("*")
    .single<CategoryRow>();

  if (error) {
    if (error.code === "23505") {
      throw new AppError(
        "A category with that name already exists.",
        409,
        "DUPLICATE_CATEGORY",
      );
    }
    if (error.code === "PGRST116") {
      throw new AppError("Category not found.", 404, "CATEGORY_NOT_FOUND");
    }
    throw new AppError(error.message, 500, "CATEGORY_UPDATE_FAILED");
  }

  return data;
}

export async function deleteCategory(
  supabase: SupabaseClient,
  userId: string,
  categoryId: string,
): Promise<void> {
  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", categoryId)
    .eq("user_id", userId);

  if (error) {
    throw new AppError(error.message, 500, "CATEGORY_DELETE_FAILED");
  }
}
