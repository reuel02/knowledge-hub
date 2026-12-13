import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { categoryInputSchema } from "@/features/flashcards/lib/validation";
import {
  deleteCategory,
  updateCategory,
} from "@/features/flashcards/services/categories.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    const body: unknown = await request.json();
    const parsed = categoryInputSchema.parse(body);
    const category = await updateCategory(supabase, user.id, id, parsed.name);
    return jsonOk({ category });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    await deleteCategory(supabase, user.id, id);
    return jsonOk({ deleted: true });
  } catch (error) {
    return jsonError(error);
  }
}
