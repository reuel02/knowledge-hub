import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { AppError, requireApiAuth } from "@/lib/supabase/server";
import { flashcardInputSchema } from "@/features/flashcards/lib/validation";
import {
  deleteFlashcard,
  getFlashcardById,
  updateFlashcard,
} from "@/features/flashcards/services/flashcards.service";

const moveDeckOnlySchema = z.object({
  deckId: z.string().uuid("Please choose a valid destination deck."),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    const card = await getFlashcardById(supabase, user.id, id);
    return jsonOk({ card });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    const body: unknown = await request.json();

    // Allow lightweight deck-move payload { deckId } in addition to full edits
    if (
      body &&
      typeof body === "object" &&
      "deckId" in body &&
      !("frontContent" in body)
    ) {
      const { deckId } = moveDeckOnlySchema.parse(body);
      const { error } = await supabase
        .from("flashcards")
        .update({ deck_id: deckId })
        .eq("id", id)
        .eq("user_id", user.id);

      if (error) {
        throw new AppError(error.message, 500, "FLASHCARD_MOVE_FAILED");
      }

      const card = await getFlashcardById(supabase, user.id, id);
      return jsonOk({ card });
    }

    const parsed = flashcardInputSchema.parse(body);
    const card = await updateFlashcard(supabase, user.id, id, parsed);
    return jsonOk({ card });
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
    await deleteFlashcard(supabase, user.id, id);
    return jsonOk({ deleted: true });
  } catch (error) {
    return jsonError(error);
  }
}
