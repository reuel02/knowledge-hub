import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { accountInputSchema } from "@/features/finance/domain/validation";
import {
  createAccount,
  listAccountsWithBalances,
} from "@/features/finance/services/accounts.service";

export async function GET() {
  try {
    const { supabase, user } = await requireApiAuth();
    const balances = await listAccountsWithBalances(supabase, user.id);
    return jsonOk(balances);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = accountInputSchema.parse(body);
    const account = await createAccount(supabase, user.id, parsed);
    return jsonOk({ account }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
