import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { monthlyGoalInputSchema } from "@/features/goals/lib/validation";
import {
  getGoalsOverview,
  upsertMonthlyGoal,
} from "@/features/goals/services/goals.service";

export async function GET() {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const overview = await getGoalsOverview(supabase, user.id, timezone);
    return jsonOk(overview);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = monthlyGoalInputSchema.parse(body);
    const goal = await upsertMonthlyGoal(supabase, user.id, parsed);
    return jsonOk({ goal }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
