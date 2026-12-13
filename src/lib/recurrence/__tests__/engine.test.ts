import { describe, expect, it } from "vitest";
import type { TaskOccurrenceRow, TaskRow } from "@/types/database";
import {
  doesTaskOccurOnDate,
  expandTaskOccurrences,
  formatRecurrenceSummary,
} from "../engine";

function makeTask(overrides: Partial<TaskRow>): TaskRow {
  return {
    id: "task-1",
    user_id: "user-1",
    title: "Practice English Speaking",
    notes: "20 minutes spontaneous conversation",
    recurrence_type: "daily",
    recurrence_config: {},
    start_date: "2026-12-01",
    end_date: null,
    is_active: true,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

describe("recurrence engine", () => {
  it("handles one-off tasks strictly on start_date without repeating", () => {
    const task = makeTask({
      recurrence_type: "none",
      start_date: "2026-12-14",
    });

    expect(doesTaskOccurOnDate(task, "2026-12-13")).toBe(false);
    expect(doesTaskOccurOnDate(task, "2026-12-14")).toBe(true);
    expect(doesTaskOccurOnDate(task, "2026-12-15")).toBe(false);
  });

  it("handles daily and every-N-days custom recurrence", () => {
    const daily = makeTask({ recurrence_type: "daily", start_date: "2026-12-10" });
    expect(doesTaskOccurOnDate(daily, "2026-12-09")).toBe(false);
    expect(doesTaskOccurOnDate(daily, "2026-12-10")).toBe(true);
    expect(doesTaskOccurOnDate(daily, "2026-12-11")).toBe(true);

    const everyTwoDays = makeTask({
      recurrence_type: "custom",
      recurrence_config: { unit: "day", interval: 2 },
      start_date: "2026-12-10",
    });
    expect(doesTaskOccurOnDate(everyTwoDays, "2026-12-10")).toBe(true);
    expect(doesTaskOccurOnDate(everyTwoDays, "2026-12-11")).toBe(false);
    expect(doesTaskOccurOnDate(everyTwoDays, "2026-12-12")).toBe(true);
  });

  it("handles weekday schedules (Mon-Fri and Mon/Wed)", () => {
    // 2026-12-14 is Monday, 16 is Wednesday, 19 is Saturday, 20 is Sunday
    const monFri = makeTask({
      recurrence_type: "weekly",
      recurrence_config: { interval: 1, daysOfWeek: [1, 2, 3, 4, 5] },
      start_date: "2026-12-14",
    });

    expect(doesTaskOccurOnDate(monFri, "2026-12-14")).toBe(true);
    expect(doesTaskOccurOnDate(monFri, "2026-12-18")).toBe(true);
    expect(doesTaskOccurOnDate(monFri, "2026-12-19")).toBe(false);
    expect(doesTaskOccurOnDate(monFri, "2026-12-20")).toBe(false);

    const monWed = makeTask({
      recurrence_type: "custom",
      recurrence_config: { unit: "week", interval: 1, daysOfWeek: [1, 3] },
      start_date: "2026-12-14",
    });
    expect(doesTaskOccurOnDate(monWed, "2026-12-14")).toBe(true);
    expect(doesTaskOccurOnDate(monWed, "2026-12-15")).toBe(false);
    expect(doesTaskOccurOnDate(monWed, "2026-12-16")).toBe(true);
  });

  it("clamps monthly 31st and yearly Feb 29 schedules accurately", () => {
    const monthly31 = makeTask({
      recurrence_type: "monthly",
      start_date: "2026-01-31",
    });
    expect(doesTaskOccurOnDate(monthly31, "2026-02-28")).toBe(true);
    expect(doesTaskOccurOnDate(monthly31, "2026-03-31")).toBe(true);
    expect(doesTaskOccurOnDate(monthly31, "2026-04-30")).toBe(true);

    const leapYearly = makeTask({
      recurrence_type: "yearly",
      start_date: "2024-02-29",
    });
    expect(doesTaskOccurOnDate(leapYearly, "2025-02-28")).toBe(true);
    expect(doesTaskOccurOnDate(leapYearly, "2028-02-29")).toBe(true);
  });

  it("stops generating occurrences after end_date", () => {
    const bounded = makeTask({
      recurrence_type: "daily",
      start_date: "2026-12-10",
      end_date: "2026-12-12",
    });
    expect(doesTaskOccurOnDate(bounded, "2026-12-12")).toBe(true);
    expect(doesTaskOccurOnDate(bounded, "2026-12-13")).toBe(false);
  });

  it("isolates occurrence completion by date without duplicating or breaking future pending dates", () => {
    const task = makeTask({
      id: "task-speak",
      recurrence_type: "daily",
      start_date: "2026-12-14",
    });
    const persisted: TaskOccurrenceRow[] = [
      {
        id: "occ-1",
        user_id: "user-1",
        task_id: "task-speak",
        occurrence_date: "2026-12-14",
        status: "completed",
        completed_at: "2026-12-14T15:00:00Z",
        created_at: "2026-12-14T15:00:00Z",
        updated_at: "2026-12-14T15:00:00Z",
      },
    ];

    const resolved = expandTaskOccurrences(
      [task],
      persisted,
      "2026-12-14",
      "2026-12-16",
    );

    expect(resolved).toHaveLength(3);
    expect(resolved[0].occurrenceDate).toBe("2026-12-14");
    expect(resolved[0].status).toBe("completed");
    expect(resolved[1].occurrenceDate).toBe("2026-12-15");
    expect(resolved[1].status).toBe("pending");
    expect(resolved[2].occurrenceDate).toBe("2026-12-16");
    expect(resolved[2].status).toBe("pending");
  });

  it("preserves historical completed occurrences even when a task is later deactivated", () => {
    const pausedTask = makeTask({
      id: "task-paused",
      is_active: false,
    });
    const persisted: TaskOccurrenceRow[] = [
      {
        id: "occ-past",
        user_id: "user-1",
        task_id: "task-paused",
        occurrence_date: "2026-12-10",
        status: "completed",
        completed_at: "2026-12-10T10:00:00Z",
        created_at: "2026-12-10T10:00:00Z",
        updated_at: "2026-12-10T10:00:00Z",
      },
    ];

    const resolved = expandTaskOccurrences(
      [pausedTask],
      persisted,
      "2026-12-10",
      "2026-12-12",
    );

    expect(resolved).toHaveLength(1);
    expect(resolved[0].occurrenceDate).toBe("2026-12-10");
    expect(resolved[0].status).toBe("completed");
  });

  it("formats readable recurrence labels", () => {
    expect(formatRecurrenceSummary("none")).toBe("One-off");
    expect(formatRecurrenceSummary("daily")).toBe("Daily");
    expect(
      formatRecurrenceSummary("weekly", { daysOfWeek: [1, 2, 3, 4, 5] }),
    ).toBe("Mon – Fri");
    expect(
      formatRecurrenceSummary("custom", { unit: "day", interval: 2 }),
    ).toBe("Every 2 days");
  });
});
