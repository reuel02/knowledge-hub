import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { categoryUpdateSchema } from "@/features/finance/domain/validation";
import {
  deleteCategory,
  updateCategory,
} from "@/features/finance/services/categories.service";

const uuidSchema = z.string().uuid("Invalid category ID.");

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    uuidSchema.parse(id);
    const body: unknown = await request.json();
    const parsed = categoryUpdateSchema.parse(body);
    const category = await updateCategory(supabase, user.id, id, parsed);
    return jsonOk({ category });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    uuidSchema.parse(id);
    const { searchParams } = new URL(request.url);
    const reclassifyToId = searchParams.get("reclassifyToId") || undefined;
    if (reclassifyToId) {
      uuidSchema.parse(reclassifyToId);
    }

    const result = await deleteCategory(supabase, user.id, id, reclassifyToId);
    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}
