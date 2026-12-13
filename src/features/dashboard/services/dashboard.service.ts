import type { SupabaseClient } from "@supabase/supabase-js";
import {
  calculateMonthlyGoalProgress,
  calculateStreaks,
  getStudiedDatesSet,
} from "@/lib/metrics/study-activity";
import { expandTaskOccurrences } from "@/lib/recurrence/engine";
import { AppError } from "@/lib/supabase/server";
import type {
  FlashcardSchedulingRow,
  MonthlyGoalRow,
  TaskOccurrenceRow,
  TaskRow,
} from "@/types/database";
import type { DashboardData, DashboardFlashcardOverview } from "@/types/domain";
import {
  getEndOfLocalDayISO,
  getLocalToday,
  parseISODateParts,
} from "@/utils/dates";

export async function getDashboardData(
  supabase: SupabaseClient,
  userId: string,
  timeZone: string,
): Promise<DashboardData> {
  const now = new Date();
  const today = getLocalToday(timeZone, now);
  const { year, month } = parseISODateParts(today);
  const endOfTodayMs = new Date(getEndOfLocalDayISO(today, timeZone)).getTime();

  const [tasksRes, occRes, reviewsRes, goalRes, schedulingRes] =
    await Promise.all([
      supabase
        .from("tasks")
        .select("*")
        .eq("user_id", userId)
        .lte("start_date", today)
        .returns<TaskRow[]>(),
      supabase
        .from("task_occurrences")
        .select("*")
        .eq("user_id", userId)
        .or(`status.eq.completed,occurrence_date.eq.${today}`)
        .returns<TaskOccurrenceRow[]>(),
      supabase
        .from("review_logs")
        .select("study_date", { count: "exact" })
        .eq("user_id", userId)
        .returns<{ study_date: string }[]>(),
      supabase
        .from("monthly_goals")
        .select("id, target_days")
        .eq("user_id", userId)
        .eq("year", year)
        .eq("month", month)
        .maybeSingle<Pick<MonthlyGoalRow, "id" | "target_days">>(),
      supabase
        .from("flashcard_scheduling")
        .select("state, due")
        .eq("user_id", userId)
        .returns<Pick<FlashcardSchedulingRow, "state" | "due">[]>(),
    ]);

  if (tasksRes.error) {
    throw new AppError(tasksRes.error.message, 500, "TASKS_FETCH_FAILED");
  }
  if (occRes.error) {
    throw new AppError(occRes.error.message, 500, "OCCURRENCES_FETCH_FAILED");
  }
  if (reviewsRes.error) {
    throw new AppError(
      reviewsRes.error.message,
      500,
      "STUDY_ACTIVITY_REVIEWS_FAILED",
    );
  }
  if (goalRes.error) {
    throw new AppError(goalRes.error.message, 500, "DASHBOARD_GOAL_FAILED");
  }
  if (schedulingRes.error) {
    throw new AppError(
      schedulingRes.error.message,
      500,
      "DASHBOARD_CARDS_FAILED",
    );
  }

  const occRows = occRes.data ?? [];
  const completedTaskDates: string[] = [];
  const todayOccRows: TaskOccurrenceRow[] = [];

  for (const occ of occRows) {
    if (occ.status === "completed") {
      completedTaskDates.push(occ.occurrence_date);
    }
    if (occ.occurrence_date === today) {
      todayOccRows.push(occ);
    }
  }

  const todayTasks = expandTaskOccurrences(
    tasksRes.data ?? [],
    todayOccRows,
    today,
    today,
  );

  const reviewRows = reviewsRes.data ?? [];
  const studiedDates = getStudiedDatesSet(
    completedTaskDates,
    reviewRows.map((r) => r.study_date),
  );

  const totalReviewed = reviewsRes.count ?? reviewRows.length;
  let reviewedToday = 0;

  if (totalReviewed <= reviewRows.length) {
    for (const r of reviewRows) {
      if (r.study_date === today) {
        reviewedToday += 1;
      }
    }
  } else {
    const reviewsTodayRes = await supabase
      .from("review_logs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("study_date", today);

    if (reviewsTodayRes.error) {
      throw new AppError(
        reviewsTodayRes.error.message,
        500,
        "DASHBOARD_REVIEWS_TODAY_FAILED",
      );
    }
    reviewedToday = reviewsTodayRes.count ?? 0;
  }

  const monthlyGoal = calculateMonthlyGoalProgress({
    studiedDates,
    year,
    month,
    targetDays: goalRes.data?.target_days ?? null,
    today,
    goalId: goalRes.data?.id ?? null,
  });

  const streak = calculateStreaks(studiedDates, today);

  const tasksCompletedToday = todayTasks.filter(
    (t) => t.status === "completed",
  ).length;
  const tasksPendingToday = todayTasks.length - tasksCompletedToday;

  const schedRows = schedulingRes.data ?? [];
  let newCards = 0;
  let learningCards = 0;
  let reviewCards = 0;
  let dueToday = 0;

  for (const row of schedRows) {
    if (row.state === "new") {
      newCards += 1;
      dueToday += 1;
    } else {
      if (row.state === "learning" || row.state === "relearning") {
        learningCards += 1;
      } else if (row.state === "review") {
        reviewCards += 1;
      }
      if (new Date(row.due).getTime() <= endOfTodayMs) {
        dueToday += 1;
      }
    }
  }

  const flashcards: DashboardFlashcardOverview = {
    newCards,
    learningCards,
    reviewCards,
    dueToday,
    reviewedToday,
    totalReviewed,
  };

  return {
    today,
    timezone: timeZone,
    monthlyGoal,
    streak,
    todayTasks,
    tasksCompletedToday,
    tasksPendingToday,
    flashcards,
  };
}
