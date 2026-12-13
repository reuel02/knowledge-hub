import { describe, expect, it } from "vitest";
import {
  addDaysToISODate,
  addMonthsToISODate,
  diffISODates,
  formatLocalDate,
  getDayOfWeek,
  getDaysInMonth,
  getEndOfLocalDayISO,
  getMonthGridDates,
  isValidISODate,
  isValidTimeZone,
} from "../dates";

describe("dates utilities", () => {
  it("formats UTC timestamps into user local calendar dates accurately", () => {
    // 2026-12-14T01:30:00Z is still Dec 13 in America/Sao_Paulo (-03:00) and Dec 14 in UTC
    const instant = new Date("2026-12-14T01:30:00Z");
    expect(formatLocalDate(instant, "America/Sao_Paulo")).toBe("2026-12-13");
    expect(formatLocalDate(instant, "UTC")).toBe("2026-12-14");
    expect(formatLocalDate(instant, "Asia/Tokyo")).toBe("2026-12-14");
  });

  it("handles month day counts including leap years", () => {
    expect(getDaysInMonth(2024, 2)).toBe(29);
    expect(getDaysInMonth(2025, 2)).toBe(28);
    expect(getDaysInMonth(2026, 12)).toBe(31);
    expect(getDaysInMonth(2026, 4)).toBe(30);
  });

  it("adds days and computes differences without DST off-by-one errors", () => {
    expect(addDaysToISODate("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDaysToISODate("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDaysToISODate("2026-01-01", -1)).toBe("2025-12-31");
    expect(diffISODates("2026-12-31", "2026-12-01")).toBe(30);
  });

  it("clamps monthly date increments cleanly at month end", () => {
    expect(addMonthsToISODate("2026-01-31", 1, 31)).toBe("2026-02-28");
    expect(addMonthsToISODate("2026-02-28", 1, 31)).toBe("2026-03-31");
    expect(addMonthsToISODate("2024-01-31", 1, 31)).toBe("2024-02-29");
  });

  it("returns correct weekday indices and 7-column calendar grid cells", () => {
    expect(getDayOfWeek("2026-12-13")).toBe(0); // Sunday
    expect(getDayOfWeek("2026-12-14")).toBe(1); // Monday
    const grid = getMonthGridDates(2026, 12);
    expect(grid.length % 7).toBe(0);
    expect(grid.filter((c) => c.inCurrentMonth).length).toBe(31);
  });

  it("computes end-of-local-day ISO timestamp in target timezone", () => {
    const endOfDay = getEndOfLocalDayISO("2026-12-13", "America/Sao_Paulo");
    expect(formatLocalDate(new Date(endOfDay), "America/Sao_Paulo")).toBe("2026-12-13");
    // 1 second later should cross into Dec 14 in America/Sao_Paulo
    const nextSecond = new Date(new Date(endOfDay).getTime() + 1000);
    expect(formatLocalDate(nextSecond, "America/Sao_Paulo")).toBe("2026-12-14");
  });

  it("validates ISO dates and IANA timezones", () => {
    expect(isValidISODate("2026-02-29")).toBe(false);
    expect(isValidISODate("2024-02-29")).toBe(true);
    expect(isValidTimeZone("America/Sao_Paulo")).toBe(true);
    expect(isValidTimeZone("Invalid/Zone")).toBe(false);
  });
});
