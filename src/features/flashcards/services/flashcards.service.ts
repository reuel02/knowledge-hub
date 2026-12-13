import type { SupabaseClient } from "@supabase/supabase-js";
import {
  deleteFlashcardAudioFile,
  syncFlashcardAudio,
} from "@/lib/audio/service";
import {
  previewReviewIntervals,
  scheduleCardReview,
} from "@/lib/scheduler/fsrs";
import { AppError } from "@/lib/supabase/server";
import type {
  CardSchedulingState,
  CardType,
  CategoryRow,
  DeckRow,
  FlashcardRow,
  FlashcardSchedulingRow,
  FlashcardTypeData,
  ReviewRating,
  RichTextSegment,
} from "@/types/database";
import type {
  CategorySummary,
  DeckSummary,
  FlashcardItem,
  ReviewCardItem,
} from "@/types/domain";
import { getEndOfLocalDayISO, getLocalToday } from "@/utils/dates";
import {
  extractPlainText,
  sanitizeRichTextSegments,
} from "../lib/rich-text";
import { buildDeckSummaries } from "./decks.service";

export interface FlashcardListFilters {
  search?: string;
  deckId?: string;
  categoryId?: string;
  cardType?: CardType | "all";
  state?: CardSchedulingState | "all";
}

export interface UpsertFlashcardInput {
  deckId: string;
  cardType: CardType;
  frontContent: RichTextSegment[];
  backContent: RichTextSegment[];
  categoryIds: string[];
  typeData?: FlashcardTypeData;
}

function assembleFlashcards(params: {
  userId: string;
  rows: FlashcardRow[];
  decks: ReadonlyArray<Pick<DeckRow, "id" | "name">>;
  schedulingRows: ReadonlyArray<FlashcardSchedulingRow>;
  categoryLinks: ReadonlyArray<{ flashcard_id: string; category_id: string }>;
  categories: ReadonlyArray<Pick<CategoryRow, "id" | "name" | "created_at">>;
}): FlashcardItem[] {
  if (params.rows.length === 0) return [];

  const deckNameMap = new Map<string, string>();
  for (const d of params.decks) {
    deckNameMap.set(d.id, d.name);
  }

  const schedMap = new Map<string, FlashcardSchedulingRow>();
  for (const s of params.schedulingRows) {
    schedMap.set(s.flashcard_id, s);
  }

  const catMap = new Map<string, CategorySummary>();
  for (const c of params.categories) {
    catMap.set(c.id, {
      id: c.id,
      name: c.name,
      createdAt: c.created_at,
    });
  }

  const catsByCard = new Map<string, CategorySummary[]>();
  for (const link of params.categoryLinks) {
    const cat = catMap.get(link.category_id);
    if (!cat) continue;
    const list = catsByCard.get(link.flashcard_id) ?? [];
    list.push(cat);
    catsByCard.set(link.flashcard_id, list);
  }

  const nowIso = new Date().toISOString();

  return params.rows.map((row) => {
    const fallbackSched: FlashcardSchedulingRow = {
      flashcard_id: row.id,
      user_id: params.userId,
      state: "new",
      due: row.created_at || nowIso,
      stability: 0,
      difficulty: 0,
      elapsed_days: 0,
      scheduled_days: 0,
      learning_steps: 0,
      reps: 0,
      lapses: 0,
      last_review: null,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };

    return {
      id: row.id,
      deckId: row.deck_id,
      deckName: deckNameMap.get(row.deck_id) ?? "Deck",
      cardType: row.card_type,
      frontContent: sanitizeRichTextSegments(row.front_content, row.front_plain),
      frontPlain: row.front_plain,
      backContent: sanitizeRichTextSegments(row.back_content, row.back_plain),
      backPlain: row.back_plain,
      typeData: row.type_data ?? {},
      audioStoragePath: row.audio_storage_path,
      audioTextHash: row.audio_text_hash,
      audioStatus: row.audio_status,
      audioError: row.audio_error,
      audioProvider: row.audio_provider,
      audioGeneratedAt: row.audio_generated_at,
      categories: catsByCard.get(row.id) ?? [],
      scheduling: schedMap.get(row.id) ?? fallbackSched,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });
}

async function hydrateFlashcards(
  supabase: SupabaseClient,
  userId: string,
  rows: FlashcardRow[],
): Promise<FlashcardItem[]> {
  if (rows.length === 0) return [];

  const cardIds = rows.map((r) => r.id);
  const deckIds = Array.from(new Set(rows.map((r) => r.deck_id)));

  const [decksRes, schedRes, catLinksRes, catsRes] = await Promise.all([
    supabase
      .from("decks")
      .select("id, name")
      .eq("user_id", userId)
      .in("id", deckIds)
      .returns<Pick<DeckRow, "id" | "name">[]>(),
    supabase
      .from("flashcard_scheduling")
      .select("*")
      .eq("user_id", userId)
      .in("flashcard_id", cardIds)
      .returns<FlashcardSchedulingRow[]>(),
    supabase
      .from("flashcard_categories")
      .select("flashcard_id, category_id")
      .eq("user_id", userId)
      .in("flashcard_id", cardIds)
      .returns<{ flashcard_id: string; category_id: string }[]>(),
    supabase
      .from("categories")
      .select("id, name, created_at")
      .eq("user_id", userId)
      .returns<Pick<CategoryRow, "id" | "name" | "created_at">[]>(),
  ]);

  return assembleFlashcards({
    userId,
    rows,
    decks: decksRes.data ?? [],
    schedulingRows: schedRes.data ?? [],
    categoryLinks: catLinksRes.data ?? [],
    categories: catsRes.data ?? [],
  });
}

export interface FlashcardsWorkspaceData {
  decks: DeckSummary[];
  categories: CategorySummary[];
  cards: FlashcardItem[];
}

export async function getFlashcardsWorkspaceData(
  supabase: SupabaseClient,
  userId: string,
  timeZone: string,
): Promise<FlashcardsWorkspaceData> {
  const [decksRes, categoriesRes, cardsRes, schedRes, catLinksRes] =
    await Promise.all([
      supabase
        .from("decks")
        .select("*")
        .eq("user_id", userId)
        .order("name", { ascending: true })
        .returns<DeckRow[]>(),
      supabase
        .from("categories")
        .select("*")
        .eq("user_id", userId)
        .order("name", { ascending: true })
        .returns<CategoryRow[]>(),
      supabase
        .from("flashcards")
        .select("*")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false })
        .returns<FlashcardRow[]>(),
      supabase
        .from("flashcard_scheduling")
        .select("*")
        .eq("user_id", userId)
        .returns<FlashcardSchedulingRow[]>(),
      supabase
        .from("flashcard_categories")
        .select("flashcard_id, category_id")
        .eq("user_id", userId)
        .returns<{ flashcard_id: string; category_id: string }[]>(),
    ]);

  if (decksRes.error) {
    throw new AppError(decksRes.error.message, 500, "DECKS_FETCH_FAILED");
  }
  if (categoriesRes.error) {
    throw new AppError(
      categoriesRes.error.message,
      500,
      "CATEGORIES_FETCH_FAILED",
    );
  }
  if (cardsRes.error) {
    throw new AppError(cardsRes.error.message, 500, "FLASHCARDS_FETCH_FAILED");
  }
  if (schedRes.error) {
    throw new AppError(
      schedRes.error.message,
      500,
      "DECK_SCHEDULING_FETCH_FAILED",
    );
  }
  if (catLinksRes.error) {
    throw new AppError(
      catLinksRes.error.message,
      500,
      "CATEGORIES_FETCH_FAILED",
    );
  }

  const deckRows = decksRes.data ?? [];
  const categoryRows = categoriesRes.data ?? [];
  const cardRows = cardsRes.data ?? [];
  const schedRows = schedRes.data ?? [];
  const categoryLinks = catLinksRes.data ?? [];

  const decks = buildDeckSummaries(deckRows, cardRows, schedRows, timeZone);

  const categoryCounts = new Map<string, number>();
  for (const link of categoryLinks) {
    categoryCounts.set(
      link.category_id,
      (categoryCounts.get(link.category_id) ?? 0) + 1,
    );
  }

  const categories: CategorySummary[] = categoryRows.map((cat) => ({
    id: cat.id,
    name: cat.name,
    cardCount: categoryCounts.get(cat.id) ?? 0,
    createdAt: cat.created_at,
  }));

  const cards = assembleFlashcards({
    userId,
    rows: cardRows,
    decks: deckRows,
    schedulingRows: schedRows,
    categoryLinks,
    categories: categoryRows,
  });

  return { decks, categories, cards };
}

export async function listFlashcards(
  supabase: SupabaseClient,
  userId: string,
  filters: FlashcardListFilters = {},
): Promise<FlashcardItem[]> {
  let query = supabase
    .from("flashcards")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });

  if (filters.deckId && filters.deckId !== "all") {
    query = query.eq("deck_id", filters.deckId);
  }

  if (filters.cardType && filters.cardType !== "all") {
    query = query.eq("card_type", filters.cardType);
  }

  const { data: rows, error } = await query.returns<FlashcardRow[]>();
  if (error) {
    throw new AppError(error.message, 500, "FLASHCARDS_FETCH_FAILED");
  }

  let items = await hydrateFlashcards(supabase, userId, rows ?? []);

  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim().toLowerCase();
    items = items.filter(
      (item) =>
        item.frontPlain.toLowerCase().includes(q) ||
        item.backPlain.toLowerCase().includes(q) ||
        item.deckName.toLowerCase().includes(q),
    );
  }

  if (filters.categoryId && filters.categoryId !== "all") {
    items = items.filter((item) =>
      item.categories.some((c) => c.id === filters.categoryId),
    );
  }

  if (filters.state && filters.state !== "all") {
    items = items.filter((item) => item.scheduling.state === filters.state);
  }

  return items;
}

export async function getFlashcardById(
  supabase: SupabaseClient,
  userId: string,
  flashcardId: string,
): Promise<FlashcardItem> {
  const { data: row, error } = await supabase
    .from("flashcards")
    .select("*")
    .eq("id", flashcardId)
    .eq("user_id", userId)
    .single<FlashcardRow>();

  if (error || !row) {
    throw new AppError("Flashcard not found.", 404, "FLASHCARD_NOT_FOUND");
  }

  const [hydrated] = await hydrateFlashcards(supabase, userId, [row]);
  return hydrated;
}

function normalizeFlashcardPayload(input: UpsertFlashcardInput) {
  const frontSegments = sanitizeRichTextSegments(input.frontContent);
  const frontPlain = extractPlainText(frontSegments).trim();

  let typeData: FlashcardTypeData = {};
  let backSegments = sanitizeRichTextSegments(input.backContent);
  let backPlain = extractPlainText(backSegments).trim();

  if (input.cardType === "fill_in_blank") {
    const rawFront = extractPlainText(frontSegments);
    const start = input.typeData?.blank_start ?? 0;
    const end = input.typeData?.blank_end ?? 0;
    const blankText = rawFront.slice(start, end);

    typeData = {
      blank_start: start,
      blank_end: end,
      blank_text: blankText,
    };

    if (!backPlain) {
      backPlain = blankText.trim();
      backSegments = [{ text: backPlain }];
    }
  }

  return {
    frontSegments,
    frontPlain,
    backSegments,
    backPlain,
    typeData,
  };
}

export async function createFlashcard(
  supabase: SupabaseClient,
  userId: string,
  input: UpsertFlashcardInput,
): Promise<FlashcardItem> {
  const normalized = normalizeFlashcardPayload(input);

  const { data: created, error } = await supabase
    .from("flashcards")
    .insert({
      user_id: userId,
      deck_id: input.deckId,
      card_type: input.cardType,
      front_content: normalized.frontSegments,
      front_plain: normalized.frontPlain,
      back_content: normalized.backSegments,
      back_plain: normalized.backPlain,
      type_data: normalized.typeData,
    })
    .select("*")
    .single<FlashcardRow>();

  if (error || !created) {
    throw new AppError(
      error?.message ?? "Failed to create flashcard.",
      500,
      "FLASHCARD_CREATE_FAILED",
    );
  }

  if (input.categoryIds.length > 0) {
    const uniqueCatIds = Array.from(new Set(input.categoryIds));
    const { error: catError } = await supabase.from("flashcard_categories").insert(
      uniqueCatIds.map((categoryId) => ({
        flashcard_id: created.id,
        category_id: categoryId,
        user_id: userId,
      })),
    );
    if (catError) {
      throw new AppError(catError.message, 500, "FLASHCARD_CATEGORIES_FAILED");
    }
  }

  // Generate TTS audio for the plain front content (full sentence for Fill in the Blank)
  await syncFlashcardAudio({
    supabase,
    userId,
    flashcardId: created.id,
    frontPlain: normalized.frontPlain,
    existingHash: null,
    existingPath: null,
    existingStatus: "idle",
  });

  return getFlashcardById(supabase, userId, created.id);
}

export async function updateFlashcard(
  supabase: SupabaseClient,
  userId: string,
  flashcardId: string,
  input: UpsertFlashcardInput,
): Promise<FlashcardItem> {
  const { data: existing, error: fetchError } = await supabase
    .from("flashcards")
    .select("*")
    .eq("id", flashcardId)
    .eq("user_id", userId)
    .single<FlashcardRow>();

  if (fetchError || !existing) {
    throw new AppError("Flashcard not found.", 404, "FLASHCARD_NOT_FOUND");
  }

  const normalized = normalizeFlashcardPayload(input);

  const { error: updateError } = await supabase
    .from("flashcards")
    .update({
      deck_id: input.deckId,
      card_type: input.cardType,
      front_content: normalized.frontSegments,
      front_plain: normalized.frontPlain,
      back_content: normalized.backSegments,
      back_plain: normalized.backPlain,
      type_data: normalized.typeData,
    })
    .eq("id", flashcardId)
    .eq("user_id", userId);

  if (updateError) {
    throw new AppError(updateError.message, 500, "FLASHCARD_UPDATE_FAILED");
  }

  // Replace category links atomically
  await supabase
    .from("flashcard_categories")
    .delete()
    .eq("flashcard_id", flashcardId)
    .eq("user_id", userId);

  const uniqueCatIds = Array.from(new Set(input.categoryIds));
  if (uniqueCatIds.length > 0) {
    const { error: catError } = await supabase.from("flashcard_categories").insert(
      uniqueCatIds.map((categoryId) => ({
        flashcard_id: flashcardId,
        category_id: categoryId,
        user_id: userId,
      })),
    );
    if (catError) {
      throw new AppError(catError.message, 500, "FLASHCARD_CATEGORIES_FAILED");
    }
  }

  await syncFlashcardAudio({
    supabase,
    userId,
    flashcardId,
    frontPlain: normalized.frontPlain,
    existingHash: existing.audio_text_hash,
    existingPath: existing.audio_storage_path,
    existingStatus: existing.audio_status,
  });

  return getFlashcardById(supabase, userId, flashcardId);
}

export async function deleteFlashcard(
  supabase: SupabaseClient,
  userId: string,
  flashcardId: string,
): Promise<void> {
  const { data: existing, error: fetchError } = await supabase
    .from("flashcards")
    .select("id, audio_storage_path")
    .eq("id", flashcardId)
    .eq("user_id", userId)
    .single<{ id: string; audio_storage_path: string | null }>();

  if (fetchError || !existing) {
    throw new AppError("Flashcard not found.", 404, "FLASHCARD_NOT_FOUND");
  }

  await deleteFlashcardAudioFile(supabase, existing.audio_storage_path);

  const { error } = await supabase
    .from("flashcards")
    .delete()
    .eq("id", flashcardId)
    .eq("user_id", userId);

  if (error) {
    throw new AppError(error.message, 500, "FLASHCARD_DELETE_FAILED");
  }
}

export async function listDueFlashcardsForReview(
  supabase: SupabaseClient,
  userId: string,
  timeZone: string,
  deckId?: string,
): Promise<ReviewCardItem[]> {
  let query = supabase
    .from("flashcards")
    .select("*")
    .eq("user_id", userId);

  if (deckId && deckId !== "all") {
    query = query.eq("deck_id", deckId);
  }

  const { data: rows, error } = await query.returns<FlashcardRow[]>();
  if (error) {
    throw new AppError(error.message, 500, "REVIEW_QUEUE_FETCH_FAILED");
  }

  const hydrated = await hydrateFlashcards(supabase, userId, rows ?? []);
  const now = new Date();
  const todayISO = getLocalToday(timeZone, now);
  const endOfTodayMs = new Date(getEndOfLocalDayISO(todayISO, timeZone)).getTime();

  const dueCards = hydrated.filter((card) => {
    if (card.scheduling.state === "new") return true;
    return new Date(card.scheduling.due).getTime() <= endOfTodayMs;
  });

  // Sort: learning/relearning first, then due reviews by due timestamp, then new cards
  const priorityWeight: Record<CardSchedulingState, number> = {
    learning: 0,
    relearning: 0,
    review: 1,
    new: 2,
  };

  dueCards.sort((a, b) => {
    const pw =
      priorityWeight[a.scheduling.state] - priorityWeight[b.scheduling.state];
    if (pw !== 0) return pw;
    return (
      new Date(a.scheduling.due).getTime() - new Date(b.scheduling.due).getTime()
    );
  });

  return dueCards.map((card) => ({
    ...card,
    intervalPreviews: previewReviewIntervals(card.scheduling, now),
  }));
}

export async function submitFlashcardReview(
  supabase: SupabaseClient,
  userId: string,
  flashcardId: string,
  rating: ReviewRating,
  timeZone: string,
): Promise<{
  flashcardId: string;
  scheduling: FlashcardSchedulingRow;
  studyDate: string;
}> {
  const { data: cardRow, error: cardErr } = await supabase
    .from("flashcards")
    .select("id, deck_id")
    .eq("id", flashcardId)
    .eq("user_id", userId)
    .single<{ id: string; deck_id: string }>();

  if (cardErr || !cardRow) {
    throw new AppError("Flashcard not found.", 404, "FLASHCARD_NOT_FOUND");
  }

  const { data: schedRow, error: schedErr } = await supabase
    .from("flashcard_scheduling")
    .select("*")
    .eq("flashcard_id", flashcardId)
    .eq("user_id", userId)
    .single<FlashcardSchedulingRow>();

  if (schedErr || !schedRow) {
    throw new AppError(
      "Flashcard scheduling record missing.",
      404,
      "SCHEDULING_NOT_FOUND",
    );
  }

  const now = new Date();
  const outcome = scheduleCardReview(schedRow, rating, timeZone, now);

  const { data: updatedSched, error: updateErr } = await supabase
    .from("flashcard_scheduling")
    .update(outcome.nextScheduling)
    .eq("flashcard_id", flashcardId)
    .eq("user_id", userId)
    .select("*")
    .single<FlashcardSchedulingRow>();

  if (updateErr || !updatedSched) {
    throw new AppError(
      updateErr?.message ?? "Failed to update scheduling.",
      500,
      "SCHEDULING_UPDATE_FAILED",
    );
  }

  const { error: logErr } = await supabase.from("review_logs").insert({
    user_id: userId,
    flashcard_id: flashcardId,
    deck_id: cardRow.deck_id,
    ...outcome.reviewLog,
  });

  if (logErr) {
    throw new AppError(logErr.message, 500, "REVIEW_LOG_INSERT_FAILED");
  }

  return {
    flashcardId,
    scheduling: updatedSched,
    studyDate: outcome.reviewLog.study_date,
  };
}
