import { describe, expect, it } from "vitest";
import { selectModelForFeature } from "@/lib/ai/models/router";
import { computeBudgetSnapshot } from "../calculator";

const EMPTY_ALERTS = {
  threshold50: null,
  threshold80: null,
  threshold90: null,
  threshold100: null,
};

describe("AI budget engine and deterministic model router", () => {
  it("protects the $1.00 safety reserve from the $10.00 credits leaving $9.00 max operational budget", () => {
    const snapshot = computeBudgetSnapshot({
      usageDate: "2026-12-13", // 31 days in Dec, day 13 -> 19 remaining days incl today
      creditsUsd: 10,
      monthlyBudgetUsd: 10, // user mistakenly asks for 10, reserve 1 enforces 9 cap
      safetyReserveUsd: 1,
      budgetMode: "adaptive",
      dailyBudgetOverrideUsd: null,
      monthlyLogsUsd: 0,
      monthlyAdjustmentsUsd: 0,
      monthlyActiveReservedUsd: 0,
      dailyLogsUsd: 0,
      dailyAdjustmentsUsd: 0,
      dailyActiveReservedUsd: 0,
      unknownUsageCount: 0,
      alertSentTimestamps: EMPTY_ALERTS,
    });

    expect(snapshot.monthlyBudgetUsd).toBe(9);
    expect(snapshot.monthlyRemainingUsd).toBe(9);
    // $9 / 19 remaining days = $0.473684/day
    expect(snapshot.dailyBudgetUsd).toBe(0.473684);
    expect(snapshot.monthlyBlocked).toBe(false);
    expect(snapshot.dailyBlocked).toBe(false);
  });

  it("redistributes unused prior budget across remaining days in adaptive mode", () => {
    // 30 days in Nov, day 21 -> 10 remaining days; $4.00 spent before today -> $5.00 left / 10 = $0.50/day
    const snapshot = computeBudgetSnapshot({
      usageDate: "2026-11-21",
      creditsUsd: 10,
      monthlyBudgetUsd: 9,
      safetyReserveUsd: 1,
      budgetMode: "adaptive",
      dailyBudgetOverrideUsd: null,
      monthlyLogsUsd: 4.1, // $4.00 prior + $0.10 today
      monthlyAdjustmentsUsd: 0,
      monthlyActiveReservedUsd: 0,
      dailyLogsUsd: 0.1,
      dailyAdjustmentsUsd: 0,
      dailyActiveReservedUsd: 0,
      unknownUsageCount: 0,
      alertSentTimestamps: EMPTY_ALERTS,
    });

    expect(snapshot.dailyBudgetUsd).toBe(0.5);
    expect(snapshot.dailyUsedUsd).toBe(0.1);
    expect(snapshot.dailyRemainingUsd).toBe(0.4);
  });

  it("supports fixed daily budget mode and blocks cleanly when daily limit reached", () => {
    const snapshot = computeBudgetSnapshot({
      usageDate: "2026-12-13",
      creditsUsd: 10,
      monthlyBudgetUsd: 9,
      safetyReserveUsd: 1,
      budgetMode: "fixed",
      dailyBudgetOverrideUsd: 0.3,
      monthlyLogsUsd: 1.0,
      monthlyAdjustmentsUsd: 0,
      monthlyActiveReservedUsd: 0.05,
      dailyLogsUsd: 0.25,
      dailyAdjustmentsUsd: 0,
      dailyActiveReservedUsd: 0.05,
      unknownUsageCount: 0,
      alertSentTimestamps: EMPTY_ALERTS,
    });

    expect(snapshot.dailyBudgetUsd).toBe(0.3);
    expect(snapshot.dailyRemainingUsd).toBe(0);
    expect(snapshot.dailyBlocked).toBe(true);
    expect(snapshot.monthlyBlocked).toBe(false);
  });

  it("triggers 50/80/90/100% alerts strictly once when not previously sent", () => {
    const first = computeBudgetSnapshot({
      usageDate: "2026-12-13",
      creditsUsd: 10,
      monthlyBudgetUsd: 9,
      safetyReserveUsd: 1,
      budgetMode: "adaptive",
      dailyBudgetOverrideUsd: null,
      monthlyLogsUsd: 7.5, // 83.3%
      monthlyAdjustmentsUsd: 0,
      monthlyActiveReservedUsd: 0,
      dailyLogsUsd: 0.1,
      dailyAdjustmentsUsd: 0,
      dailyActiveReservedUsd: 0,
      unknownUsageCount: 0,
      alertSentTimestamps: {
        threshold50: "2026-12-05T10:00:00Z",
        threshold80: null,
        threshold90: null,
        threshold100: null,
      },
    });

    expect(first.alerts.newlyTriggered).toEqual([80]);
  });

  it("downgrades advanced/default requests when advanced disabled or budget tight", () => {
    const settings = {
      economyModel: "gemini-2.5-flash-lite",
      defaultModel: "gemini-3.1-flash-lite",
      advancedModel: "gemini-4-hydrogen",
      ttsModel: "gemini-3.8-flash-lite-tts",
      advancedModelEnabled: false,
    };

    const advDisabled = selectModelForFeature({
      feature: "chat_general",
      preference: "advanced",
      settings,
    });
    expect(advDisabled.modelId).toBe("gemini-3.1-flash-lite");
    expect(advDisabled.wasDowngraded).toBe(true);

    const tightBudget = selectModelForFeature({
      feature: "chat_general",
      preference: "auto",
      settings: { ...settings, advancedModelEnabled: true },
      budget: {
        dailyRemainingUsd: 0.01,
        monthlyRemainingUsd: 5.0,
        dailyUsagePct: 92,
        monthlyUsagePct: 45,
      },
    });
    expect(tightBudget.modelId).toBe("gemini-2.5-flash-lite");
    expect(tightBudget.wasDowngraded).toBe(true);
  });
});
