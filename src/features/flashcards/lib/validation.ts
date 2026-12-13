import { z } from "zod";
import {
  extractPlainText,
  sanitizeRichTextSegments,
} from "./rich-text";

export const deckInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Deck name is required.")
    .max(120, "Deck name cannot exceed 120 characters."),
  description: z
    .string()
    .trim()
    .max(500, "Description cannot exceed 500 characters.")
    .optional()
    .nullable(),
});

export const categoryInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(80, "Category name cannot exceed 80 characters."),
});

const richSegmentSchema = z.object({
  text: z.string(),
  highlight: z
    .enum(["none", "amber", "emerald", "sky", "rose", "violet", "white"])
    .optional(),
});

export const flashcardInputSchema = z
  .object({
    deckId: z.string().uuid("Please choose a valid deck."),
    cardType: z.enum(["basic", "qa", "fill_in_blank"]),
    frontContent: z.array(richSegmentSchema).min(1, "Front content is required."),
    backContent: z.array(richSegmentSchema).default([]),
    categoryIds: z.array(z.string().uuid()).default([]),
    typeData: z
      .object({
        blank_start: z.number().int().min(0).optional(),
        blank_end: z.number().int().min(1).optional(),
        blank_text: z.string().optional(),
      })
      .optional(),
  })
  .superRefine((data, ctx) => {
    const frontSanitized = sanitizeRichTextSegments(data.frontContent);
    const frontPlain = extractPlainText(frontSanitized).trim();

    if (!frontPlain) {
      ctx.addIssue({
        code: "custom",
        path: ["frontContent"],
        message: "Front content cannot be empty.",
      });
    }

    const backSanitized = sanitizeRichTextSegments(data.backContent);
    const backPlain = extractPlainText(backSanitized).trim();

    if (data.cardType !== "fill_in_blank" && !backPlain) {
      ctx.addIssue({
        code: "custom",
        path: ["backContent"],
        message:
          data.cardType === "qa"
            ? "Expected answer cannot be empty."
            : "Back content cannot be empty.",
      });
    }

    if (data.cardType === "fill_in_blank") {
      const rawFront = extractPlainText(frontSanitized);
      const start = data.typeData?.blank_start;
      const end = data.typeData?.blank_end;

      if (
        typeof start !== "number" ||
        typeof end !== "number" ||
        start < 0 ||
        end <= start ||
        end > rawFront.length
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["typeData"],
          message: "Select a word or span in the sentence to hide as the blank.",
        });
        return;
      }

      const slice = rawFront.slice(start, end).trim();
      if (!slice) {
        ctx.addIssue({
          code: "custom",
          path: ["typeData"],
          message: "The selected blank span cannot be whitespace only.",
        });
      }
    }
  });

export const reviewSubmissionSchema = z.object({
  rating: z.enum(["again", "hard", "good", "easy"]),
});
