import type {
  AIBudgetSnapshot,
  AIFeatureKey,
  AIModelPreference,
  AIModelTier,
  AISettingsRecord,
} from "@/types/ai";

export interface RoutedModelSelection {
  modelId: string;
  tier: AIModelTier;
  wasDowngraded: boolean;
  downgradeReason: string | null;
}

const FEATURE_DEFAULT_TIER: Record<AIFeatureKey, AIModelTier> = {
  chat_general: "default",
  english_tutor: "default",
  flashcard_generation: "default",
  notes_assist: "economy",
  study_analysis: "default",
  study_planning: "default",
  tts_audio: "tts",
};

/**
 * Selects the optimal Gemini model deterministically based on feature cost profile,
 * user preference, safety toggles, and remaining daily/monthly budget headroom.
 */
export function selectModelForFeature(params: {
  feature: AIFeatureKey;
  preference?: AIModelPreference;
  settings: Pick<
    AISettingsRecord,
    | "economyModel"
    | "defaultModel"
    | "advancedModel"
    | "ttsModel"
    | "advancedModelEnabled"
  >;
  budget?: Pick<
    AIBudgetSnapshot,
    "dailyRemainingUsd" | "monthlyRemainingUsd" | "dailyUsagePct" | "monthlyUsagePct"
  >;
  shortActionHint?: boolean;
}): RoutedModelSelection {
  const { feature, preference = "auto", settings, budget, shortActionHint } = params;

  if (feature === "tts_audio") {
    return {
      modelId: settings.ttsModel,
      tier: "tts",
      wasDowngraded: false,
      downgradeReason: null,
    };
  }

  let targetTier: AIModelTier;

  if (preference === "economy") {
    targetTier = "economy";
  } else if (preference === "default") {
    targetTier = "default";
  } else if (preference === "advanced") {
    targetTier = settings.advancedModelEnabled ? "advanced" : "default";
  } else {
    targetTier = FEATURE_DEFAULT_TIER[feature];
    if (shortActionHint && targetTier === "default") {
      targetTier = "economy";
    }
  }

  let wasDowngraded = false;
  let downgradeReason: string | null = null;

  if (preference === "advanced" && !settings.advancedModelEnabled) {
    wasDowngraded = true;
    downgradeReason = "Advanced model is disabled in AI Settings; using Default tier.";
  }

  if (budget) {
    const tightDaily = budget.dailyUsagePct >= 85 || budget.dailyRemainingUsd < 0.03;
    const tightMonthly =
      budget.monthlyUsagePct >= 90 || budget.monthlyRemainingUsd < 0.25;

    if (targetTier === "advanced" && (tightDaily || tightMonthly)) {
      targetTier = "economy";
      wasDowngraded = true;
      downgradeReason = "Switched to Economy tier to protect your daily/monthly budget headroom.";
    } else if (targetTier === "default" && preference === "auto" && tightDaily) {
      targetTier = "economy";
      wasDowngraded = true;
      downgradeReason = "Automatically using Economy tier because daily budget is above 85%.";
    }
  }

  const modelId =
    targetTier === "economy"
      ? settings.economyModel
      : targetTier === "advanced"
        ? settings.advancedModel
        : settings.defaultModel;

  return {
    modelId,
    tier: targetTier,
    wasDowngraded,
    downgradeReason,
  };
}
