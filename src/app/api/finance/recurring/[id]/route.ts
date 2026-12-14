import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { recurringRuleUpdateSchema } from "@/features/finance/domain/validation";
import {
  deleteRecurringRule,
  updateRecurringRule,
} from "@/features/finance/services/recurring.service";

const uuidSchema = z.string().uuid("Invalid recurring rule ID.");

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const { id } = await context.params;
    uuidSchema.parse(id);
    const body: unknown = await request.json();
    const parsed = recurringRuleUpdateSchema.parse(body);
    const rule = await updateRecurringRule(
      supabase,
      user.id,
      id,
      parsed,
      timezone,
    );
    return jsonOk({ rule });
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
    await deleteRecurringRule(supabase, user.id, id);
    return jsonOk({ deleted: true });
  } catch (error) {
    return jsonError(error);
  }
}
