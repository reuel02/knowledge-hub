import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { cancelTransactionSchema } from "@/features/finance/domain/validation";
import { cancelTransaction } from "@/features/finance/services/transactions.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const { id } = await context.params;
    z.string().uuid("Invalid transaction ID.").parse(id);
    const body: unknown = await request.json().catch(() => ({}));
    const parsed = cancelTransactionSchema.parse(body);
    const result = await cancelTransaction(
      supabase,
      user.id,
      id,
      parsed,
      timezone,
    );
    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}
