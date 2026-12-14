import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { getCurrentFinanceMonthKey } from "@/features/finance/domain/dates";
import {
  financeGoalInputSchema,
  monthKeySchema,
} from "@/features/finance/domain/validation";
import {
  createFinanceGoal,
  getBudgetWorkspaceData,
} from "@/features/finance/services/budget.service";

export async function GET(request: Request) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const { searchParams } = new URL(request.url);
    const rawMonth = searchParams.get("month");
    const monthKey = rawMonth
      ? monthKeySchema.parse(rawMonth)
      : getCurrentFinanceMonthKey(timezone);

    const workspace = await getBudgetWorkspaceData(
      supabase,
      user.id,
      monthKey,
      timezone,
    );
    return jsonOk({ goals: workspace.goals, monthKey });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = financeGoalInputSchema.parse(body);
    const goal = await createFinanceGoal(supabase, user.id, parsed);
    return jsonOk({ goal }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
