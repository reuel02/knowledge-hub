import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { creditCardInputSchema } from "@/features/finance/domain/validation";
import {
  deleteCreditCard,
  updateCreditCard,
} from "@/features/finance/services/cards.service";

const uuidSchema = z.string().uuid("Invalid card ID.");

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    uuidSchema.parse(id);
    const body: unknown = await request.json();
    const parsed = creditCardInputSchema.partial().parse(body);
    const card = await updateCreditCard(supabase, user.id, id, parsed);
    return jsonOk({ card });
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
    await deleteCreditCard(supabase, user.id, id);
    return jsonOk({ deleted: true });
  } catch (error) {
    return jsonError(error);
  }
}
