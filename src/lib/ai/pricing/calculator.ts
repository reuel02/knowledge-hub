import type { AIModelPricingEntry, TokenUsageBreakdown } from "@/types/ai";
import {
  addMicros,
  clampNonNegativeMicros,
  microsToUsd,
  tokensToCostMicros,
} from "./money";

export interface ComputedCostResult {
  costMicros: number;
  estimatedCostUsd: number;
  breakdown: {
    nonCachedInputTokens: number;
    cachedInputTokens: number;
    billableTextOutputTokens: number;
    billableAudioOutputTokens: number;
    inputCostUsd: number;
    cachedInputCostUsd: number;
    outputCostUsd: number;
    audioOutputCostUsd: number;
  };
}

/**
 * Computes exact estimated USD cost from a verified model pricing entry and SDK usage metadata.
 * - Gemini `promptTokenCount` already includes `cachedContentTokenCount`.
 * - Gemini bills `thoughtsTokenCount` at the output rate alongside `candidatesTokenCount`.
 * - Tool execution response tokens (`toolUsePromptTokenCount`) are billed as input tokens.
 */
export function calculateTokenCost(
  pricing: AIModelPricingEntry,
  usage: TokenUsageBreakdown,
  toolUsePromptTokens = 0,
): ComputedCostResult {
  const safePrompt = Math.max(0, Math.round(usage.inputTokens));
  const safeCached = Math.min(safePrompt, Math.max(0, Math.round(usage.cachedInputTokens)));
  const safeToolPrompt = Math.max(0, Math.round(toolUsePromptTokens));
  const nonCachedInputTokens = Math.max(0, safePrompt - safeCached) + safeToolPrompt;

  const safeAudioOut = Math.max(0, Math.round(usage.audioOutputTokens));
  const safeTextOut = Math.max(0, Math.round(usage.outputTokens));
  const safeThinking = Math.max(0, Math.round(usage.thinkingTokens));

  // If audioOutputTokens were reported separately from outputTokens, bill audio at audio rate and remainder at text rate
  const billableAudioOutputTokens =
    pricing.tier === "tts"
      ? safeAudioOut > 0
        ? safeAudioOut
        : safeTextOut
      : safeAudioOut;

  const textOutputBase =
    pricing.tier === "tts"
      ? 0
      : safeTextOut + safeThinking;

  const inputMicros = tokensToCostMicros(
    nonCachedInputTokens,
    pricing.inputPricePerMillionUsd,
  );
  const cachedMicros = tokensToCostMicros(
    safeCached,
    pricing.cachedInputPricePerMillionUsd,
  );
  const textOutputMicros = tokensToCostMicros(
    textOutputBase,
    pricing.outputPricePerMillionUsd,
  );
  const audioRate =
    pricing.audioOutputPricePerMillionUsd ?? pricing.outputPricePerMillionUsd;
  const audioOutputMicros = tokensToCostMicros(billableAudioOutputTokens, audioRate);

  const costMicros = clampNonNegativeMicros(
    addMicros(inputMicros, cachedMicros, textOutputMicros, audioOutputMicros),
  );

  return {
    costMicros,
    estimatedCostUsd: microsToUsd(costMicros),
    breakdown: {
      nonCachedInputTokens,
      cachedInputTokens: safeCached,
      billableTextOutputTokens: textOutputBase,
      billableAudioOutputTokens,
      inputCostUsd: microsToUsd(inputMicros),
      cachedInputCostUsd: microsToUsd(cachedMicros),
      outputCostUsd: microsToUsd(textOutputMicros),
      audioOutputCostUsd: microsToUsd(audioOutputMicros),
    },
  };
}

/**
 * Estimates worst-case input tokens from UTF-8 character count cleanly (~3 chars/token + overhead).
 */
export function estimatePromptTokensFromText(inputChars: number): number {
  const safeChars = Math.max(0, Math.round(inputChars));
  return Math.max(64, Math.ceil(safeChars / 3) + 256);
}

/**
 * Estimates worst-case TTS output tokens from spoken text length (conservative 12s max for a single flashcard sentence).
 */
export function estimateWorstCaseTtsCostUsd(
  pricing: AIModelPricingEntry,
  textChars: number,
): number {
  const estInputTokens = Math.max(32, Math.ceil(Math.max(1, textChars) / 3) + 24);
  const wordEstimate = Math.max(2, Math.ceil(textChars / 5));
  const estSeconds = Math.min(25, Math.max(2, Math.ceil(wordEstimate / 2)));
  const tokensPerSec = pricing.audioTokensPerSecond ?? 25;
  const estAudioTokens = estSeconds * tokensPerSec;

  const result = calculateTokenCost(pricing, {
    inputTokens: estInputTokens,
    cachedInputTokens: 0,
    outputTokens: 0,
    thinkingTokens: 0,
    audioOutputTokens: estAudioTokens,
    totalTokens: estInputTokens + estAudioTokens,
    usageKnown: true,
  });

  // Always reserve at least $0.0002 to serialize tiny requests strictly
  return Math.max(result.estimatedCostUsd, 0.0002);
}

/**
 * Estimates worst-case cost prior to a text/chat/structured Gemini call for atomic budget reservation.
 */
export function estimateWorstCaseTextCostUsd(
  pricing: AIModelPricingEntry,
  inputChars: number,
  maxOutputTokens: number,
): number {
  const estInputTokens = estimatePromptTokensFromText(inputChars);
  const safeMaxOut = Math.max(64, Math.min(8192, Math.round(maxOutputTokens)));

  const cost = calculateTokenCost(pricing, {
    inputTokens: estInputTokens,
    cachedInputTokens: 0,
    outputTokens: safeMaxOut,
    thinkingTokens: 0,
    audioOutputTokens: 0,
    totalTokens: estInputTokens + safeMaxOut,
    usageKnown: true,
  });

  return Math.max(cost.estimatedCostUsd, 0.0001);
}
