import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { undoTransactionSettlement } from "@/features/finance/services/transactions.service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    z.string().uuid("Invalid transaction ID.").parse(id);
    const transaction = await undoTransactionSettlement(supabase, user.id, id);
    return jsonOk({ transaction });
  } catch (error) {
    return jsonError(error);
  }
}
