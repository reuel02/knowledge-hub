import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { deckInputSchema } from "@/features/flashcards/lib/validation";
import { createDeck, listDecks } from "@/features/flashcards/services/decks.service";

export async function GET() {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const decks = await listDecks(supabase, user.id, timezone);
    return jsonOk({ decks });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = deckInputSchema.parse(body);
    const deck = await createDeck(supabase, user.id, parsed);
    return jsonOk({ deck }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
