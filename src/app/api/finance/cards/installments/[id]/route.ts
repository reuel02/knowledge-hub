import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { installmentUpdateSchema } from "@/features/finance/domain/validation";
import { updateUnpaidInstallment } from "@/features/finance/services/cards.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    z.string().uuid("Invalid installment ID.").parse(id);
    const body: unknown = await request.json();
    const parsed = installmentUpdateSchema.parse(body);
    const installment = await updateUnpaidInstallment(
      supabase,
      user.id,
      id,
      parsed,
    );
    return jsonOk({ installment });
  } catch (error) {
    return jsonError(error);
  }
}
