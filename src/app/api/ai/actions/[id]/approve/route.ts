import { NextRequest } from "next/server";
import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { approveAndExecuteProposal } from "@/services/ai/ai-proposals.service";

const approveSchema = z.object({
  editedPayload: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const { id } = await context.params;
    const body: unknown = await req.json().catch(() => ({}));
    const parsed = approveSchema.parse(body);

    const proposal = await approveAndExecuteProposal(
      supabase,
      user.id,
      timezone,
      id,
      parsed.editedPayload,
    );

    return jsonOk({ proposal });
  } catch (err) {
    return jsonError(err);
  }
}
