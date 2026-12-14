import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { getCurrentFinanceMonthKey } from "@/features/finance/domain/dates";
import {
  monthKeySchema,
  recurringRuleInputSchema,
} from "@/features/finance/domain/validation";
import {
  createRecurringRule,
  listRecurringWorkspaceData,
} from "@/features/finance/services/recurring.service";

export async function GET(request: Request) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const { searchParams } = new URL(request.url);
    const rawMonth = searchParams.get("month");
    const monthKey = rawMonth
      ? monthKeySchema.parse(rawMonth)
      : getCurrentFinanceMonthKey(timezone);

    const data = await listRecurringWorkspaceData(
      supabase,
      user.id,
      monthKey,
      timezone,
    );
    return jsonOk(data);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = recurringRuleInputSchema.parse(body);
    const rule = await createRecurringRule(supabase, user.id, parsed);
    return jsonOk({ rule }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
