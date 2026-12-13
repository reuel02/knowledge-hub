import { describe, expect, it } from "vitest";
import {
  calculateMonthlyGoalProgress,
  calculateStreaks,
  getStudiedDatesSet,
} from "../study-activity";

describe("centralized study activity, streaks, and goal progress", () => {
  it("deduplicates multiple activities on the same date into 1 study day", () => {
    // 3 completed tasks + multiple reviews on Dec 14 -> 1 studied day
    const studied = getStudiedDatesSet(
      ["2026-12-14", "2026-12-14", "2026-12-14"],
      ["2026-12-14", "2026-12-14", "2026-12-15"],
    );

    expect(studied.size).toBe(2);
    expect(studied.has("2026-12-14")).toBe(true);
    expect(studied.has("2026-12-15")).toBe(true);
  });

  it("recalculates accurately when a task completion is undone", () => {
    // Only a task was completed on Dec 14; when undone, completedTaskDates no longer includes it
    const withoutTask = getStudiedDatesSet([], ["2026-12-13"]);
    expect(withoutTask.has("2026-12-14")).toBe(false);

    // If a flashcard review ALSO happened on Dec 14, undoing the task preserves Dec 14
    const withReview = getStudiedDatesSet([], ["2026-12-13", "2026-12-14"]);
    expect(withReview.has("2026-12-14")).toBe(true);
  });

  it("calculates currentStreak, longestStreak, and studiedToday across month boundaries", () => {
    const studied = getStudiedDatesSet(
      [
        "2026-11-28",
        "2026-11-29",
        "2026-11-30",
        "2026-12-01",
        "2026-12-02",
        "2026-12-11",
        "2026-12-12",
      ],
      ["2026-12-13"],
    );

    const streak = calculateStreaks(studied, "2026-12-13");
    expect(streak.studiedToday).toBe(true);
    expect(streak.currentStreak).toBe(3); // Dec 11, 12, 13
    expect(streak.longestStreak).toBe(5); // Nov 28 .. Dec 2
    expect(streak.last7Days).toHaveLength(7);
    expect(streak.last7Days[6].isToday).toBe(true);
    expect(streak.last7Days[6].studied).toBe(true);
  });

  it("keeps currentStreak alive yesterday before user studies today, and resets after a missed day", () => {
    const studied = getStudiedDatesSet(["2026-12-11", "2026-12-12"], []);
    const beforeStudyingToday = calculateStreaks(studied, "2026-12-13");
    expect(beforeStudyingToday.studiedToday).toBe(false);
    expect(beforeStudyingToday.currentStreak).toBe(2);

    const afterMissedDay = calculateStreaks(studied, "2026-12-14");
    expect(afterMissedDay.currentStreak).toBe(0);
    expect(afterMissedDay.longestStreak).toBe(2);
  });

  it("computes monthly goal status across in_progress, completed, and past not_completed", () => {
    const studied = getStudiedDatesSet(
      [
        "2026-11-01",
        "2026-11-02",
        "2026-12-01",
        "2026-12-02",
        "2026-12-03",
      ],
      [],
    );

    const currentProgress = calculateMonthlyGoalProgress({
      studiedDates: studied,
      year: 2026,
      month: 12,
      targetDays: 5,
      today: "2026-12-13",
    });
    expect(currentProgress.studiedDays).toBe(3);
    expect(currentProgress.remainingDays).toBe(2);
    expect(currentProgress.percentage).toBe(60);
    expect(currentProgress.daysInMonth).toBe(31);
    expect(currentProgress.status).toBe("in_progress");

    const completed = calculateMonthlyGoalProgress({
      studiedDates: studied,
      year: 2026,
      month: 12,
      targetDays: 3,
      today: "2026-12-13",
    });
    expect(completed.status).toBe("completed");
    expect(completed.remainingDays).toBe(0);
    expect(completed.percentage).toBe(100);

    const pastMissed = calculateMonthlyGoalProgress({
      studiedDates: studied,
      year: 2026,
      month: 11,
      targetDays: 20,
      today: "2026-12-13",
    });
    expect(pastMissed.status).toBe("not_completed");
  });
});
