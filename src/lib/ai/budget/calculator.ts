import type {
  AIBudgetAlertState,
  AIBudgetSnapshot,
  BudgetMode,
  BudgetThresholdPercent,
} from "@/types/ai";
import { getDaysInMonth, parseISODateParts } from "@/utils/dates";
import {
  addMicros,
  clampNonNegativeMicros,
  microsToUsd,
  subtractMicros,
  usdToMicros,
} from "../pricing/money";

export interface BudgetComputationInput {
  usageDate: string; // YYYY-MM-DD in user's timezone
  creditsUsd: number;
  monthlyBudgetUsd: number;
  safetyReserveUsd: number;
  budgetMode: BudgetMode;
  dailyBudgetOverrideUsd: number | null;
  monthlyLogsUsd: number;
  monthlyAdjustmentsUsd: number;
  monthlyActiveReservedUsd: number;
  dailyLogsUsd: number;
  dailyAdjustmentsUsd: number;
  dailyActiveReservedUsd: number;
  unknownUsageCount: number;
  alertSentTimestamps: {
    threshold50: string | null;
    threshold80: string | null;
    threshold90: string | null;
    threshold100: string | null;
  };
}

/**
 * Computes Fixed or Adaptive daily limit, operational monthly remaining balance,
 * safety-reserve ceiling, and threshold alerts without floating-point drift.
 */
export function computeBudgetSnapshot(
  input: BudgetComputationInput,
): AIBudgetSnapshot {
  const { year, month, day } = parseISODateParts(input.usageDate);
  const daysInMonth = getDaysInMonth(year, month);
  const remainingDaysInMonth = Math.max(1, daysInMonth - day + 1);
  const periodKey = `${year}-${String(month).padStart(2, "0")}`;

  const creditsMicros = clampNonNegativeMicros(usdToMicros(input.creditsUsd));
  const requestedBudgetMicros = clampNonNegativeMicros(
    usdToMicros(input.monthlyBudgetUsd),
  );
  const reserveMicros = clampNonNegativeMicros(
    usdToMicros(input.safetyReserveUsd),
  );

  // Never allow operational monthly budget to eat into the untouched safety reserve
  const maxAllowedOperationalMicros = clampNonNegativeMicros(
    subtractMicros(creditsMicros, reserveMicros),
  );
  const monthlyBudgetMicros = Math.min(
    requestedBudgetMicros,
    maxAllowedOperationalMicros,
  );

  const monthlyUsedMicros = clampNonNegativeMicros(
    addMicros(
      usdToMicros(input.monthlyLogsUsd),
      usdToMicros(input.monthlyAdjustmentsUsd),
    ),
  );
  const monthlyReservedMicros = clampNonNegativeMicros(
    usdToMicros(input.monthlyActiveReservedUsd),
  );
  const monthlyCommittedAndReservedMicros = addMicros(
    monthlyUsedMicros,
    monthlyReservedMicros,
  );

  const monthlyRemainingMicros = clampNonNegativeMicros(
    subtractMicros(monthlyBudgetMicros, monthlyCommittedAndReservedMicros),
  );

  const dailyUsedMicros = clampNonNegativeMicros(
    addMicros(
      usdToMicros(input.dailyLogsUsd),
      usdToMicros(input.dailyAdjustmentsUsd),
    ),
  );
  const dailyReservedMicros = clampNonNegativeMicros(
    usdToMicros(input.dailyActiveReservedUsd),
  );
  const dailyCommittedAndReservedMicros = addMicros(
    dailyUsedMicros,
    dailyReservedMicros,
  );

  // Daily budget formula:
  // - Fixed: manual override (if provided) or monthlyBudget / daysInMonth, capped at monthly remaining + today's spend
  // - Adaptive: (remaining budget before today started) / remainingDaysInMonth
  let dailyTargetMicros: number;
  if (input.budgetMode === "fixed") {
    dailyTargetMicros =
      input.dailyBudgetOverrideUsd !== null &&
      input.dailyBudgetOverrideUsd >= 0
        ? clampNonNegativeMicros(usdToMicros(input.dailyBudgetOverrideUsd))
        : Math.floor(monthlyBudgetMicros / daysInMonth);
  } else {
    const spentPriorDaysMicros = clampNonNegativeMicros(
      subtractMicros(monthlyUsedMicros, dailyUsedMicros),
    );
    const remainingAtStartOfDayMicros = clampNonNegativeMicros(
      subtractMicros(monthlyBudgetMicros, spentPriorDaysMicros),
    );
    dailyTargetMicros = Math.floor(
      remainingAtStartOfDayMicros / remainingDaysInMonth,
    );
  }

  // Cap daily allowance by remaining monthly allowance + today's already committed spend
  const maxDailyGivenMonthCap = addMicros(
    monthlyRemainingMicros,
    dailyCommittedAndReservedMicros,
  );
  const dailyBudgetMicros = clampNonNegativeMicros(
    Math.min(dailyTargetMicros, maxDailyGivenMonthCap),
  );

  const dailyRemainingMicros = clampNonNegativeMicros(
    subtractMicros(dailyBudgetMicros, dailyCommittedAndReservedMicros),
  );

  const monthlyUsagePct =
    monthlyBudgetMicros > 0
      ? Math.min(
          100,
          Math.round((monthlyCommittedAndReservedMicros / monthlyBudgetMicros) * 1000) /
            10,
        )
      : 100;

  const dailyUsagePct =
    dailyBudgetMicros > 0
      ? Math.min(
          100,
          Math.round((dailyCommittedAndReservedMicros / dailyBudgetMicros) * 1000) /
            10,
        )
      : monthlyUsedMicros > 0 || dailyUsedMicros > 0
        ? 100
        : 0;

  const monthlyBlocked = monthlyRemainingMicros <= 0;
  const dailyBlocked = dailyRemainingMicros <= 0;

  const thresholds: BudgetThresholdPercent[] = [50, 80, 90, 100];
  const sentMap: Record<BudgetThresholdPercent, string | null> = {
    50: input.alertSentTimestamps.threshold50,
    80: input.alertSentTimestamps.threshold80,
    90: input.alertSentTimestamps.threshold90,
    100: input.alertSentTimestamps.threshold100,
  };

  const newlyTriggered: BudgetThresholdPercent[] = [];
  for (const pct of thresholds) {
    if (monthlyUsagePct >= pct && sentMap[pct] === null) {
      newlyTriggered.push(pct);
    }
  }

  const alerts: AIBudgetAlertState = {
    threshold50SentAt: input.alertSentTimestamps.threshold50,
    threshold80SentAt: input.alertSentTimestamps.threshold80,
    threshold90SentAt: input.alertSentTimestamps.threshold90,
    threshold100SentAt: input.alertSentTimestamps.threshold100,
    newlyTriggered,
  };

  return {
    periodKey,
    usageDate: input.usageDate,
    daysInMonth,
    dayOfMonth: day,
    remainingDaysInMonth,
    budgetMode: input.budgetMode,
    creditsUsd: microsToUsd(creditsMicros),
    monthlyBudgetUsd: microsToUsd(monthlyBudgetMicros),
    safetyReserveUsd: microsToUsd(reserveMicros),
    monthlyUsedUsd: microsToUsd(monthlyUsedMicros),
    monthlyReservedUsd: microsToUsd(monthlyReservedMicros),
    monthlyRemainingUsd: microsToUsd(monthlyRemainingMicros),
    monthlyUsagePct,
    dailyBudgetUsd: microsToUsd(dailyBudgetMicros),
    dailyUsedUsd: microsToUsd(dailyUsedMicros),
    dailyReservedUsd: microsToUsd(dailyReservedMicros),
    dailyRemainingUsd: microsToUsd(dailyRemainingMicros),
    dailyUsagePct,
    adjustmentsTotalUsd: microsToUsd(usdToMicros(input.monthlyAdjustmentsUsd)),
    unknownUsageCount: input.unknownUsageCount,
    monthlyBlocked,
    dailyBlocked,
    alerts,
  };
}
