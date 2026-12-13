import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/supabase/server";
import { getStudiedDatesSet } from "./study-activity";

export async function fetchUserStudiedDates(
  supabase: SupabaseClient,
  userId: string,
): Promise<Set<string>> {
  const [tasksRes, reviewsRes] = await Promise.all([
    supabase
      .from("task_occurrences")
      .select("occurrence_date")
      .eq("user_id", userId)
      .eq("status", "completed")
      .returns<{ occurrence_date: string }[]>(),
    supabase
      .from("review_logs")
      .select("study_date")
      .eq("user_id", userId)
      .returns<{ study_date: string }[]>(),
  ]);

  if (tasksRes.error) {
    throw new AppError(
      tasksRes.error.message,
      500,
      "STUDY_ACTIVITY_TASKS_FAILED",
    );
  }
  if (reviewsRes.error) {
    throw new AppError(
      reviewsRes.error.message,
      500,
      "STUDY_ACTIVITY_REVIEWS_FAILED",
    );
  }

  return getStudiedDatesSet(
    (tasksRes.data ?? []).map((r) => r.occurrence_date),
    (reviewsRes.data ?? []).map((r) => r.study_date),
  );
}
