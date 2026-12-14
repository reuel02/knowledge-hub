import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { getCurrentFinanceMonthKey } from "@/features/finance/domain/dates";
import { monthKeySchema } from "@/features/finance/domain/validation";
import { getFinanceOverviewData } from "@/features/finance/services/overview.service";

export async function GET(request: Request) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const { searchParams } = new URL(request.url);
    const rawMonth = searchParams.get("month");
    const monthKey = rawMonth
      ? monthKeySchema.parse(rawMonth)
      : getCurrentFinanceMonthKey(timezone);

    const data = await getFinanceOverviewData(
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
