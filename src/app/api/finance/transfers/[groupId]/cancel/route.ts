import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { cancelTransfer } from "@/features/finance/services/accounts.service";

const cancelSchema = z.object({
  reason: z.string().trim().max(500).nullable().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { groupId } = await context.params;
    z.string().uuid("Invalid transfer group ID.").parse(groupId);
    const body: unknown = await request.json().catch(() => ({}));
    const { reason } = cancelSchema.parse(body);
    await cancelTransfer(supabase, user.id, groupId, reason);
    return jsonOk({ cancelled: true });
  } catch (error) {
    return jsonError(error);
  }
}
