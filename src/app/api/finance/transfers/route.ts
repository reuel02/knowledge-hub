import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { transferInputSchema } from "@/features/finance/domain/validation";
import {
  createTransfer,
  listTransfers,
} from "@/features/finance/services/accounts.service";

export async function GET() {
  try {
    const { supabase, user } = await requireApiAuth();
    const transfers = await listTransfers(supabase, user.id);
    return jsonOk({ transfers });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = transferInputSchema.parse(body);
    const transferGroupId = await createTransfer(supabase, parsed);
    return jsonOk({ transferGroupId }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
