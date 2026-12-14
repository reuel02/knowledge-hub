import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { cancelCardPurchase } from "@/features/finance/services/cards.service";

const cancelSchema = z.object({
  reason: z.string().trim().max(500).nullable().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase } = await requireApiAuth();
    const { id } = await context.params;
    z.string().uuid("Invalid purchase ID.").parse(id);
    const body: unknown = await request.json().catch(() => ({}));
    const { reason } = cancelSchema.parse(body);
    const result = await cancelCardPurchase(supabase, id, reason);
    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}
