import type { MonthlyGoalProgress, StreakSummary } from "@/types/domain";
import {
  addDaysToISODate,
  diffISODates,
  formatISODateParts,
  getDayOfWeek,
  getDaysInMonth,
  getMonthDateRange,
  parseISODateParts,
} from "@/utils/dates";

const SHORT_WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

/**
 * Centralized attribution rule:
 * A calendar date counts as studied (at most once per date) if and only if
 * the user recorded at least one valid study activity on that date:
 * - at least one completed task occurrence, OR
 * - at least one flashcard review log.
 * Simple logins, task creations, or card creations do NOT count.
 */
export function getStudiedDatesSet(
  completedTaskDates: Iterable<string>,
  reviewLogDates: Iterable<string>,
): Set<string> {
  const studied = new Set<string>();
  for (const d of completedTaskDates) {
    if (d) studied.add(d);
  }
  for (const d of reviewLogDates) {
    if (d) studied.add(d);
  }
  return studied;
}

export function getContextualMotivationMessage(params: {
  currentStreak: number;
  longestStreak: number;
  studiedToday: boolean;
}): string {
  const { currentStreak, longestStreak, studiedToday } = params;

  if (studiedToday) {
    if (currentStreak === 1) {
      return "Today's study session is logged. Momentum starts with one focused day.";
    }
    if (currentStreak >= longestStreak && currentStreak >= 5) {
      return `${currentStreak} consecutive days — matching your personal best.`;
    }
    return `${currentStreak} consecutive days logged, including today.`;
  }

  if (currentStreak > 0) {
    return `You have a ${currentStreak}-day streak active. Complete a task or review cards today to extend it.`;
  }

  if (longestStreak > 0) {
    return `Personal best stands at ${longestStreak} days. One completed task or review starts a new streak.`;
  }

  return "Complete a study task or review flashcards to begin your study streak.";
}

export function calculateStreaks(
  studiedDates: Set<string>,
  today: string,
): StreakSummary {
  // Ignore any accidental future-dated entries relative to `today` for streak continuity
  const validDates = Array.from(studiedDates)
    .filter((d) => d <= today)
    .sort();

  const studiedToday = studiedDates.has(today);

  // Current streak counts backwards from today if studied today, or from yesterday
  // if the user hasn't studied yet today (streak stays alive until today ends).
  let currentStreak = 0;
  let cursor = studiedToday ? today : addDaysToISODate(today, -1);
  while (studiedDates.has(cursor)) {
    currentStreak += 1;
    cursor = addDaysToISODate(cursor, -1);
  }

  // Longest streak scans all sorted historical dates
  let longestStreak = 0;
  let run = 0;
  let previousDate: string | null = null;
  for (const dateISO of validDates) {
    if (previousDate && diffISODates(dateISO, previousDate) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) {
      longestStreak = run;
    }
    previousDate = dateISO;
  }

  const last7Days: StreakSummary["last7Days"] = [];
  for (let offset = -6; offset <= 0; offset++) {
    const isoDate = addDaysToISODate(today, offset);
    const dow = getDayOfWeek(isoDate);
    last7Days.push({
      isoDate,
      label: SHORT_WEEKDAYS[dow],
      studied: studiedDates.has(isoDate),
      isToday: isoDate === today,
    });
  }

  return {
    currentStreak,
    longestStreak,
    studiedToday,
    motivationMessage: getContextualMotivationMessage({
      currentStreak,
      longestStreak,
      studiedToday,
    }),
    last7Days,
  };
}

export function countStudiedDaysInMonth(
  studiedDates: Set<string>,
  year: number,
  month: number,
): number {
  const { startDate, endDate } = getMonthDateRange(year, month);
  let count = 0;
  for (const dateISO of studiedDates) {
    if (dateISO >= startDate && dateISO <= endDate) {
      count += 1;
    }
  }
  return count;
}

export function calculateMonthlyGoalProgress(params: {
  studiedDates: Set<string>;
  year: number;
  month: number;
  targetDays: number | null;
  today: string;
  goalId?: string | null;
}): MonthlyGoalProgress {
  const {
    studiedDates,
    year,
    month,
    targetDays,
    today,
    goalId = null,
  } = params;

  const daysInMonth = getDaysInMonth(year, month);
  const studiedDays = countStudiedDaysInMonth(studiedDates, year, month);

  if (targetDays === null) {
    return {
      id: goalId,
      year,
      month,
      targetDays: null,
      studiedDays,
      remainingDays: 0,
      percentage: 0,
      daysInMonth,
      status: "unset",
    };
  }

  const clampedTarget = Math.max(1, Math.min(targetDays, daysInMonth));
  const remainingDays = Math.max(0, clampedTarget - studiedDays);
  const percentage = Math.min(
    100,
    Math.round((studiedDays / clampedTarget) * 100),
  );

  const todayParts = parseISODateParts(today);
  const todayMonthKey = formatISODateParts(todayParts.year, todayParts.month, 1);
  const goalMonthKey = formatISODateParts(year, month, 1);

  let status: MonthlyGoalProgress["status"];
  if (studiedDays >= clampedTarget) {
    status = "completed";
  } else if (goalMonthKey < todayMonthKey) {
    status = "not_completed";
  } else {
    status = "in_progress";
  }

  return {
    id: goalId,
    year,
    month,
    targetDays: clampedTarget,
    studiedDays,
    remainingDays,
    percentage,
    daysInMonth,
    status,
  };
}
