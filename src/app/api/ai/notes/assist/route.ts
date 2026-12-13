import { NextRequest } from "next/server";
import { z } from "zod";
import { listFlashcards } from "@/features/flashcards/services/flashcards.service";
import { enforceRateLimit } from "@/lib/ai/rate-limit";
import {
  annotateDuplicateFlashcards,
  extractJsonFromModelText,
  FLASHCARDS_GEMINI_JSON_SCHEMA,
  generatedFlashcardsBatchSchema,
} from "@/lib/ai/schemas/flashcards";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { runGuardedGeminiUnary } from "@/services/ai/ai.service";
import type { NoteAssistAction } from "@/types/ai";

const noteAssistSchema = z.object({
  action: z.enum([
    "summarize",
    "expand",
    "rewrite",
    "correct_grammar",
    "translate_pt_en",
    "translate_en_pt",
    "extract_topics",
    "explain_simply",
    "generate_examples",
    "create_outline",
    "generate_flashcards",
    "custom",
  ]),
  noteTitle: z.string().trim().max(200).optional(),
  selectedText: z.string().trim().max(8000).optional(),
  noteText: z.string().trim().max(12_000).optional(),
  customPrompt: z.string().trim().max(500).optional(),
  modelPreference: z
    .enum(["auto", "economy", "default", "advanced"])
    .default("auto"),
});

const ACTION_INSTRUCTIONS: Record<NoteAssistAction, string> = {
  summarize: "Summarize the target excerpt into crisp key bullet points.",
  expand: "Expand the excerpt with clear explanation, structure, and details.",
  rewrite: "Rewrite cleanly for clarity and readability preserving exact meaning.",
  correct_grammar:
    "Correct spelling, punctuation, and grammar mistakes cleanly.",
  translate_pt_en: "Translate accurately from Portuguese to natural English.",
  translate_en_pt: "Translate accurately from English to natural Brazilian Portuguese.",
  extract_topics: "Extract main concepts and review topics as a short bullet list.",
  explain_simply:
    "Explain simply using an intuitive analogy and plain everyday wording.",
  generate_examples: "Provide 3 concrete practical usage examples in context.",
  create_outline: "Transform into a structured Markdown outline with headings.",
  generate_flashcards: "Extract 5 atomic flashcards from the excerpt.",
  custom: "Follow the user's custom instruction cleanly.",
};

export async function POST(req: NextRequest) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    enforceRateLimit(user.id, {
      bucketKey: "ai_notes_assist",
      limit: 20,
      windowMs: 60_000,
    });

    const body: unknown = await req.json();
    const parsed = noteAssistSchema.parse(body);

    const targetExcerpt =
      parsed.selectedText || parsed.noteText || "";
    if (!targetExcerpt.trim() && !parsed.customPrompt?.trim()) {
      return jsonOk(
        {
          error: "Select text or write content in the note before asking AI.",
        },
        400,
      );
    }

    if (parsed.action === "generate_flashcards") {
      const prompt = [
        "Generate up to 6 spaced-repetition flashcards as strict JSON from this study note excerpt.",
        parsed.noteTitle ? `Note title: ${parsed.noteTitle}` : "",
        `Content:\n${targetExcerpt.slice(0, 8000)}`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const aiRes = await runGuardedGeminiUnary(supabase, {
        userId: user.id,
        timeZone: timezone,
        feature: "notes_assist",
        preference: parsed.modelPreference,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        responseMimeType: "application/json",
        responseJsonSchema: FLASHCARDS_GEMINI_JSON_SCHEMA,
        maxOutputTokensOverride: 1100,
        temperature: 0.3,
        shortActionHint: true,
        metadata: { action: parsed.action },
      });

      const parsedJson = extractJsonFromModelText(aiRes.text);
      const validated = generatedFlashcardsBatchSchema.parse(parsedJson);
      const existing = await listFlashcards(supabase, user.id, {});
      const drafts = annotateDuplicateFlashcards(
        validated.cards,
        existing.map((c) => ({
          frontPlain: c.frontPlain,
          deckName: c.deckName,
        })),
      );

      return jsonOk({
        action: parsed.action,
        suggestedDeckName: validated.suggestedDeckName ?? parsed.noteTitle,
        drafts,
        model: aiRes.modelId,
        wasDowngraded: aiRes.wasDowngraded,
        estimatedCostUsd: aiRes.estimatedCostUsd,
      });
    }

    const prompt = [
      `Task: ${ACTION_INSTRUCTIONS[parsed.action]}`,
      parsed.customPrompt ? `User Instruction: ${parsed.customPrompt}` : "",
      parsed.noteTitle ? `Note Title: ${parsed.noteTitle}` : "",
      "Return ONLY the transformed/suggested text or clean Markdown without conversational filler.",
      `Target Excerpt:\n${targetExcerpt.slice(0, 8000)}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const aiRes = await runGuardedGeminiUnary(supabase, {
      userId: user.id,
      timeZone: timezone,
      feature: "notes_assist",
      preference: parsed.modelPreference,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      maxOutputTokensOverride: 900,
      temperature: 0.25,
      shortActionHint: true,
      metadata: { action: parsed.action },
    });

    return jsonOk({
      action: parsed.action,
      suggestion: aiRes.text.trim(),
      model: aiRes.modelId,
      wasDowngraded: aiRes.wasDowngraded,
      estimatedCostUsd: aiRes.estimatedCostUsd,
    });
  } catch (err) {
    return jsonError(err);
  }
}
