import type {
  RecurrenceConfig,
  RecurrenceType,
  TaskOccurrenceRow,
  TaskRow,
} from "@/types/database";
import type { ResolvedTaskOccurrence } from "@/types/domain";
import {
  addDaysToISODate,
  diffISODates,
  getDayOfWeek,
  getDaysInMonth,
  parseISODateParts,
} from "@/utils/dates";

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function getEffectiveUnitAndInterval(
  type: RecurrenceType,
  config: RecurrenceConfig,
): {
  unit: "none" | "day" | "week" | "month" | "year";
  interval: number;
  daysOfWeek: number[] | null;
} {
  const interval =
    typeof config.interval === "number" &&
    Number.isInteger(config.interval) &&
    config.interval >= 1
      ? config.interval
      : 1;

  const cleanDays =
    Array.isArray(config.daysOfWeek) && config.daysOfWeek.length > 0
      ? Array.from(
          new Set(
            config.daysOfWeek.filter(
              (d) => Number.isInteger(d) && d >= 0 && d <= 6,
            ),
          ),
        ).sort((a, b) => a - b)
      : null;

  switch (type) {
    case "none":
      return { unit: "none", interval: 1, daysOfWeek: null };
    case "daily":
      return { unit: "day", interval, daysOfWeek: null };
    case "weekly":
      return { unit: "week", interval, daysOfWeek: cleanDays };
    case "monthly":
      return { unit: "month", interval, daysOfWeek: null };
    case "yearly":
      return { unit: "year", interval, daysOfWeek: null };
    case "custom":
      return {
        unit: config.unit ?? (cleanDays ? "week" : "day"),
        interval,
        daysOfWeek: cleanDays,
      };
  }
}

export function doesTaskOccurOnDate(
  task: Pick<
    TaskRow,
    "recurrence_type" | "recurrence_config" | "start_date" | "end_date" | "is_active"
  >,
  isoDate: string,
): boolean {
  if (!task.is_active) return false;
  if (isoDate < task.start_date) return false;
  if (task.end_date && isoDate > task.end_date) return false;

  const { unit, interval, daysOfWeek } = getEffectiveUnitAndInterval(
    task.recurrence_type,
    task.recurrence_config ?? {},
  );

  if (unit === "none") {
    return isoDate === task.start_date;
  }

  if (unit === "day") {
    const diffDays = diffISODates(isoDate, task.start_date);
    return diffDays >= 0 && diffDays % interval === 0;
  }

  if (unit === "week") {
    const startDow = getDayOfWeek(task.start_date);
    const activeDays =
      daysOfWeek && daysOfWeek.length > 0 ? daysOfWeek : [startDow];
    const targetDow = getDayOfWeek(isoDate);
    if (!activeDays.includes(targetDow)) {
      return false;
    }

    // Anchor week index to the Sunday of start_date's week so any selected
    // weekday inside the starting week (after start_date) belongs to week 0.
    const startWeekSunday = addDaysToISODate(task.start_date, -startDow);
    const targetWeekSunday = addDaysToISODate(isoDate, -targetDow);
    const weekDiff = Math.round(
      diffISODates(targetWeekSunday, startWeekSunday) / 7,
    );
    return weekDiff >= 0 && weekDiff % interval === 0;
  }

  const startParts = parseISODateParts(task.start_date);
  const targetParts = parseISODateParts(isoDate);

  if (unit === "month") {
    const monthDiff =
      (targetParts.year - startParts.year) * 12 +
      (targetParts.month - startParts.month);
    if (monthDiff < 0 || monthDiff % interval !== 0) {
      return false;
    }
    const clampedDay = Math.min(
      startParts.day,
      getDaysInMonth(targetParts.year, targetParts.month),
    );
    return targetParts.day === clampedDay;
  }

  if (unit === "year") {
    const yearDiff = targetParts.year - startParts.year;
    if (yearDiff < 0 || yearDiff % interval !== 0) {
      return false;
    }
    if (targetParts.month !== startParts.month) {
      return false;
    }
    const clampedDay = Math.min(
      startParts.day,
      getDaysInMonth(targetParts.year, targetParts.month),
    );
    return targetParts.day === clampedDay;
  }

  return false;
}

export function formatRecurrenceSummary(
  type: RecurrenceType,
  config: RecurrenceConfig = {},
): string {
  const { unit, interval, daysOfWeek } = getEffectiveUnitAndInterval(
    type,
    config,
  );

  if (unit === "none") return "One-off";

  if (unit === "day") {
    return interval === 1 ? "Daily" : `Every ${interval} days`;
  }

  if (unit === "week") {
    if (daysOfWeek && daysOfWeek.length > 0) {
      const isWeekdays =
        daysOfWeek.length === 5 &&
        daysOfWeek.every((d, idx) => d === idx + 1);
      if (isWeekdays && interval === 1) {
        return "Mon – Fri";
      }
      if (daysOfWeek.length === 7 && interval === 1) {
        return "Every day";
      }
      const names = daysOfWeek.map((d) => WEEKDAY_SHORT[d]).join(", ");
      return interval === 1
        ? `Weekly (${names})`
        : `Every ${interval} weeks (${names})`;
    }
    return interval === 1 ? "Weekly" : `Every ${interval} weeks`;
  }

  if (unit === "month") {
    return interval === 1 ? "Monthly" : `Every ${interval} months`;
  }

  return interval === 1 ? "Yearly" : `Every ${interval} years`;
}

/**
 * Resolves deduplicated task occurrences strictly within [rangeStart, rangeEnd]
 * by combining active recurrence schedules with persisted occurrence overrides.
 * Preserves historical persisted records even if a task was later paused or modified.
 */
export function expandTaskOccurrences(
  tasks: TaskRow[],
  persistedOccurrences: TaskOccurrenceRow[],
  rangeStart: string,
  rangeEnd: string,
): ResolvedTaskOccurrence[] {
  if (rangeStart > rangeEnd) {
    return [];
  }

  const taskById = new Map<string, TaskRow>();
  for (const task of tasks) {
    taskById.set(task.id, task);
  }

  const persistedMap = new Map<string, TaskOccurrenceRow>();
  for (const occ of persistedOccurrences) {
    if (occ.occurrence_date >= rangeStart && occ.occurrence_date <= rangeEnd) {
      persistedMap.set(`${occ.task_id}:${occ.occurrence_date}`, occ);
    }
  }

  const resultsByKey = new Map<string, ResolvedTaskOccurrence>();
  const totalDays = diffISODates(rangeEnd, rangeStart);

  // 1. Expand active tasks across the requested window
  for (const task of tasks) {
    if (!task.is_active) continue;

    for (let offset = 0; offset <= totalDays; offset++) {
      const isoDate = addDaysToISODate(rangeStart, offset);
      if (!doesTaskOccurOnDate(task, isoDate)) continue;

      const key = `${task.id}:${isoDate}`;
      const persisted = persistedMap.get(key);

      resultsByKey.set(key, {
        taskId: task.id,
        occurrenceId: persisted?.id ?? null,
        title: task.title,
        notes: task.notes,
        recurrenceType: task.recurrence_type,
        recurrenceConfig: task.recurrence_config ?? {},
        recurrenceSummary: formatRecurrenceSummary(
          task.recurrence_type,
          task.recurrence_config ?? {},
        ),
        occurrenceDate: isoDate,
        status: persisted?.status ?? "pending",
        completedAt: persisted?.completed_at ?? null,
        isActive: task.is_active,
        startDate: task.start_date,
        endDate: task.end_date,
      });
    }
  }

  // 2. Include persisted occurrences whose tasks are inactive or edited out of schedule
  //    so completed/historical records are never lost.
  for (const [key, persisted] of persistedMap.entries()) {
    if (resultsByKey.has(key)) continue;
    const task = taskById.get(persisted.task_id);
    if (!task) continue;
    // Skip uncompleted rows if task was deactivated; keep completed history always
    if (!task.is_active && persisted.status !== "completed") continue;

    resultsByKey.set(key, {
      taskId: task.id,
      occurrenceId: persisted.id,
      title: task.title,
      notes: task.notes,
      recurrenceType: task.recurrence_type,
      recurrenceConfig: task.recurrence_config ?? {},
      recurrenceSummary: formatRecurrenceSummary(
        task.recurrence_type,
        task.recurrence_config ?? {},
      ),
      occurrenceDate: persisted.occurrence_date,
      status: persisted.status,
      completedAt: persisted.completed_at,
      isActive: task.is_active,
      startDate: task.start_date,
      endDate: task.end_date,
    });
  }

  return Array.from(resultsByKey.values()).sort((a, b) => {
    if (a.occurrenceDate !== b.occurrenceDate) {
      return a.occurrenceDate.localeCompare(b.occurrenceDate);
    }
    if (a.status !== b.status) {
      return a.status === "pending" ? -1 : 1;
    }
    return a.title.localeCompare(b.title);
  });
}
