import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { categoryInputSchema } from "@/features/finance/domain/validation";
import {
  createCategory,
  listCategories,
} from "@/features/finance/services/categories.service";

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { searchParams } = new URL(request.url);
    const includeArchived = searchParams.get("includeArchived") === "true";
    const natureParam = searchParams.get("nature");
    const nature =
      natureParam === "income" || natureParam === "expense"
        ? natureParam
        : undefined;

    const categories = await listCategories(supabase, user.id, {
      includeArchived,
      nature,
    });
    return jsonOk({ categories });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = categoryInputSchema.parse(body);
    const category = await createCategory(supabase, user.id, parsed);
    return jsonOk({ category }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
