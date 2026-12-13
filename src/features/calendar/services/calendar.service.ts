import type { SupabaseClient } from "@supabase/supabase-js";
import { countStudiedDaysInMonth, getStudiedDatesSet } from "@/lib/metrics/study-activity";
import { expandTaskOccurrences } from "@/lib/recurrence/engine";
import { AppError } from "@/lib/supabase/server";
import type {
  DeckRow,
  FlashcardRow,
  MonthlyGoalRow,
  ReviewLogRow,
  ReviewRating,
  TaskOccurrenceRow,
  TaskRow,
} from "@/types/database";
import type {
  CalendarDayReview,
  CalendarDaySummary,
  CalendarMonthData,
  ResolvedTaskOccurrence,
} from "@/types/domain";
import { getLocalToday, getMonthGridDates } from "@/utils/dates";

export async function getCalendarMonthData(
  supabase: SupabaseClient,
  userId: string,
  year: number,
  month: number,
  timeZone: string,
): Promise<CalendarMonthData> {
  const today = getLocalToday(timeZone);
  const gridCells = getMonthGridDates(year, month);
  const gridStart = gridCells[0].isoDate;
  const gridEnd = gridCells[gridCells.length - 1].isoDate;

  const [tasksRes, occRes, reviewsRes, goalRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("*")
      .eq("user_id", userId)
      .lte("start_date", gridEnd)
      .returns<TaskRow[]>(),
    supabase
      .from("task_occurrences")
      .select("*")
      .eq("user_id", userId)
      .gte("occurrence_date", gridStart)
      .lte("occurrence_date", gridEnd)
      .returns<TaskOccurrenceRow[]>(),
    supabase
      .from("review_logs")
      .select("*")
      .eq("user_id", userId)
      .gte("study_date", gridStart)
      .lte("study_date", gridEnd)
      .order("reviewed_at", { ascending: false })
      .returns<ReviewLogRow[]>(),
    supabase
      .from("monthly_goals")
      .select("target_days")
      .eq("user_id", userId)
      .eq("year", year)
      .eq("month", month)
      .maybeSingle<Pick<MonthlyGoalRow, "target_days">>(),
  ]);

  if (tasksRes.error) {
    throw new AppError(tasksRes.error.message, 500, "CALENDAR_TASKS_FAILED");
  }
  if (occRes.error) {
    throw new AppError(occRes.error.message, 500, "CALENDAR_OCCURRENCES_FAILED");
  }
  if (reviewsRes.error) {
    throw new AppError(reviewsRes.error.message, 500, "CALENDAR_REVIEWS_FAILED");
  }

  const expandedTasks = expandTaskOccurrences(
    tasksRes.data ?? [],
    occRes.data ?? [],
    gridStart,
    gridEnd,
  );

  const reviewRows = reviewsRes.data ?? [];
  const cardIds = Array.from(
    new Set(
      reviewRows
        .map((r) => r.flashcard_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const deckIds = Array.from(
    new Set(
      reviewRows
        .map((r) => r.deck_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const [cardsRes, decksRes] = await Promise.all([
    cardIds.length > 0
      ? supabase
          .from("flashcards")
          .select("id, front_plain")
          .eq("user_id", userId)
          .in("id", cardIds)
          .returns<Pick<FlashcardRow, "id" | "front_plain">[]>()
      : Promise.resolve({
          data: [] as Pick<FlashcardRow, "id" | "front_plain">[],
        }),
    deckIds.length > 0
      ? supabase
          .from("decks")
          .select("id, name")
          .eq("user_id", userId)
          .in("id", deckIds)
          .returns<Pick<DeckRow, "id" | "name">[]>()
      : Promise.resolve({ data: [] as Pick<DeckRow, "id" | "name">[] }),
  ]);

  const cardFrontMap = new Map<string, string>();
  for (const c of cardsRes.data ?? []) {
    cardFrontMap.set(c.id, c.front_plain);
  }
  const deckNameMap = new Map<string, string>();
  for (const d of decksRes.data ?? []) {
    deckNameMap.set(d.id, d.name);
  }

  const tasksByDate = new Map<string, ResolvedTaskOccurrence[]>();
  const completedTaskDates: string[] = [];

  for (const occ of expandedTasks) {
    const list = tasksByDate.get(occ.occurrenceDate) ?? [];
    list.push(occ);
    tasksByDate.set(occ.occurrenceDate, list);
    if (occ.status === "completed") {
      completedTaskDates.push(occ.occurrenceDate);
    }
  }

  const reviewsByDate = new Map<string, CalendarDayReview[]>();
  const reviewDates: string[] = [];

  for (const r of reviewRows) {
    reviewDates.push(r.study_date);
    const list = reviewsByDate.get(r.study_date) ?? [];
    list.push({
      id: r.id,
      flashcardId: r.flashcard_id,
      deckName: r.deck_id ? deckNameMap.get(r.deck_id) ?? null : null,
      frontPlain: r.flashcard_id ? cardFrontMap.get(r.flashcard_id) ?? null : null,
      rating: r.rating,
      reviewedAt: r.reviewed_at,
    });
    reviewsByDate.set(r.study_date, list);
  }

  const studiedSet = getStudiedDatesSet(completedTaskDates, reviewDates);

  const days: CalendarDaySummary[] = gridCells.map((cell) => {
    const dayTasks = tasksByDate.get(cell.isoDate) ?? [];
    const dayReviews = reviewsByDate.get(cell.isoDate) ?? [];
    const completedTasksCount = dayTasks.filter(
      (t) => t.status === "completed",
    ).length;
    const pendingTasksCount = dayTasks.length - completedTasksCount;

    const ratingBreakdown: Record<ReviewRating, number> = {
      again: 0,
      hard: 0,
      good: 0,
      easy: 0,
    };
    for (const rev of dayReviews) {
      ratingBreakdown[rev.rating] += 1;
    }

    return {
      isoDate: cell.isoDate,
      inCurrentMonth: cell.inCurrentMonth,
      isToday: cell.isoDate === today,
      isStudied: studiedSet.has(cell.isoDate),
      completedTasksCount,
      pendingTasksCount,
      scheduledTasksCount: dayTasks.length,
      reviewsCount: dayReviews.length,
      tasks: dayTasks,
      reviews: dayReviews,
      ratingBreakdown,
    };
  });

  return {
    year,
    month,
    today,
    days,
    studiedDaysInMonth: countStudiedDaysInMonth(studiedSet, year, month),
    goalTargetDays: goalRes.data?.target_days ?? null,
  };
}
