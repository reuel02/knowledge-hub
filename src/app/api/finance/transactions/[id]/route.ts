import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { transactionUpdateSchema } from "@/features/finance/domain/validation";
import { updateTransaction } from "@/features/finance/services/transactions.service";

const uuidSchema = z.string().uuid("Invalid transaction ID.");

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    uuidSchema.parse(id);
    const body: unknown = await request.json();
    const parsed = transactionUpdateSchema.parse(body);
    const transaction = await updateTransaction(supabase, user.id, id, parsed);
    return jsonOk({ transaction });
  } catch (error) {
    return jsonError(error);
  }
}
