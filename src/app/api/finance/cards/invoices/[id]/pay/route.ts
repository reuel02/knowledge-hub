import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { invoicePaymentSchema } from "@/features/finance/domain/validation";
import { payInvoice } from "@/features/finance/services/cards.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase } = await requireApiAuth();
    const { id } = await context.params;
    z.string().uuid("Invalid invoice ID.").parse(id);
    const body: unknown = await request.json();
    const parsed = invoicePaymentSchema.parse(body);
    const paymentId = await payInvoice(supabase, id, parsed);
    return jsonOk({ paymentId }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
