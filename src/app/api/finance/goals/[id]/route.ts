import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { financeGoalUpdateSchema } from "@/features/finance/domain/validation";
import {
  deleteFinanceGoal,
  updateFinanceGoal,
} from "@/features/finance/services/budget.service";

const uuidSchema = z.string().uuid("Invalid goal ID.");

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    uuidSchema.parse(id);
    const body: unknown = await request.json();
    const parsed = financeGoalUpdateSchema.parse(body);
    const goal = await updateFinanceGoal(supabase, user.id, id, parsed);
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
    uuidSchema.parse(id);
    await deleteFinanceGoal(supabase, user.id, id);
    return jsonOk({ deleted: true });
  } catch (error) {
    return jsonError(error);
  }
}
