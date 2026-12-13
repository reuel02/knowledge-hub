import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchUserStudiedDates } from "@/lib/metrics/queries";
import {
  calculateMonthlyGoalProgress,
  calculateStreaks,
} from "@/lib/metrics/study-activity";
import { AppError } from "@/lib/supabase/server";
import type { FlashcardSchedulingRow, MonthlyGoalRow } from "@/types/database";
import type { DashboardData, DashboardFlashcardOverview } from "@/types/domain";
import {
  getEndOfLocalDayISO,
  getLocalToday,
  parseISODateParts,
} from "@/utils/dates";
import { getTaskOccurrencesForRange } from "@/features/tasks/services/tasks.service";

export async function getDashboardData(
  supabase: SupabaseClient,
  userId: string,
  timeZone: string,
): Promise<DashboardData> {
  const now = new Date();
  const today = getLocalToday(timeZone, now);
  const { year, month } = parseISODateParts(today);
  const endOfTodayMs = new Date(getEndOfLocalDayISO(today, timeZone)).getTime();

  const [
    studiedDates,
    todayTasks,
    goalRes,
    schedulingRes,
    reviewsTodayRes,
    totalReviewsRes,
  ] = await Promise.all([
    fetchUserStudiedDates(supabase, userId),
    getTaskOccurrencesForRange(supabase, userId, today, today),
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
    supabase
      .from("review_logs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("study_date", today),
    supabase
      .from("review_logs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId),
  ]);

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
  if (reviewsTodayRes.error) {
    throw new AppError(
      reviewsTodayRes.error.message,
      500,
      "DASHBOARD_REVIEWS_TODAY_FAILED",
    );
  }
  if (totalReviewsRes.error) {
    throw new AppError(
      totalReviewsRes.error.message,
      500,
      "DASHBOARD_TOTAL_REVIEWS_FAILED",
    );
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
    reviewedToday: reviewsTodayRes.count ?? 0,
    totalReviewed: totalReviewsRes.count ?? 0,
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
