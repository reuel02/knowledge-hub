import type { AIModelPricingEntry, AIModelTier } from "@/types/ai";

/**
 * Authoritative fallback catalog matching Google AI Studio Developer API pricing
 * (verified December 2026) and the seeded `ai_model_pricing` PostgreSQL table.
 */
export const DEFAULT_MODEL_IDS: Record<AIModelTier, string> = {
  economy: process.env.GEMINI_MODEL_ECONOMY?.trim() || "gemini-2.5-flash-lite",
  default: process.env.GEMINI_MODEL_DEFAULT?.trim() || "gemini-3.1-flash-lite",
  advanced: process.env.GEMINI_MODEL_ADVANCED?.trim() || "gemini-4-hydrogen",
  tts: process.env.GEMINI_MODEL_TTS?.trim() || "gemini-3.8-flash-lite-tts",
};

export const BUILTIN_GEMINI_PRICING_CATALOG: AIModelPricingEntry[] = [
  {
    provider: "google_gemini",
    modelId: "gemini-2.5-flash-lite",
    tier: "economy",
    displayName: "Gemini 2.5 Flash-Lite",
    inputPricePerMillionUsd: 0.1,
    cachedInputPricePerMillionUsd: 0.01,
    outputPricePerMillionUsd: 0.4,
    audioOutputPricePerMillionUsd: null,
    audioTokensPerSecond: null,
    effectiveFrom: "2026-01-01",
    effectiveUntil: null,
    isActive: true,
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    notes: "Lowest-cost economy tier for note micro-actions and fast structured output.",
  },
  {
    provider: "google_gemini",
    modelId: "gemini-3.1-flash-lite",
    tier: "default",
    displayName: "Gemini 3.1 Flash-Lite",
    inputPricePerMillionUsd: 0.25,
    cachedInputPricePerMillionUsd: 0.025,
    outputPricePerMillionUsd: 1.5,
    audioOutputPricePerMillionUsd: null,
    audioTokensPerSecond: null,
    effectiveFrom: "2026-01-01",
    effectiveUntil: null,
    isActive: true,
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    notes: "Recommended balanced default model for chat, tutor, study planner, and tools.",
  },
  {
    provider: "google_gemini",
    modelId: "gemini-3.5-flash-lite",
    tier: "default",
    displayName: "Gemini 3.5 Flash-Lite",
    inputPricePerMillionUsd: 0.3,
    cachedInputPricePerMillionUsd: 0.03,
    outputPricePerMillionUsd: 2.5,
    audioOutputPricePerMillionUsd: null,
    audioTokensPerSecond: null,
    effectiveFrom: "2026-01-01",
    effectiveUntil: null,
    isActive: true,
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    notes: "Optional upgraded default-tier model.",
  },
  {
    provider: "google_gemini",
    modelId: "gemini-4-hydrogen",
    tier: "advanced",
    displayName: "Gemini 4 Hydrogen",
    inputPricePerMillionUsd: 1.5,
    cachedInputPricePerMillionUsd: 0.075,
    outputPricePerMillionUsd: 7.5,
    audioOutputPricePerMillionUsd: null,
    audioTokensPerSecond: null,
    effectiveFrom: "2026-01-01",
    effectiveUntil: null,
    isActive: true,
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    notes: "Advanced tier for complex diagnostics/synthesis (disabled by default).",
  },
  {
    provider: "google_gemini",
    modelId: "gemini-3.8-flash-lite-tts",
    tier: "tts",
    displayName: "Gemini 3.8 Flash-Lite TTS (2026 Promo)",
    inputPricePerMillionUsd: 0.5,
    cachedInputPricePerMillionUsd: 0,
    outputPricePerMillionUsd: 6.0,
    audioOutputPricePerMillionUsd: 6.0,
    audioTokensPerSecond: 25,
    effectiveFrom: "2026-01-01",
    effectiveUntil: "2026-12-31",
    isActive: true,
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    notes: "Introductory 2026 TTS pricing through 2026-12-31 (25 audio tokens/sec).",
  },
  {
    provider: "google_gemini",
    modelId: "gemini-3.8-flash-lite-tts",
    tier: "tts",
    displayName: "Gemini 3.8 Flash-Lite TTS",
    inputPricePerMillionUsd: 1.0,
    cachedInputPricePerMillionUsd: 0,
    outputPricePerMillionUsd: 12.0,
    audioOutputPricePerMillionUsd: 12.0,
    audioTokensPerSecond: 25,
    effectiveFrom: "2027-01-01",
    effectiveUntil: null,
    isActive: true,
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    notes: "Standard TTS rate starting 2027-01-01 (25 audio tokens/sec).",
  },
  {
    provider: "google_gemini",
    modelId: "gemini-3.8-flash-tts",
    tier: "tts",
    displayName: "Gemini 3.8 Flash TTS (2026 Promo)",
    inputPricePerMillionUsd: 0.5,
    cachedInputPricePerMillionUsd: 0,
    outputPricePerMillionUsd: 9.0,
    audioOutputPricePerMillionUsd: 9.0,
    audioTokensPerSecond: 25,
    effectiveFrom: "2026-01-01",
    effectiveUntil: "2026-12-31",
    isActive: true,
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    notes: "Higher-expressiveness TTS introductory 2026 rate through 2026-12-31.",
  },
  {
    provider: "google_gemini",
    modelId: "gemini-3.8-flash-tts",
    tier: "tts",
    displayName: "Gemini 3.8 Flash TTS",
    inputPricePerMillionUsd: 1.0,
    cachedInputPricePerMillionUsd: 0,
    outputPricePerMillionUsd: 18.0,
    audioOutputPricePerMillionUsd: 18.0,
    audioTokensPerSecond: 25,
    effectiveFrom: "2027-01-01",
    effectiveUntil: null,
    isActive: true,
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    notes: "Standard TTS rate starting 2027-01-01.",
  },
  {
    provider: "google_gemini",
    modelId: "gemini-2.5-flash-preview-tts",
    tier: "tts",
    displayName: "Gemini 2.5 Flash Preview TTS",
    inputPricePerMillionUsd: 0.5,
    cachedInputPricePerMillionUsd: 0,
    outputPricePerMillionUsd: 10.0,
    audioOutputPricePerMillionUsd: 10.0,
    audioTokensPerSecond: 25,
    effectiveFrom: "2026-01-01",
    effectiveUntil: null,
    isActive: true,
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    notes: "Alternative Gemini 2.5 Flash Preview TTS model.",
  },
];

export const GEMINI_TTS_VOICES = [
  { id: "Kore", label: "Kore (Clear, balanced)" },
  { id: "Puck", label: "Puck (Upbeat, natural)" },
  { id: "Charon", label: "Charon (Deep, calm)" },
  { id: "Fenrir", label: "Fenrir (Warm, firm)" },
  { id: "Aoede", label: "Aoede (Smooth, expressive)" },
] as const;

export function resolveModelPricingFromCatalog(
  modelId: string,
  catalog: AIModelPricingEntry[] = BUILTIN_GEMINI_PRICING_CATALOG,
  asOfDateISO: string = new Date().toISOString().slice(0, 10),
): AIModelPricingEntry {
  const cleanId = modelId.trim();

  const matching = catalog.filter(
    (row) => row.isActive && row.modelId === cleanId,
  );

  const dateMatched = matching
    .filter(
      (row) =>
        row.effectiveFrom <= asOfDateISO &&
        (row.effectiveUntil === null || row.effectiveUntil >= asOfDateISO),
    )
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));

  if (dateMatched.length > 0) {
    return dateMatched[0];
  }

  if (matching.length > 0) {
    return [...matching].sort((a, b) =>
      b.effectiveFrom.localeCompare(a.effectiveFrom),
    )[0];
  }

  // Fallback conservative price for custom env model overrides so cost tracking never silently zeros out
  return {
    provider: "google_gemini",
    modelId: cleanId || DEFAULT_MODEL_IDS.default,
    tier: "default",
    displayName: cleanId || DEFAULT_MODEL_IDS.default,
    inputPricePerMillionUsd: 0.3,
    cachedInputPricePerMillionUsd: 0.03,
    outputPricePerMillionUsd: 2.5,
    audioOutputPricePerMillionUsd: 12.0,
    audioTokensPerSecond: 25,
    effectiveFrom: "2026-01-01",
    effectiveUntil: null,
    isActive: true,
    notes: "Conservative fallback pricing for custom model identifier.",
  };
}
