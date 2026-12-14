import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { cardPurchaseInputSchema } from "@/features/finance/domain/validation";
import { createCardPurchase } from "@/features/finance/services/cards.service";

export async function POST(request: Request) {
  try {
    const { supabase } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = cardPurchaseInputSchema.parse(body);
    const purchaseId = await createCardPurchase(supabase, parsed);
    return jsonOk({ purchaseId }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
