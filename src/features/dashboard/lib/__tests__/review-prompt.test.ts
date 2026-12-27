import { describe, expect, it } from "vitest";
import { getReviewPrompt } from "../review-prompt";

const base = {
  newCards: 0,
  learningCards: 0,
  reviewCards: 0,
  dueToday: 0,
  reviewedToday: 0,
};

describe("getReviewPrompt", () => {
  it("sends users without cards to the library instead of an empty session", () => {
    const prompt = getReviewPrompt(base);
    expect(prompt.state).toBe("empty");
    expect(prompt.href).toBe("/flashcards");
  });

  it("offers to start when nothing was reviewed today", () => {
    const prompt = getReviewPrompt({ ...base, newCards: 4, dueToday: 4 });
    expect(prompt.state).toBe("start");
    expect(prompt.actionLabel).toBe("Start review (4)");
    expect(prompt.href).toBe("/flashcards/review");
  });

  it("offers to continue when reviews were already saved today", () => {
    const prompt = getReviewPrompt({
      ...base,
      newCards: 1,
      reviewCards: 5,
      dueToday: 1,
      reviewedToday: 2,
    });
    expect(prompt.state).toBe("continue");
    expect(prompt.description).toBe("1 card left. 2 reviews already saved today.");
  });

  it("never links to an empty session when nothing is due", () => {
    const prompt = getReviewPrompt({ ...base, reviewCards: 5, reviewedToday: 1 });
    expect(prompt.state).toBe("done");
    expect(prompt.href).toBe("/flashcards");
    expect(prompt.description).toContain("1 review done today");
  });
});
