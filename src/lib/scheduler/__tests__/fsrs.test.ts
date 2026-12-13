import { describe, expect, it } from "vitest";
import type { FlashcardSchedulingRow } from "@/types/database";
import {
  formatIntervalDiff,
  previewReviewIntervals,
  scheduleCardReview,
} from "../fsrs";

function makeNewScheduling(now: Date): FlashcardSchedulingRow {
  return {
    flashcard_id: "card-1",
    user_id: "user-1",
    state: "new",
    due: now.toISOString(),
    stability: 0,
    difficulty: 0,
    elapsed_days: 0,
    scheduled_days: 0,
    learning_steps: 0,
    reps: 0,
    lapses: 0,
    last_review: null,
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
  };
}

describe("FSRS scheduler integration", () => {
  it("computes distinct interval previews for all 4 ratings on a new card", () => {
    const now = new Date("2026-12-13T12:00:00Z");
    const row = makeNewScheduling(now);
    const previews = previewReviewIntervals(row, now);

    expect(previews.again.nextState).toBe("learning");
    expect(previews.good.nextState).toBe("learning");
    expect(previews.easy.nextState).toBe("review");
    expect(new Date(previews.easy.nextDue).getTime()).toBeGreaterThan(
      new Date(previews.again.nextDue).getTime(),
    );
    expect(previews.again.label.length).toBeGreaterThan(0);
    expect(previews.easy.label.length).toBeGreaterThan(0);
  });

  it("persists state transitions across consecutive reviews and handles lapses", () => {
    const t0 = new Date("2026-12-13T12:00:00Z");
    const initial = makeNewScheduling(t0);

    // Rate Easy -> graduates directly into review state with positive stability/difficulty
    const r1 = scheduleCardReview(initial, "easy", "America/Sao_Paulo", t0);
    expect(r1.nextScheduling.state).toBe("review");
    expect(r1.nextScheduling.reps).toBe(1);
    expect(r1.nextScheduling.stability).toBeGreaterThan(0);
    expect(r1.nextScheduling.difficulty).toBeGreaterThan(0);
    expect(r1.reviewLog.state_before).toBe("new");
    expect(r1.reviewLog.state_after).toBe("review");
    expect(r1.reviewLog.study_date).toBe("2026-12-13");

    // Simulate reviewing at the scheduled due date and forgetting ("again")
    const t1 = new Date(r1.nextScheduling.due);
    const persistedRow: FlashcardSchedulingRow = {
      ...initial,
      ...r1.nextScheduling,
    };
    const r2 = scheduleCardReview(persistedRow, "again", "America/Sao_Paulo", t1);
    expect(r2.nextScheduling.state).toBe("relearning");
    expect(r2.nextScheduling.lapses).toBe(1);
    expect(r2.nextScheduling.reps).toBe(2);
    expect(r2.reviewLog.state_before).toBe("review");
    expect(r2.reviewLog.state_after).toBe("relearning");

    // Recover from relearning with "easy"
    const t2 = new Date(t1.getTime() + 15 * 60_000);
    const afterLapseRow: FlashcardSchedulingRow = {
      ...persistedRow,
      ...r2.nextScheduling,
    };
    const r3 = scheduleCardReview(afterLapseRow, "easy", "America/Sao_Paulo", t2);
    expect(r3.nextScheduling.state).toBe("review");
    expect(r3.nextScheduling.reps).toBe(3);
  });

  it("records study_date in user's local timezone rather than UTC", () => {
    // 2026-12-14T01:30:00Z is Dec 13 at 22:30 in America/Sao_Paulo
    const lateEvening = new Date("2026-12-14T01:30:00Z");
    const row = makeNewScheduling(lateEvening);
    const res = scheduleCardReview(row, "good", "America/Sao_Paulo", lateEvening);
    expect(res.reviewLog.study_date).toBe("2026-12-13");
  });

  it("formats interval labels cleanly across minutes, hours, days, months, and years", () => {
    const base = new Date("2026-12-13T12:00:00Z");
    expect(formatIntervalDiff(new Date(base.getTime() + 20_000), base)).toBe("< 1m");
    expect(formatIntervalDiff(new Date(base.getTime() + 10 * 60_000), base)).toBe("10m");
    expect(formatIntervalDiff(new Date(base.getTime() + 6 * 3600_000), base)).toBe("6h");
    expect(formatIntervalDiff(new Date(base.getTime() + 4 * 86400_000), base)).toBe("4d");
    expect(formatIntervalDiff(new Date(base.getTime() + 45 * 86400_000), base)).toBe("1.5mo");
    expect(formatIntervalDiff(new Date(base.getTime() + 400 * 86400_000), base)).toBe("1.1y");
  });
});
