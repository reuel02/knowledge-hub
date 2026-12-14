import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { settleTransactionSchema } from "@/features/finance/domain/validation";
import { settleTransaction } from "@/features/finance/services/transactions.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    z.string().uuid("Invalid transaction ID.").parse(id);
    const body: unknown = await request.json();
    const parsed = settleTransactionSchema.parse(body);
    const transaction = await settleTransaction(supabase, user.id, id, parsed);
    return jsonOk({ transaction });
  } catch (error) {
    return jsonError(error);
  }
}
