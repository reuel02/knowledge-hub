import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { getAIUsageDashboard } from "@/services/ai/ai-budget.service";

export async function GET() {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const dashboard = await getAIUsageDashboard(supabase, user.id, timezone);
    return jsonOk(dashboard);
  } catch (err) {
    return jsonError(err);
  }
}
