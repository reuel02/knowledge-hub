import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { AppError } from "@/lib/supabase/server";
import { getCurrentFinanceMonthKey } from "@/features/finance/domain/dates";
import type { FinanceContributionRow } from "@/features/finance/domain/types";
import {
  contributionInputSchema,
  monthKeySchema,
} from "@/features/finance/domain/validation";
import { createContribution } from "@/features/finance/services/budget.service";

export async function GET(request: Request) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const { searchParams } = new URL(request.url);
    const rawMonth = searchParams.get("month");
    const monthKey = rawMonth
      ? monthKeySchema.parse(rawMonth)
      : getCurrentFinanceMonthKey(timezone);

    const { data, error } = await supabase
      .from("finance_contributions")
      .select("*")
      .eq("user_id", user.id)
      .eq("competence_month", monthKey)
      .order("contribution_date", { ascending: false })
      .order("created_at", { ascending: false })
      .returns<FinanceContributionRow[]>();

    if (error) {
      throw new AppError(error.message, 500, "CONTRIBUTIONS_FETCH_FAILED");
    }

    return jsonOk({ contributions: data ?? [] });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = contributionInputSchema.parse(body);
    const contribution = await createContribution(supabase, user.id, parsed);
    return jsonOk({ contribution }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
