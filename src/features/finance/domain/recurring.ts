import { getDaysInMonth, parseISODateParts, getDayOfWeek, addDaysToISODate, diffISODates } from "@/utils/dates";
import { getClampedDateInMonth, getMonthKeyBounds, parseMonthKey } from "./dates";
import type { FinanceRecurringRuleRow } from "./types";

export interface PlannedRecurringOccurrence {
  recurringRuleId: string;
  occurrenceDate: string;
  competenceMonth: string;
  periodKey: string;
}

/**
 * Generates idempotent occurrence definitions strictly inside `monthKey`
 * for an active recurring rule. Never creates unbounded rows and clamps
 * day 29/30/31 cleanly in shorter months (e.g. Feb 28/29).
 */
export function computeRecurringOccurrencesForMonth(
  rule: Pick<
    FinanceRecurringRuleRow,
    "id" | "frequency" | "day_of_month" | "start_date" | "end_date" | "is_active"
  >,
  monthKey: string,
): PlannedRecurringOccurrence[] {
  if (!rule.is_active) return [];

  const { startDate: monthStart, endDate: monthEnd, daysInMonth } =
    getMonthKeyBounds(monthKey);

  if (rule.start_date > monthEnd) return [];
  if (rule.end_date && rule.end_date < monthStart) return [];

  const startParts = parseISODateParts(rule.start_date);
  const { year: targetYear, month: targetMonth } = parseMonthKey(monthKey);
  const preferredDay = rule.day_of_month ?? startParts.day;

  if (rule.frequency === "one_off") {
    if (rule.start_date >= monthStart && rule.start_date <= monthEnd) {
      return [
        {
          recurringRuleId: rule.id,
          occurrenceDate: rule.start_date,
          competenceMonth: monthKey,
          periodKey: rule.start_date,
        },
      ];
    }
    return [];
  }

  if (rule.frequency === "monthly") {
    const occurrenceDate = getClampedDateInMonth(monthKey, preferredDay);
    if (occurrenceDate < rule.start_date) return [];
    if (rule.end_date && occurrenceDate > rule.end_date) return [];
    return [
      {
        recurringRuleId: rule.id,
        occurrenceDate,
        competenceMonth: monthKey,
        periodKey: monthKey,
      },
    ];
  }

  if (rule.frequency === "yearly") {
    if (targetMonth !== startParts.month) return [];
    if (targetYear < startParts.year) return [];
    const occurrenceDate = getClampedDateInMonth(monthKey, preferredDay);
    if (occurrenceDate < rule.start_date) return [];
    if (rule.end_date && occurrenceDate > rule.end_date) return [];
    return [
      {
        recurringRuleId: rule.id,
        occurrenceDate,
        competenceMonth: monthKey,
        periodKey: `${targetYear}`,
      },
    ];
  }

  // Weekly: occurs every 7 days anchored on start_date's weekday
  const targetDow = getDayOfWeek(rule.start_date);
  const occurrences: PlannedRecurringOccurrence[] = [];

  for (let d = 1; d <= daysInMonth; d++) {
    const isoDate = getClampedDateInMonth(monthKey, Math.min(d, getDaysInMonth(targetYear, targetMonth)));
    if (isoDate < rule.start_date) continue;
    if (rule.end_date && isoDate > rule.end_date) continue;
    if (getDayOfWeek(isoDate) !== targetDow) continue;

    const diffDays = diffISODates(isoDate, rule.start_date);
    if (diffDays >= 0 && diffDays % 7 === 0) {
      occurrences.push({
        recurringRuleId: rule.id,
        occurrenceDate: isoDate,
        competenceMonth: monthKey,
        periodKey: isoDate,
      });
    }
  }

  // Fallback check via addDaysToISODate unused warning prevention not needed since imported cleanly
  void addDaysToISODate;
  return occurrences;
}
