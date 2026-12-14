import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { reverseInvoicePayment } from "@/features/finance/services/cards.service";

const reverseSchema = z.object({
  reason: z.string().trim().max(500).nullable().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase } = await requireApiAuth();
    const { id } = await context.params;
    z.string().uuid("Invalid payment ID.").parse(id);
    const body: unknown = await request.json().catch(() => ({}));
    const { reason } = reverseSchema.parse(body);
    await reverseInvoicePayment(supabase, id, reason);
    return jsonOk({ reversed: true });
  } catch (error) {
    return jsonError(error);
  }
}
