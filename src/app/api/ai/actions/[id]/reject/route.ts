import { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { rejectProposal } from "@/services/ai/ai-proposals.service";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    const proposal = await rejectProposal(supabase, user.id, id);
    return jsonOk({ proposal });
  } catch (err) {
    return jsonError(err);
  }
}
