import { NextRequest } from "next/server";
import { z } from "zod";
import { listFlashcards } from "@/features/flashcards/services/flashcards.service";
import { getNoteById } from "@/features/notes/services/notes.service";
import { enforceRateLimit } from "@/lib/ai/rate-limit";
import {
  annotateDuplicateFlashcards,
  extractJsonFromModelText,
  generatedFlashcardsBatchSchema,
  FLASHCARDS_GEMINI_JSON_SCHEMA,
} from "@/lib/ai/schemas/flashcards";
import { jsonError, jsonOk } from "@/lib/api-response";
import { AppError, requireApiAuth } from "@/lib/supabase/server";
import { getOrCreateAISettings } from "@/services/ai/ai-budget.service";
import { runGuardedGeminiUnary } from "@/services/ai/ai.service";

const generateFlashcardsRequestSchema = z.object({
  sourceType: z.enum(["topic", "note", "text", "english_expressions"]),
  topic: z.string().trim().max(400).optional(),
  sourceText: z.string().trim().max(10_000).optional(),
  noteId: z.string().uuid().optional(),
  deckId: z.string().uuid().optional(),
  count: z.number().int().min(1).max(15).default(6),
  preferredType: z
    .enum(["mixed", "basic", "qa", "fill_in_blank"])
    .default("mixed"),
  modelPreference: z
    .enum(["auto", "economy", "default", "advanced"])
    .default("auto"),
});

export async function POST(req: NextRequest) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    enforceRateLimit(user.id, {
      bucketKey: "ai_flashcards_gen",
      limit: 12,
      windowMs: 60_000,
    });

    const body: unknown = await req.json();
    const parsed = generateFlashcardsRequestSchema.parse(body);

    const settings = await getOrCreateAISettings(supabase, user.id);

    let material = parsed.sourceText?.trim() || "";
    let materialTitle = parsed.topic?.trim() || "";

    if (parsed.sourceType === "note") {
      if (!parsed.noteId) {
        throw new AppError("Select a note to generate flashcards.", 400, "NOTE_ID_REQUIRED");
      }
      if (!settings.useNotesContext) {
        throw new AppError(
          "Notes access is disabled in AI Settings -> Privacy.",
          403,
          "NOTES_CONTEXT_DISABLED",
        );
      }
      const note = await getNoteById(supabase, user.id, parsed.noteId);
      material = note.plainText.slice(0, 8000);
      materialTitle = note.title;
      if (!material.trim()) {
        throw new AppError("The selected note has no text content.", 400, "EMPTY_NOTE");
      }
    } else if (parsed.sourceType === "topic" || parsed.sourceType === "english_expressions") {
      if (!materialTitle) {
        throw new AppError("Enter a topic or expression theme.", 400, "TOPIC_REQUIRED");
      }
    } else if (!material) {
      throw new AppError("Paste text or study excerpts first.", 400, "SOURCE_TEXT_REQUIRED");
    }

    const typeInstruction =
      parsed.preferredType === "mixed"
        ? "Mix card types naturally across basic, qa, and fill_in_blank."
        : `Set all cards to cardType="${parsed.preferredType}".`;

    const styleInstruction =
      parsed.sourceType === "english_expressions"
        ? "Focus on high-utility authentic English expressions/collocations/phrasal verbs with PT-BR / bilingual concise meaning, usage context, and natural example sentences on backText."
        : "Keep frontText short, focused on a single recall target, and backText clear and crisp.";

    const prompt = [
      `Generate exactly ${parsed.count} spaced-repetition flashcards as strict JSON.`,
      typeInstruction,
      styleInstruction,
      "For fill_in_blank cards, `blankText` MUST be an exact verbatim substring inside `frontText`.",
      materialTitle ? `Theme/Title: ${materialTitle}` : "",
      material ? `Source Content:\n${material}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const aiRes = await runGuardedGeminiUnary(supabase, {
      userId: user.id,
      timeZone: timezone,
      feature: "flashcard_generation",
      preference: parsed.modelPreference,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      responseMimeType: "application/json",
      responseJsonSchema: FLASHCARDS_GEMINI_JSON_SCHEMA,
      maxOutputTokensOverride: Math.min(2048, parsed.count * 180 + 250),
      temperature: 0.35,
      metadata: { sourceType: parsed.sourceType, count: parsed.count },
    });

    const parsedJson = extractJsonFromModelText(aiRes.text);
    const validatedBatch = generatedFlashcardsBatchSchema.parse(parsedJson);

    const existingCards = await listFlashcards(
      supabase,
      user.id,
      parsed.deckId ? { deckId: parsed.deckId } : {},
    );

    const drafts = annotateDuplicateFlashcards(
      validatedBatch.cards,
      existingCards.map((c) => ({
        frontPlain: c.frontPlain,
        deckName: c.deckName,
      })),
    );

    return jsonOk({
      suggestedDeckName: validatedBatch.suggestedDeckName ?? materialTitle,
      drafts,
      model: aiRes.modelId,
      wasDowngraded: aiRes.wasDowngraded,
      estimatedCostUsd: aiRes.estimatedCostUsd,
    });
  } catch (err) {
    return jsonError(err);
  }
}
