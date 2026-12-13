import { describe, expect, it } from "vitest";
import { compareTypedAnswer } from "../answer-comparison";
import {
  applyHighlightToRange,
  clearAllHighlights,
  extractPlainText,
  maskRichTextForBlank,
  reconcileSegmentsOnTextEdit,
  sanitizeRichTextSegments,
} from "../rich-text";

describe("flashcard rich text & card comparison helpers", () => {
  it("applies, splits, merges, and removes highlights accurately", () => {
    const base = [{ text: "I'd rather stay home tonight." }];
    const highlighted = applyHighlightToRange(base, 4, 10, "amber");
    expect(highlighted).toEqual([
      { text: "I'd " },
      { text: "rather", highlight: "amber" },
      { text: " stay home tonight." },
    ]);
    expect(extractPlainText(highlighted)).toBe("I'd rather stay home tonight.");

    // Removing highlight merges adjacent plain runs cleanly
    const removed = applyHighlightToRange(highlighted, 4, 10, "none");
    expect(removed).toEqual([{ text: "I'd rather stay home tonight." }]);

    const cleared = clearAllHighlights(highlighted);
    expect(cleared).toEqual([{ text: "I'd rather stay home tonight." }]);
  });

  it("rejects non-allowlisted highlight colors and preserves plain text safely without HTML execution", () => {
    const input = [
      { text: "<script>alert(1)</script>", highlight: "javascript:bad" },
      { text: "safe", highlight: "emerald" },
    ];
    const sanitized = sanitizeRichTextSegments(input);
    expect(sanitized).toEqual([
      { text: "<script>alert(1)</script>" },
      { text: "safe", highlight: "emerald" },
    ]);
  });

  it("masks Fill-in-the-Blank sentence while preserving surrounding highlights", () => {
    const sentence = "I've been working here since 2024.";
    const segments = applyHighlightToRange([{ text: sentence }], 0, 4, "sky");
    const blankStart = sentence.indexOf("since");
    const blankEnd = blankStart + "since".length;

    const masked = maskRichTextForBlank(segments, blankStart, blankEnd);
    expect(masked.before).toEqual([
      { text: "I've", highlight: "sky" },
      { text: " been working here " },
    ]);
    expect(masked.blankPlaceholder).toBe("______");
    expect(masked.after).toEqual([{ text: " 2024." }]);
  });

  it("reconciles highlights cleanly when text is edited", () => {
    const segments = applyHighlightToRange(
      [{ text: "Stay home tonight" }],
      0,
      4,
      "amber",
    );
    const updated = reconcileSegmentsOnTextEdit(segments, "Stay home tomorrow");
    expect(updated[0]).toEqual({ text: "Stay", highlight: "amber" });
    expect(extractPlainText(updated)).toBe("Stay home tomorrow");
  });

  it("compares typed Q&A / blank answers as an advisory aid", () => {
    expect(compareTypedAnswer("Since", "since").level).toBe("exact");
    expect(
      compareTypedAnswer(
        "Tell usually specifies the person receiving the info.",
        "Tell usually specifies the person receiving the information.",
      ).level,
    ).toBe("close");
    expect(compareTypedAnswer("completely unrelated", "since").level).toBe(
      "different",
    );
  });
});
