import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { cancelContribution } from "@/features/finance/services/budget.service";

const cancelContribSchema = z.object({
  status: z.literal("cancelled"),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    z.string().uuid("Invalid contribution ID.").parse(id);
    const body: unknown = await request.json();
    cancelContribSchema.parse(body);
    const contribution = await cancelContribution(supabase, user.id, id);
    return jsonOk({ contribution });
  } catch (error) {
    return jsonError(error);
  }
}
