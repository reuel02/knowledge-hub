import {
  formatISODateParts,
  getDaysInMonth,
  getLocalToday,
  isValidTimeZone,
  parseISODateParts,
} from "@/utils/dates";
import { DEFAULT_FINANCE_LOCALE } from "./money";

const MONTH_KEY_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function isValidMonthKey(monthKey: string): boolean {
  return MONTH_KEY_PATTERN.test(monthKey);
}

export function parseMonthKey(monthKey: string): {
  year: number;
  month: number;
} {
  const match = MONTH_KEY_PATTERN.exec(monthKey);
  if (!match) {
    throw new Error(`Invalid month key: "${monthKey}" (expected YYYY-MM).`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
  };
}

export function formatMonthKey(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

export function getMonthKeyFromISODate(isoDate: string): string {
  const { year, month } = parseISODateParts(isoDate);
  return formatMonthKey(year, month);
}

export function addMonthsToMonthKey(
  monthKey: string,
  deltaMonths: number,
): string {
  const { year, month } = parseMonthKey(monthKey);
  const totalMonths = year * 12 + (month - 1) + deltaMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (((totalMonths % 12) + 12) % 12) + 1;
  return formatMonthKey(targetYear, targetMonth);
}

export function getMonthKeyBounds(monthKey: string): {
  startDate: string;
  endDate: string;
  daysInMonth: number;
} {
  const { year, month } = parseMonthKey(monthKey);
  const daysInMonth = getDaysInMonth(year, month);
  return {
    startDate: formatISODateParts(year, month, 1),
    endDate: formatISODateParts(year, month, daysInMonth),
    daysInMonth,
  };
}

export function getClampedDateInMonth(
  monthKey: string,
  preferredDay: number,
): string {
  const { year, month } = parseMonthKey(monthKey);
  const daysInMonth = getDaysInMonth(year, month);
  const clampedDay = Math.min(Math.max(1, Math.trunc(preferredDay)), daysInMonth);
  return formatISODateParts(year, month, clampedDay);
}

/**
 * Resolves the active Finance timezone, defaulting to America/Sao_Paulo when
 * the user profile is still on the generic UTC default.
 */
export function resolveFinanceTimeZone(
  profileTimeZone?: string | null,
  defaultTimeZone: string = DEFAULT_FINANCE_LOCALE.defaultTimeZone,
): string {
  if (
    profileTimeZone &&
    profileTimeZone !== "UTC" &&
    isValidTimeZone(profileTimeZone)
  ) {
    return profileTimeZone;
  }
  return isValidTimeZone(defaultTimeZone) ? defaultTimeZone : "America/Sao_Paulo";
}

export function getFinanceTodayISO(
  profileTimeZone?: string | null,
  now: Date = new Date(),
): string {
  return getLocalToday(resolveFinanceTimeZone(profileTimeZone), now);
}

export function getCurrentFinanceMonthKey(
  profileTimeZone?: string | null,
  now: Date = new Date(),
): string {
  return getMonthKeyFromISODate(getFinanceTodayISO(profileTimeZone, now));
}

export function formatMonthKeyLabel(
  monthKey: string,
  locale = "en-US",
): string {
  const { year, month } = parseMonthKey(monthKey);
  const dt = new Date(Date.UTC(year, month - 1, 1));
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(dt);
}

export function formatMonthKeyShort(
  monthKey: string,
  locale = "en-US",
): string {
  const { year, month } = parseMonthKey(monthKey);
  const dt = new Date(Date.UTC(year, month - 1, 1));
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    month: "short",
    year: "2-digit",
  }).format(dt);
}

export function formatFinanceDate(
  isoDate: string,
  locale: string = DEFAULT_FINANCE_LOCALE.locale,
): string {
  const { year, month, day } = parseISODateParts(isoDate);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(dt);
}

export function isDateOverdue(
  dueDateISO: string | null | undefined,
  todayISO: string,
): boolean {
  if (!dueDateISO) return false;
  return dueDateISO < todayISO;
}
