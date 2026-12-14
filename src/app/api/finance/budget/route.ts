import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { getCurrentFinanceMonthKey } from "@/features/finance/domain/dates";
import {
  monthKeySchema,
  saveBudgetSchema,
} from "@/features/finance/domain/validation";
import {
  copyPreviousMonthBudget,
  getBudgetWorkspaceData,
  saveMonthlyBudget,
  toggleBudgetClosedSnapshot,
} from "@/features/finance/services/budget.service";

const budgetPostActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("copy_previous"),
    targetMonthKey: monthKeySchema,
  }),
  z.object({
    action: z.literal("toggle_snapshot"),
    monthKey: monthKeySchema,
    close: z.boolean(),
    snapshotBaseCents: z.number().int().min(0),
  }),
]);

export async function GET(request: Request) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const { searchParams } = new URL(request.url);
    const rawMonth = searchParams.get("month");
    const monthKey = rawMonth
      ? monthKeySchema.parse(rawMonth)
      : getCurrentFinanceMonthKey(timezone);

    const data = await getBudgetWorkspaceData(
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

export async function PUT(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = saveBudgetSchema.parse(body);
    const budget = await saveMonthlyBudget(supabase, user.id, parsed);
    return jsonOk({ budget });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = budgetPostActionSchema.parse(body);

    if (parsed.action === "copy_previous") {
      const budget = await copyPreviousMonthBudget(
        supabase,
        user.id,
        parsed.targetMonthKey,
      );
      return jsonOk({ budget }, 201);
    }

    const budget = await toggleBudgetClosedSnapshot(
      supabase,
      user.id,
      parsed.monthKey,
      parsed.close,
      parsed.snapshotBaseCents,
    );
    return jsonOk({ budget });
  } catch (error) {
    return jsonError(error);
  }
}
