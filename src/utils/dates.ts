export interface ISODateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidTimeZone(tz: string | null | undefined): tz is string {
  if (!tz || !tz.trim()) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function normalizeTimeZone(tz: string | null | undefined): string {
  return isValidTimeZone(tz) ? tz : "UTC";
}

export function isValidISODate(isoDate: string): boolean {
  const match = ISO_DATE_PATTERN.exec(isoDate);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  return day >= 1 && day <= getDaysInMonth(year, month);
}

export function parseISODateParts(isoDate: string): ISODateParts {
  const match = ISO_DATE_PATTERN.exec(isoDate);
  if (!match) {
    throw new Error(`Invalid ISO calendar date: "${isoDate}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > getDaysInMonth(year, month)) {
    throw new Error(`Out-of-range ISO calendar date: "${isoDate}"`);
  }
  return { year, month, day };
}

export function formatISODateParts(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, "0");
  const m = String(month).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatLocalDate(date: Date, timeZone: string): string {
  const tz = normalizeTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function getLocalToday(timeZone: string, now: Date = new Date()): string {
  return formatLocalDate(now, timeZone);
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addDaysToISODate(isoDate: string, deltaDays: number): string {
  const { year, month, day } = parseISODateParts(isoDate);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return formatISODateParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function addMonthsToISODate(
  isoDate: string,
  deltaMonths: number,
  preferredDay?: number,
): string {
  const { year, month, day } = parseISODateParts(isoDate);
  const totalMonths = year * 12 + (month - 1) + deltaMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12 + 1;
  const targetDay = Math.min(preferredDay ?? day, getDaysInMonth(targetYear, targetMonth));
  return formatISODateParts(targetYear, targetMonth, targetDay);
}

export function diffISODates(laterISO: string, earlierISO: string): number {
  const a = parseISODateParts(laterISO);
  const b = parseISODateParts(earlierISO);
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcA - utcB) / 86_400_000);
}

export function getDayOfWeek(isoDate: string): number {
  const { year, month, day } = parseISODateParts(isoDate);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Sun..6=Sat
}

export function getMonthDateRange(year: number, month: number): {
  startDate: string;
  endDate: string;
  daysInMonth: number;
} {
  const daysInMonth = getDaysInMonth(year, month);
  return {
    startDate: formatISODateParts(year, month, 1),
    endDate: formatISODateParts(year, month, daysInMonth),
    daysInMonth,
  };
}

export interface CalendarGridCell {
  isoDate: string;
  year: number;
  month: number;
  day: number;
  inCurrentMonth: boolean;
}

export function getMonthGridDates(year: number, month: number): CalendarGridCell[] {
  const firstDayISO = formatISODateParts(year, month, 1);
  const firstDow = getDayOfWeek(firstDayISO); // 0=Sun
  const startGridISO = addDaysToISODate(firstDayISO, -firstDow);

  const daysInMonth = getDaysInMonth(year, month);
  const lastDayISO = formatISODateParts(year, month, daysInMonth);
  const lastDow = getDayOfWeek(lastDayISO);
  const totalCells = firstDow + daysInMonth + (6 - lastDow);

  const cells: CalendarGridCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const isoDate = addDaysToISODate(startGridISO, i);
    const parts = parseISODateParts(isoDate);
    cells.push({
      isoDate,
      year: parts.year,
      month: parts.month,
      day: parts.day,
      inCurrentMonth: parts.year === year && parts.month === month,
    });
  }
  return cells;
}

/**
 * Returns the UTC ISO timestamp corresponding to the end of the user's local calendar day
 * (23:59:59.999 in `timeZone`), so due-today flashcard queries accurately cover the user's
 * entire local day even across DST boundaries.
 */
export function getEndOfLocalDayISO(localDateISO: string, timeZone: string): string {
  const tz = normalizeTimeZone(timeZone);
  const { year, month, day } = parseISODateParts(localDateISO);

  // Start with a UTC midnight estimate and measure the offset at that instant,
  // repeating once to resolve DST transition boundaries cleanly.
  let candidate = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999));
  for (let i = 0; i < 2; i++) {
    const localParts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(candidate);

    const ly = Number(localParts.find((p) => p.type === "year")?.value ?? year);
    const lm = Number(localParts.find((p) => p.type === "month")?.value ?? month);
    const ld = Number(localParts.find((p) => p.type === "day")?.value ?? day);
    const lhRaw = Number(localParts.find((p) => p.type === "hour")?.value ?? 23);
    const lh = lhRaw === 24 ? 0 : lhRaw;
    const lmin = Number(localParts.find((p) => p.type === "minute")?.value ?? 59);
    const lsec = Number(localParts.find((p) => p.type === "second")?.value ?? 59);

    const observedLocalAsUTC = Date.UTC(ly, lm - 1, ld, lh, lmin, lsec, 999);
    const targetLocalAsUTC = Date.UTC(year, month - 1, day, 23, 59, 59, 999);
    const diffMs = targetLocalAsUTC - observedLocalAsUTC;
    candidate = new Date(candidate.getTime() + diffMs);
  }

  return candidate.toISOString();
}

export function formatDisplayDate(isoDate: string): string {
  const { year, month, day } = parseISODateParts(isoDate);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(dt);
}

export function formatShortDate(isoDate: string): string {
  const { year, month, day } = parseISODateParts(isoDate);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(dt);
}

export function formatMonthLabel(year: number, month: number): string {
  const dt = new Date(Date.UTC(year, month - 1, 1));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(dt);
}

export function formatRelativeTimestamp(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}
