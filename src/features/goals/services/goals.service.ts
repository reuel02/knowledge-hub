import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchUserStudiedDates } from "@/lib/metrics/queries";
import {
  calculateMonthlyGoalProgress,
  calculateStreaks,
} from "@/lib/metrics/study-activity";
import { AppError } from "@/lib/supabase/server";
import type { MonthlyGoalRow } from "@/types/database";
import type { MonthlyGoalProgress, StreakSummary } from "@/types/domain";
import {
  getDaysInMonth,
  getLocalToday,
  parseISODateParts,
} from "@/utils/dates";

export interface GoalsOverviewData {
  today: string;
  currentMonthGoal: MonthlyGoalProgress;
  history: MonthlyGoalProgress[];
  streak: StreakSummary;
}

export async function getGoalsOverview(
  supabase: SupabaseClient,
  userId: string,
  timeZone: string,
): Promise<GoalsOverviewData> {
  const today = getLocalToday(timeZone);
  const { year: currentYear, month: currentMonth } = parseISODateParts(today);

  const [goalsRes, studiedDates] = await Promise.all([
    supabase
      .from("monthly_goals")
      .select("*")
      .eq("user_id", userId)
      .order("year", { ascending: false })
      .order("month", { ascending: false })
      .returns<MonthlyGoalRow[]>(),
    fetchUserStudiedDates(supabase, userId),
  ]);

  if (goalsRes.error) {
    throw new AppError(goalsRes.error.message, 500, "GOALS_FETCH_FAILED");
  }

  const goals = goalsRes.data ?? [];
  const currentRow = goals.find(
    (g) => g.year === currentYear && g.month === currentMonth,
  );

  const currentMonthGoal = calculateMonthlyGoalProgress({
    studiedDates,
    year: currentYear,
    month: currentMonth,
    targetDays: currentRow?.target_days ?? null,
    today,
    goalId: currentRow?.id ?? null,
  });

  const history = goals.map((row) =>
    calculateMonthlyGoalProgress({
      studiedDates,
      year: row.year,
      month: row.month,
      targetDays: row.target_days,
      today,
      goalId: row.id,
    }),
  );

  const streak = calculateStreaks(studiedDates, today);

  return {
    today,
    currentMonthGoal,
    history,
    streak,
  };
}

export async function upsertMonthlyGoal(
  supabase: SupabaseClient,
  userId: string,
  input: { year: number; month: number; targetDays: number },
): Promise<MonthlyGoalRow> {
  const maxDays = getDaysInMonth(input.year, input.month);
  if (input.targetDays < 1 || input.targetDays > maxDays) {
    throw new AppError(
      `Target days must be between 1 and ${maxDays} for that month.`,
      400,
      "INVALID_GOAL_DAYS",
    );
  }

  const { data, error } = await supabase
    .from("monthly_goals")
    .upsert(
      {
        user_id: userId,
        year: input.year,
        month: input.month,
        target_days: input.targetDays,
      },
      { onConflict: "user_id,year,month" },
    )
    .select("*")
    .single<MonthlyGoalRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? "Failed to save monthly goal.",
      500,
      "GOAL_UPSERT_FAILED",
    );
  }

  return data;
}

export async function updateMonthlyGoalById(
  supabase: SupabaseClient,
  userId: string,
  goalId: string,
  targetDays: number,
): Promise<MonthlyGoalRow> {
  const { data: existing, error: fetchError } = await supabase
    .from("monthly_goals")
    .select("*")
    .eq("id", goalId)
    .eq("user_id", userId)
    .single<MonthlyGoalRow>();

  if (fetchError || !existing) {
    throw new AppError("Monthly goal not found.", 404, "GOAL_NOT_FOUND");
  }

  const maxDays = getDaysInMonth(existing.year, existing.month);
  if (targetDays < 1 || targetDays > maxDays) {
    throw new AppError(
      `Target days must be between 1 and ${maxDays} for ${existing.year}-${String(existing.month).padStart(2, "0")}.`,
      400,
      "INVALID_GOAL_DAYS",
    );
  }

  const { data, error } = await supabase
    .from("monthly_goals")
    .update({ target_days: targetDays })
    .eq("id", goalId)
    .eq("user_id", userId)
    .select("*")
    .single<MonthlyGoalRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? "Failed to update monthly goal.",
      500,
      "GOAL_UPDATE_FAILED",
    );
  }

  return data;
}

export async function deleteMonthlyGoal(
  supabase: SupabaseClient,
  userId: string,
  goalId: string,
): Promise<void> {
  const { error } = await supabase
    .from("monthly_goals")
    .delete()
    .eq("id", goalId)
    .eq("user_id", userId);

  if (error) {
    throw new AppError(error.message, 500, "GOAL_DELETE_FAILED");
  }
}
