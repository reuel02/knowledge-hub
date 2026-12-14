import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { getCurrentFinanceMonthKey } from "@/features/finance/domain/dates";
import {
  creditCardInputSchema,
  monthKeySchema,
} from "@/features/finance/domain/validation";
import {
  createCreditCard,
  listCardsWorkspaceData,
} from "@/features/finance/services/cards.service";

export async function GET(request: Request) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const { searchParams } = new URL(request.url);
    const rawMonth = searchParams.get("month");
    const monthKey = rawMonth
      ? monthKeySchema.parse(rawMonth)
      : getCurrentFinanceMonthKey(timezone);

    const data = await listCardsWorkspaceData(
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
    const parsed = creditCardInputSchema.parse(body);
    const card = await createCreditCard(supabase, user.id, parsed);
    return jsonOk({ card }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
