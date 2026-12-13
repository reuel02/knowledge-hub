import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/supabase/server";
import type { DeckRow, FlashcardSchedulingRow } from "@/types/database";
import type { DeckSummary } from "@/types/domain";
import { getEndOfLocalDayISO, getLocalToday } from "@/utils/dates";

export function buildDeckSummaries(
  decks: DeckRow[],
  cards: ReadonlyArray<{ id: string; deck_id: string }>,
  schedulingRows: ReadonlyArray<
    Pick<FlashcardSchedulingRow, "flashcard_id" | "state" | "due">
  >,
  timeZone: string,
): DeckSummary[] {
  if (decks.length === 0) {
    return [];
  }

  const todayISO = getLocalToday(timeZone);
  const endOfTodayMs = new Date(getEndOfLocalDayISO(todayISO, timeZone)).getTime();

  const schedByCard = new Map<
    string,
    Pick<FlashcardSchedulingRow, "flashcard_id" | "state" | "due">
  >();
  for (const s of schedulingRows) {
    schedByCard.set(s.flashcard_id, s);
  }

  const statsByDeck = new Map<
    string,
    { total: number; newCount: number; learningCount: number; dueCount: number }
  >();

  for (const card of cards) {
    const stat = statsByDeck.get(card.deck_id) ?? {
      total: 0,
      newCount: 0,
      learningCount: 0,
      dueCount: 0,
    };
    stat.total += 1;

    const sched = schedByCard.get(card.id);
    if (!sched || sched.state === "new") {
      stat.newCount += 1;
      stat.dueCount += 1;
    } else {
      if (sched.state === "learning" || sched.state === "relearning") {
        stat.learningCount += 1;
      }
      if (new Date(sched.due).getTime() <= endOfTodayMs) {
        stat.dueCount += 1;
      }
    }

    statsByDeck.set(card.deck_id, stat);
  }

  return decks.map((deck) => {
    const stat = statsByDeck.get(deck.id) ?? {
      total: 0,
      newCount: 0,
      learningCount: 0,
      dueCount: 0,
    };
    return {
      id: deck.id,
      name: deck.name,
      description: deck.description,
      totalCards: stat.total,
      newCards: stat.newCount,
      learningCards: stat.learningCount,
      dueCards: stat.dueCount,
      createdAt: deck.created_at,
      updatedAt: deck.updated_at,
    };
  });
}

export async function listDecks(
  supabase: SupabaseClient,
  userId: string,
  timeZone: string,
): Promise<DeckSummary[]> {
  const [decksRes, cardsRes, schedRes] = await Promise.all([
    supabase
      .from("decks")
      .select("*")
      .eq("user_id", userId)
      .order("name", { ascending: true })
      .returns<DeckRow[]>(),
    supabase
      .from("flashcards")
      .select("id, deck_id")
      .eq("user_id", userId)
      .returns<{ id: string; deck_id: string }[]>(),
    supabase
      .from("flashcard_scheduling")
      .select("flashcard_id, state, due")
      .eq("user_id", userId)
      .returns<Pick<FlashcardSchedulingRow, "flashcard_id" | "state" | "due">[]>(),
  ]);

  if (decksRes.error) {
    throw new AppError(decksRes.error.message, 500, "DECKS_FETCH_FAILED");
  }
  if (cardsRes.error) {
    throw new AppError(cardsRes.error.message, 500, "DECK_CARDS_FETCH_FAILED");
  }
  if (schedRes.error) {
    throw new AppError(
      schedRes.error.message,
      500,
      "DECK_SCHEDULING_FETCH_FAILED",
    );
  }

  return buildDeckSummaries(
    decksRes.data ?? [],
    cardsRes.data ?? [],
    schedRes.data ?? [],
    timeZone,
  );
}

export async function createDeck(
  supabase: SupabaseClient,
  userId: string,
  input: { name: string; description?: string | null },
): Promise<DeckRow> {
  const { data, error } = await supabase
    .from("decks")
    .insert({
      user_id: userId,
      name: input.name.trim(),
      description: input.description?.trim() || null,
    })
    .select("*")
    .single<DeckRow>();

  if (error) {
    if (error.code === "23505") {
      throw new AppError("A deck with that name already exists.", 409, "DUPLICATE_DECK");
    }
    throw new AppError(error.message, 500, "DECK_CREATE_FAILED");
  }

  return data;
}

export async function updateDeck(
  supabase: SupabaseClient,
  userId: string,
  deckId: string,
  input: { name: string; description?: string | null },
): Promise<DeckRow> {
  const { data, error } = await supabase
    .from("decks")
    .update({
      name: input.name.trim(),
      description: input.description?.trim() || null,
    })
    .eq("id", deckId)
    .eq("user_id", userId)
    .select("*")
    .single<DeckRow>();

  if (error) {
    if (error.code === "23505") {
      throw new AppError("A deck with that name already exists.", 409, "DUPLICATE_DECK");
    }
    if (error.code === "PGRST116") {
      throw new AppError("Deck not found.", 404, "DECK_NOT_FOUND");
    }
    throw new AppError(error.message, 500, "DECK_UPDATE_FAILED");
  }

  return data;
}

export async function deleteDeck(
  supabase: SupabaseClient,
  userId: string,
  deckId: string,
): Promise<void> {
  const { data: audioPaths } = await supabase
    .from("flashcards")
    .select("audio_storage_path")
    .eq("user_id", userId)
    .eq("deck_id", deckId)
    .not("audio_storage_path", "is", null)
    .returns<{ audio_storage_path: string }[]>();

  if (audioPaths && audioPaths.length > 0) {
    const paths = audioPaths.map((p) => p.audio_storage_path);
    await supabase.storage.from("flashcard-audio").remove(paths);
  }

  const { error } = await supabase
    .from("decks")
    .delete()
    .eq("id", deckId)
    .eq("user_id", userId);

  if (error) {
    throw new AppError(error.message, 500, "DECK_DELETE_FAILED");
  }
}
