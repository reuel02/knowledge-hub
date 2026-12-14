import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { bootstrapFinanceDefaults } from "@/features/finance/services/accounts.service";

export async function POST() {
  try {
    const { supabase, user } = await requireApiAuth();
    const result = await bootstrapFinanceDefaults(supabase, user.id);
    return jsonOk(result, 201);
  } catch (error) {
    return jsonError(error);
  }
}
