import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import type { CardSchedulingState, CardType } from "@/types/database";
import { flashcardInputSchema } from "@/features/flashcards/lib/validation";
import {
  createFlashcard,
  listDueFlashcardsForReview,
  listFlashcards,
} from "@/features/flashcards/services/flashcards.service";

export async function GET(request: Request) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const url = new URL(request.url);
    const dueOnly = url.searchParams.get("dueOnly") === "true";
    const deckId = url.searchParams.get("deckId") ?? undefined;

    if (dueOnly) {
      const queue = await listDueFlashcardsForReview(
        supabase,
        user.id,
        timezone,
        deckId,
      );
      return jsonOk({ cards: queue });
    }

    const search = url.searchParams.get("search") ?? undefined;
    const categoryId = url.searchParams.get("categoryId") ?? undefined;
    const cardTypeParam = url.searchParams.get("cardType");
    const stateParam = url.searchParams.get("state");

    const cardType =
      cardTypeParam === "basic" ||
      cardTypeParam === "qa" ||
      cardTypeParam === "fill_in_blank"
        ? (cardTypeParam as CardType)
        : "all";

    const state =
      stateParam === "new" ||
      stateParam === "learning" ||
      stateParam === "review" ||
      stateParam === "relearning"
        ? (stateParam as CardSchedulingState)
        : "all";

    const cards = await listFlashcards(supabase, user.id, {
      search,
      deckId,
      categoryId,
      cardType,
      state,
    });
    return jsonOk({ cards });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = flashcardInputSchema.parse(body);
    const card = await createFlashcard(supabase, user.id, parsed);
    return jsonOk({ card }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
