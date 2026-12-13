import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { getDashboardData } from "@/features/dashboard/services/dashboard.service";

export async function GET() {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const data = await getDashboardData(supabase, user.id, timezone);
    return jsonOk(data);
  } catch (error) {
    return jsonError(error);
  }
}
