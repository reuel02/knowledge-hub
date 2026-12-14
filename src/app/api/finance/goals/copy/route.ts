import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { monthKeySchema } from "@/features/finance/domain/validation";
import { copyFinanceGoalsToNextMonth } from "@/features/finance/services/budget.service";

const copyGoalsSchema = z.object({
  sourceMonthKey: monthKeySchema,
});

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const { sourceMonthKey } = copyGoalsSchema.parse(body);
    const result = await copyFinanceGoalsToNextMonth(
      supabase,
      user.id,
      sourceMonthKey,
    );
    return jsonOk(result, 201);
  } catch (error) {
    return jsonError(error);
  }
}
