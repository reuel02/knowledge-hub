import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { deckInputSchema } from "@/features/flashcards/lib/validation";
import { deleteDeck, updateDeck } from "@/features/flashcards/services/decks.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    const body: unknown = await request.json();
    const parsed = deckInputSchema.parse(body);
    const deck = await updateDeck(supabase, user.id, id, parsed);
    return jsonOk({ deck });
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
    await deleteDeck(supabase, user.id, id);
    return jsonOk({ deleted: true });
  } catch (error) {
    return jsonError(error);
  }
}
