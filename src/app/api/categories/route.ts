import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { categoryInputSchema } from "@/features/flashcards/lib/validation";
import {
  createCategory,
  listCategories,
} from "@/features/flashcards/services/categories.service";

export async function GET() {
  try {
    const { supabase, user } = await requireApiAuth();
    const categories = await listCategories(supabase, user.id);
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
    const category = await createCategory(supabase, user.id, parsed.name);
    return jsonOk({ category }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
