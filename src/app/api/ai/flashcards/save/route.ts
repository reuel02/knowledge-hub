import { NextRequest } from "next/server";
import { z } from "zod";
import {
  createCategory,
  listCategories,
} from "@/features/flashcards/services/categories.service";
import { createDeck, listDecks } from "@/features/flashcards/services/decks.service";
import { AppError, requireApiAuth } from "@/lib/supabase/server";
import { jsonError, jsonOk } from "@/lib/api-response";
import {
  syncBatchFlashcardAudio,
  type SyncFlashcardAudioParams,
} from "@/lib/audio/service";
import { extractPlainText, sanitizeRichTextSegments } from "@/features/flashcards/lib/rich-text";
import type { CardType, FlashcardRow, FlashcardTypeData } from "@/types/database";

const approvedCardSchema = z.object({
  cardType: z.enum(["basic", "qa", "fill_in_blank"]),
  frontText: z.string().trim().min(1).max(600),
  backText: z.string().trim().min(1).max(800),
  blankText: z.string().trim().max(200).optional(),
  categoryNames: z.array(z.string().trim().min(1).max(40)).max(4).default([]),
});

const saveApprovedCardsSchema = z.object({
  deckId: z.string().uuid().optional(),
  newDeckName: z.string().trim().min(1).max(100).optional(),
  generateAudio: z.boolean().default(true),
  cards: z.array(approvedCardSchema).min(1).max(20),
});

export async function POST(req: NextRequest) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const body: unknown = await req.json();
    const parsed = saveApprovedCardsSchema.parse(body);

    const existingDecks = await listDecks(supabase, user.id, timezone);
    let targetDeckId = parsed.deckId;

    if (!targetDeckId) {
      if (parsed.newDeckName) {
        const match = existingDecks.find(
          (d) => d.name.toLowerCase() === parsed.newDeckName!.toLowerCase(),
        );
        if (match) {
          targetDeckId = match.id;
        } else {
          const created = await createDeck(supabase, user.id, {
            name: parsed.newDeckName,
            description: "Created via AI Flashcard Generator",
          });
          targetDeckId = created.id;
        }
      } else if (existingDecks[0]) {
        targetDeckId = existingDecks[0].id;
      } else {
        throw new AppError("Select or create a destination deck.", 400, "DECK_REQUIRED");
      }
    }

    const categories = await listCategories(supabase, user.id);
    const catNameToId = new Map<string, string>(
      categories.map((c) => [c.name.toLowerCase(), c.id]),
    );

    const createdCards: FlashcardRow[] = [];
    const audioJobs: SyncFlashcardAudioParams[] = [];

    for (const item of parsed.cards) {
      let cardType: CardType = item.cardType;
      const typeData: FlashcardTypeData = {};

      if (cardType === "fill_in_blank") {
        const blank = item.blankText?.trim();
        const idx = blank
          ? item.frontText.toLowerCase().indexOf(blank.toLowerCase())
          : -1;
        if (blank && idx >= 0) {
          typeData.blank_start = idx;
          typeData.blank_end = idx + blank.length;
          typeData.blank_text = item.frontText.slice(idx, idx + blank.length);
        } else {
          cardType = "qa";
        }
      }

      const frontContent = sanitizeRichTextSegments([
        { text: item.frontText, highlight: "none" },
      ]);
      const backContent = sanitizeRichTextSegments([
        { text: item.backText, highlight: "none" },
      ]);
      const frontPlain = extractPlainText(frontContent);
      const backPlain = extractPlainText(backContent);

      const { data: created, error } = await supabase
        .from("flashcards")
        .insert({
          user_id: user.id,
          deck_id: targetDeckId,
          card_type: cardType,
          front_content: frontContent,
          front_plain: frontPlain,
          back_content: backContent,
          back_plain: backPlain,
          type_data: typeData,
          audio_status: "idle",
        })
        .select("*")
        .single<FlashcardRow>();

      if (error || !created) {
        throw new AppError(
          error?.message || "Failed to insert approved flashcard.",
          500,
          "FLASHCARD_SAVE_FAILED",
        );
      }

      await supabase.from("flashcard_scheduling").insert({
        flashcard_id: created.id,
        user_id: user.id,
        state: "new",
        due: new Date().toISOString(),
      });

      const resolvedCatIds: string[] = [];
      for (const catName of item.categoryNames) {
        const lower = catName.toLowerCase();
        let catId = catNameToId.get(lower);
        if (!catId) {
          try {
            const newCat = await createCategory(supabase, user.id, catName);
            catId = newCat.id;
            catNameToId.set(lower, catId);
          } catch {
            // Skip duplicate category race cleanly
          }
        }
        if (catId) resolvedCatIds.push(catId);
      }

      if (resolvedCatIds.length > 0) {
        await supabase.from("flashcard_categories").insert(
          Array.from(new Set(resolvedCatIds)).map((cid) => ({
            flashcard_id: created.id,
            category_id: cid,
            user_id: user.id,
          })),
        );
      }

      createdCards.push(created);

      if (parsed.generateAudio) {
        audioJobs.push({
          supabase,
          userId: user.id,
          flashcardId: created.id,
          frontPlain,
          existingHash: null,
          existingPath: null,
          existingStatus: "idle",
          timeZone: timezone,
        });
      }
    }

    const audioResults =
      parsed.generateAudio && audioJobs.length > 0
        ? await syncBatchFlashcardAudio(audioJobs, 2)
        : [];

    return jsonOk(
      {
        deckId: targetDeckId,
        createdCount: createdCards.length,
        audioGeneratedCount: audioResults.filter(
          (r) => r.audio_status === "ready",
        ).length,
        audioPendingBudgetCount: audioResults.filter(
          (r) => r.audio_status === "pending_budget",
        ).length,
      },
      201,
    );
  } catch (err) {
    return jsonError(err);
  }
}
