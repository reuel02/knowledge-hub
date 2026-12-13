import { describe, expect, it } from "vitest";
import {
  annotateDuplicateFlashcards,
  generatedFlashcardsBatchSchema,
  normalizeDuplicateText,
} from "@/lib/ai/schemas/flashcards";

describe("AI Flashcard Generator schemas and duplicate detector", () => {
  it("validates generated batch payloads cleanly and enforces bounds", () => {
    const valid = generatedFlashcardsBatchSchema.parse({
      suggestedDeckName: "English Phrasal Verbs",
      cards: [
        {
          cardType: "fill_in_blank",
          frontText: "We need to figure out the root cause quickly.",
          backText: "figure out = discover or solve",
          blankText: "figure out",
          categoryNames: ["Phrasal Verbs"],
        },
      ],
    });

    expect(valid.cards).toHaveLength(1);
    expect(() =>
      generatedFlashcardsBatchSchema.parse({ cards: [] }),
    ).toThrow();
  });

  it("detects exact normalized duplicates, similar Jaccard cards, and batch duplicates", () => {
    const normalized = normalizeDuplicateText("  Hello,   WORLD! ");
    expect(normalized).toBe("hello world");

    const annotated = annotateDuplicateFlashcards(
      [
        {
          cardType: "basic",
          frontText: "Take something with a grain of salt.",
          backText: "Be skeptical",
          categoryNames: [],
        },
        {
          cardType: "basic",
          frontText: "Take something with a grain of salt!",
          backText: "Be skeptical duplicate in batch",
          categoryNames: [],
        },
        {
          cardType: "basic",
          frontText: "What does idempotency mean in distributed APIs?",
          backText: "Same effect if retried",
          categoryNames: [],
        },
      ],
      [
        {
          frontPlain: "Take something with a grain of salt",
          deckName: "Idioms",
        },
      ],
    );

    expect(annotated[0]?.isDuplicate).toBe(true);
    expect(annotated[0]?.duplicateWarning).toContain("Idioms");
    expect(annotated[1]?.isDuplicate).toBe(true);
    expect(annotated[2]?.isDuplicate).toBe(false);
  });

  it("downgrades fill_in_blank to qa cleanly when blankText does not appear verbatim in frontText", () => {
    const annotated = annotateDuplicateFlashcards(
      [
        {
          cardType: "fill_in_blank",
          frontText: "Complete the sentence.",
          backText: "Answer",
          blankText: "nonexistent",
          categoryNames: [],
        },
      ],
      [],
    );

    expect(annotated[0]?.cardType).toBe("qa");
    expect(annotated[0]?.blankText).toBeUndefined();
  });
});
