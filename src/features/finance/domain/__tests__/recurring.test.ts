import { describe, expect, it } from "vitest";
import { computeRecurringOccurrencesForMonth } from "../recurring";

describe("finance recurring rule expansion", () => {
  it("generates a single monthly occurrence and clamps day 31 to Feb 28/29", () => {
    const rule = {
      id: "rule-salary",
      frequency: "monthly" as const,
      day_of_month: 31,
      start_date: "2026-01-01",
      end_date: null,
      is_active: true,
    };

    expect(computeRecurringOccurrencesForMonth(rule, "2026-01")).toEqual([
      {
        recurringRuleId: "rule-salary",
        occurrenceDate: "2026-01-31",
        competenceMonth: "2026-01",
        periodKey: "2026-01",
      },
    ]);

    // Non-leap February clamps to Feb 28
    expect(computeRecurringOccurrencesForMonth(rule, "2026-02")).toEqual([
      {
        recurringRuleId: "rule-salary",
        occurrenceDate: "2026-02-28",
        competenceMonth: "2026-02",
        periodKey: "2026-02",
      },
    ]);

    // Leap February clamps to Feb 29
    expect(computeRecurringOccurrencesForMonth(rule, "2024-02")).toEqual([]); // before start_date
    const leapRule = { ...rule, start_date: "2024-01-01" };
    expect(computeRecurringOccurrencesForMonth(leapRule, "2024-02")).toEqual([
      {
        recurringRuleId: "rule-salary",
        occurrenceDate: "2024-02-29",
        competenceMonth: "2024-02",
        periodKey: "2024-02",
      },
    ]);
  });

  it("respects active flag, start_date, and end_date boundaries", () => {
    const rule = {
      id: "rule-rent",
      frequency: "monthly" as const,
      day_of_month: 10,
      start_date: "2026-03-01",
      end_date: "2026-04-30",
      is_active: true,
    };

    expect(computeRecurringOccurrencesForMonth(rule, "2026-02")).toEqual([]);
    expect(computeRecurringOccurrencesForMonth(rule, "2026-03")).toHaveLength(1);
    expect(computeRecurringOccurrencesForMonth(rule, "2026-04")).toHaveLength(1);
    expect(computeRecurringOccurrencesForMonth(rule, "2026-05")).toEqual([]);

    expect(
      computeRecurringOccurrencesForMonth({ ...rule, is_active: false }, "2026-03"),
    ).toEqual([]);
  });

  it("supports yearly and one_off frequencies", () => {
    const yearly = {
      id: "rule-ipva",
      frequency: "yearly" as const,
      day_of_month: 15,
      start_date: "2026-03-15",
      end_date: null,
      is_active: true,
    };
    expect(computeRecurringOccurrencesForMonth(yearly, "2026-02")).toEqual([]);
    expect(computeRecurringOccurrencesForMonth(yearly, "2026-03")).toEqual([
      {
        recurringRuleId: "rule-ipva",
        occurrenceDate: "2026-03-15",
        competenceMonth: "2026-03",
        periodKey: "2026",
      },
    ]);
    expect(computeRecurringOccurrencesForMonth(yearly, "2027-03")).toEqual([
      {
        recurringRuleId: "rule-ipva",
        occurrenceDate: "2027-03-15",
        competenceMonth: "2027-03",
        periodKey: "2027",
      },
    ]);

    const oneOff = {
      id: "rule-bonus",
      frequency: "one_off" as const,
      day_of_month: null,
      start_date: "2026-12-20",
      end_date: null,
      is_active: true,
    };
    expect(computeRecurringOccurrencesForMonth(oneOff, "2026-12")).toHaveLength(1);
    expect(computeRecurringOccurrencesForMonth(oneOff, "2027-01")).toEqual([]);
  });
});
