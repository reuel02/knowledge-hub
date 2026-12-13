import { z } from "zod";
import type { GeneratedFlashcardDraft } from "@/types/ai";

export const generatedFlashcardSchema = z.object({
  cardType: z.enum(["basic", "qa", "fill_in_blank"]).default("basic"),
  frontText: z.string().trim().min(2).max(500),
  backText: z.string().trim().min(1).max(700),
  blankText: z.string().trim().max(160).optional(),
  categoryNames: z.array(z.string().trim().min(1).max(40)).max(4).default([]),
});

export const generatedFlashcardsBatchSchema = z.object({
  suggestedDeckName: z.string().trim().max(80).optional(),
  cards: z.array(generatedFlashcardSchema).min(1).max(15),
});

export type GeneratedFlashcardsBatch = z.infer<
  typeof generatedFlashcardsBatchSchema
>;

export const FLASHCARDS_GEMINI_JSON_SCHEMA = {
  type: "object",
  properties: {
    suggestedDeckName: {
      type: "string",
      description: "Concise suggested deck title matching the topic.",
    },
    cards: {
      type: "array",
      description: "List of concise, atomic spaced-repetition flashcards.",
      items: {
        type: "object",
        properties: {
          cardType: {
            type: "string",
            enum: ["basic", "qa", "fill_in_blank"],
          },
          frontText: {
            type: "string",
            description:
              "Front prompt, question, or full sentence containing blankText if fill_in_blank.",
          },
          backText: {
            type: "string",
            description: "Concise explanation or expected answer.",
          },
          blankText: {
            type: "string",
            description:
              "Required when cardType is fill_in_blank: exact substring of frontText to mask.",
          },
          categoryNames: {
            type: "array",
            items: { type: "string" },
          },
        },
        required: ["cardType", "frontText", "backText"],
      },
    },
  },
  required: ["cards"],
} as const;

export function normalizeDuplicateText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeNormalized(norm: string): Set<string> {
  return new Set(norm.split(" ").filter((w) => w.length > 0));
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union > 0 ? intersection / union : 0;
}

export function annotateDuplicateFlashcards(
  drafts: GeneratedFlashcardsBatch["cards"],
  existingCards: Array<{ frontPlain: string; deckName?: string }>,
): GeneratedFlashcardDraft[] {
  const existingIndex = existingCards.map((c) => {
    const norm = normalizeDuplicateText(c.frontPlain);
    return {
      raw: c.frontPlain,
      deckName: c.deckName ?? "existing deck",
      norm,
      tokens: tokenizeNormalized(norm),
    };
  });

  const seenInBatch = new Set<string>();

  return drafts.map((card, idx) => {
    // Normalize fill_in_blank cards where blankText doesn't actually occur inside frontText
    let cardType = card.cardType;
    let blankText = card.blankText;
    if (cardType === "fill_in_blank") {
      if (
        !blankText ||
        !card.frontText.toLowerCase().includes(blankText.toLowerCase())
      ) {
        cardType = "qa";
        blankText = undefined;
      }
    }

    const norm = normalizeDuplicateText(card.frontText);
    const tokens = tokenizeNormalized(norm);

    let duplicateWarning: string | null = null;
    let isDuplicate = false;

    if (norm && seenInBatch.has(norm)) {
      isDuplicate = true;
      duplicateWarning = "Repeated item within this generated batch.";
    } else if (norm) {
      for (const existing of existingIndex) {
        if (!existing.norm) continue;
        if (existing.norm === norm) {
          isDuplicate = true;
          duplicateWarning = `Exact match already exists in "${existing.deckName}".`;
          break;
        }
        if (
          tokens.size >= 3 &&
          jaccardSimilarity(tokens, existing.tokens) >= 0.85
        ) {
          isDuplicate = true;
          duplicateWarning = `Very similar card in "${existing.deckName}": "${existing.raw.slice(0, 60)}"`;
          break;
        }
      }
    }

    if (norm) seenInBatch.add(norm);

    return {
      id: `draft-${idx}-${Date.now()}`,
      cardType,
      frontText: card.frontText,
      backText: card.backText,
      blankText,
      categoryNames: card.categoryNames,
      duplicateWarning,
      isDuplicate,
    };
  });
}

export function extractJsonFromModelText(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}
