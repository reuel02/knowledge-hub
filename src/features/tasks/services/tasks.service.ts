import type { SupabaseClient } from "@supabase/supabase-js";
import { expandTaskOccurrences } from "@/lib/recurrence/engine";
import { AppError } from "@/lib/supabase/server";
import type {
  RecurrenceConfig,
  RecurrenceType,
  TaskOccurrenceRow,
  TaskRow,
} from "@/types/database";
import type { ResolvedTaskOccurrence } from "@/types/domain";

export interface UpsertTaskInput {
  title: string;
  notes?: string | null;
  recurrenceType: RecurrenceType;
  recurrenceConfig: RecurrenceConfig;
  startDate: string;
  endDate?: string | null;
  isActive: boolean;
}

export async function listTaskDefinitions(
  supabase: SupabaseClient,
  userId: string,
): Promise<TaskRow[]> {
  const { data, error } = await supabase
    .from("tasks")
    .select("*")
    .eq("user_id", userId)
    .order("is_active", { ascending: false })
    .order("start_date", { ascending: false })
    .order("created_at", { ascending: false })
    .returns<TaskRow[]>();

  if (error) {
    throw new AppError(error.message, 500, "TASKS_FETCH_FAILED");
  }

  return data ?? [];
}

export async function getTaskOccurrencesForRange(
  supabase: SupabaseClient,
  userId: string,
  rangeStart: string,
  rangeEnd: string,
): Promise<ResolvedTaskOccurrence[]> {
  const [tasksRes, occRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("*")
      .eq("user_id", userId)
      .lte("start_date", rangeEnd)
      .returns<TaskRow[]>(),
    supabase
      .from("task_occurrences")
      .select("*")
      .eq("user_id", userId)
      .gte("occurrence_date", rangeStart)
      .lte("occurrence_date", rangeEnd)
      .returns<TaskOccurrenceRow[]>(),
  ]);

  if (tasksRes.error) {
    throw new AppError(tasksRes.error.message, 500, "TASKS_FETCH_FAILED");
  }
  if (occRes.error) {
    throw new AppError(occRes.error.message, 500, "OCCURRENCES_FETCH_FAILED");
  }

  return expandTaskOccurrences(
    tasksRes.data ?? [],
    occRes.data ?? [],
    rangeStart,
    rangeEnd,
  );
}

export interface TasksWorkspaceData {
  todayOccurrences: ResolvedTaskOccurrence[];
  upcomingOccurrences: ResolvedTaskOccurrence[];
  historyOccurrences: ResolvedTaskOccurrence[];
  definitions: TaskRow[];
}

export async function getTasksWorkspaceData(
  supabase: SupabaseClient,
  userId: string,
  today: string,
  upcomingEnd: string,
  historyStart: string,
): Promise<TasksWorkspaceData> {
  const [tasksRes, occRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("*")
      .eq("user_id", userId)
      .order("is_active", { ascending: false })
      .order("start_date", { ascending: false })
      .order("created_at", { ascending: false })
      .returns<TaskRow[]>(),
    supabase
      .from("task_occurrences")
      .select("*")
      .eq("user_id", userId)
      .gte("occurrence_date", historyStart)
      .lte("occurrence_date", upcomingEnd)
      .returns<TaskOccurrenceRow[]>(),
  ]);

  if (tasksRes.error) {
    throw new AppError(tasksRes.error.message, 500, "TASKS_FETCH_FAILED");
  }
  if (occRes.error) {
    throw new AppError(occRes.error.message, 500, "OCCURRENCES_FETCH_FAILED");
  }

  const definitions = tasksRes.data ?? [];
  const occRows = occRes.data ?? [];

  const todayTasks = definitions.filter((t) => t.start_date <= today);
  const upcomingTasks = definitions.filter((t) => t.start_date <= upcomingEnd);

  const todayOccRows = occRows.filter((o) => o.occurrence_date === today);
  const upcomingOccRows = occRows.filter(
    (o) => o.occurrence_date >= today && o.occurrence_date <= upcomingEnd,
  );
  const historyOccRows = occRows.filter(
    (o) => o.occurrence_date >= historyStart && o.occurrence_date <= today,
  );

  return {
    todayOccurrences: expandTaskOccurrences(
      todayTasks,
      todayOccRows,
      today,
      today,
    ),
    upcomingOccurrences: expandTaskOccurrences(
      upcomingTasks,
      upcomingOccRows,
      today,
      upcomingEnd,
    ),
    historyOccurrences: expandTaskOccurrences(
      todayTasks,
      historyOccRows,
      historyStart,
      today,
    ),
    definitions,
  };
}

export async function createTask(
  supabase: SupabaseClient,
  userId: string,
  input: UpsertTaskInput,
): Promise<TaskRow> {
  const { data, error } = await supabase
    .from("tasks")
    .insert({
      user_id: userId,
      title: input.title.trim(),
      notes: input.notes?.trim() || null,
      recurrence_type: input.recurrenceType,
      recurrence_config:
        input.recurrenceType === "none" ? {} : input.recurrenceConfig,
      start_date: input.startDate,
      end_date:
        input.recurrenceType === "none" ? null : input.endDate || null,
      is_active: input.isActive,
    })
    .select("*")
    .single<TaskRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? "Failed to create task.",
      500,
      "TASK_CREATE_FAILED",
    );
  }

  return data;
}

export async function updateTask(
  supabase: SupabaseClient,
  userId: string,
  taskId: string,
  input: Partial<UpsertTaskInput>,
): Promise<TaskRow> {
  const updates: Record<string, unknown> = {};
  if (input.title !== undefined) updates.title = input.title.trim();
  if (input.notes !== undefined) updates.notes = input.notes?.trim() || null;
  if (input.recurrenceType !== undefined) {
    updates.recurrence_type = input.recurrenceType;
    if (input.recurrenceType === "none") {
      updates.recurrence_config = {};
      updates.end_date = null;
    }
  }
  if (input.recurrenceConfig !== undefined && input.recurrenceType !== "none") {
    updates.recurrence_config = input.recurrenceConfig;
  }
  if (input.startDate !== undefined) updates.start_date = input.startDate;
  if (input.endDate !== undefined && input.recurrenceType !== "none") {
    updates.end_date = input.endDate || null;
  }
  if (input.isActive !== undefined) updates.is_active = input.isActive;

  const { data, error } = await supabase
    .from("tasks")
    .update(updates)
    .eq("id", taskId)
    .eq("user_id", userId)
    .select("*")
    .single<TaskRow>();

  if (error || !data) {
    if (error?.code === "PGRST116") {
      throw new AppError("Task not found.", 404, "TASK_NOT_FOUND");
    }
    throw new AppError(
      error?.message ?? "Failed to update task.",
      500,
      "TASK_UPDATE_FAILED",
    );
  }

  return data;
}

export async function deleteTask(
  supabase: SupabaseClient,
  userId: string,
  taskId: string,
): Promise<void> {
  const { error } = await supabase
    .from("tasks")
    .delete()
    .eq("id", taskId)
    .eq("user_id", userId);

  if (error) {
    throw new AppError(error.message, 500, "TASK_DELETE_FAILED");
  }
}

export async function toggleTaskOccurrence(
  supabase: SupabaseClient,
  userId: string,
  taskId: string,
  occurrenceDate: string,
  completed: boolean,
): Promise<TaskOccurrenceRow> {
  const { data: task, error: taskError } = await supabase
    .from("tasks")
    .select("id")
    .eq("id", taskId)
    .eq("user_id", userId)
    .single<{ id: string }>();

  if (taskError || !task) {
    throw new AppError("Task not found.", 404, "TASK_NOT_FOUND");
  }

  const { data, error } = await supabase
    .from("task_occurrences")
    .upsert(
      {
        user_id: userId,
        task_id: taskId,
        occurrence_date: occurrenceDate,
        status: completed ? "completed" : "pending",
        completed_at: completed ? new Date().toISOString() : null,
      },
      { onConflict: "task_id,occurrence_date" },
    )
    .select("*")
    .single<TaskOccurrenceRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? "Failed to update task completion.",
      500,
      "OCCURRENCE_TOGGLE_FAILED",
    );
  }

  return data;
}
