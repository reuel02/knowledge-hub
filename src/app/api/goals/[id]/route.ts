import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { monthlyGoalPatchSchema } from "@/features/goals/lib/validation";
import {
  deleteMonthlyGoal,
  updateMonthlyGoalById,
} from "@/features/goals/services/goals.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    const body: unknown = await request.json();
    const { targetDays } = monthlyGoalPatchSchema.parse(body);
    const goal = await updateMonthlyGoalById(supabase, user.id, id, targetDays);
    return jsonOk({ goal });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    await deleteMonthlyGoal(supabase, user.id, id);
    return jsonOk({ deleted: true });
  } catch (error) {
    return jsonError(error);
  }
}
