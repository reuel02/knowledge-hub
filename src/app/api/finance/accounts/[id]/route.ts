import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { accountInputSchema } from "@/features/finance/domain/validation";
import {
  deleteAccount,
  updateAccount,
} from "@/features/finance/services/accounts.service";

const uuidSchema = z.string().uuid("Invalid account ID.");

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    uuidSchema.parse(id);
    const body: unknown = await request.json();
    const parsed = accountInputSchema.parse(body);
    const account = await updateAccount(supabase, user.id, id, parsed);
    return jsonOk({ account });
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
    uuidSchema.parse(id);
    await deleteAccount(supabase, user.id, id);
    return jsonOk({ deleted: true });
  } catch (error) {
    return jsonError(error);
  }
}
