import { describe, expect, it } from "vitest";
import {
  calculateTokenCost,
  estimateWorstCaseTextCostUsd,
  estimateWorstCaseTtsCostUsd,
} from "../calculator";
import { resolveModelPricingFromCatalog } from "../catalog";
import { microsToUsd, tokensToCostMicros, usdToMicros } from "../money";

describe("AI money precision and pricing calculator", () => {
  it("converts between USD and microdollars without IEEE 754 drift", () => {
    const a = usdToMicros(0.1) + usdToMicros(0.2);
    expect(a).toBe(300_000);
    expect(microsToUsd(a)).toBe(0.3);

    // 1000 tokens at $0.25 per 1M = 250 microdollars = $0.00025
    expect(tokensToCostMicros(1000, 0.25)).toBe(250);
    expect(microsToUsd(tokensToCostMicros(1000, 0.25))).toBe(0.00025);
  });

  it("resolves 2026 promotional vs 2027 standard TTS rates by effective date", () => {
    const promo = resolveModelPricingFromCatalog(
      "gemini-3.8-flash-lite-tts",
      undefined,
      "2026-12-13",
    );
    expect(promo.inputPricePerMillionUsd).toBe(0.5);
    expect(promo.audioOutputPricePerMillionUsd).toBe(6.0);

    const standard2027 = resolveModelPricingFromCatalog(
      "gemini-3.8-flash-lite-tts",
      undefined,
      "2027-01-15",
    );
    expect(standard2027.inputPricePerMillionUsd).toBe(1.0);
    expect(standard2027.audioOutputPricePerMillionUsd).toBe(12.0);
  });

  it("computes exact token cost separating cached input tokens and adding thinking tokens to output", () => {
    const pricing = resolveModelPricingFromCatalog(
      "gemini-3.1-flash-lite",
      undefined,
      "2026-12-13",
    );

    // 10,000 total prompt tokens, 4,000 cached -> 6,000 non-cached ($0.25/1M) + 4,000 cached ($0.025/1M)
    // Output: 1,500 candidate + 500 thinking = 2,000 output ($1.50/1M)
    // Tool prompt: 1,000 tokens billed as non-cached input ($0.25/1M)
    // Micros: (7000 * 0.25) + (4000 * 0.025) + (2000 * 1.50) = 1750 + 100 + 3000 = 4850 = $0.00485
    const res = calculateTokenCost(
      pricing,
      {
        inputTokens: 10_000,
        cachedInputTokens: 4_000,
        outputTokens: 1_500,
        thinkingTokens: 500,
        audioOutputTokens: 0,
        totalTokens: 13_000,
        usageKnown: true,
      },
      1_000,
    );

    expect(res.costMicros).toBe(4850);
    expect(res.estimatedCostUsd).toBe(0.00485);
    expect(res.breakdown.nonCachedInputTokens).toBe(7000);
    expect(res.breakdown.billableTextOutputTokens).toBe(2000);
  });

  it("computes Gemini TTS audio token cost separately using audio output rate", () => {
    const pricing = resolveModelPricingFromCatalog(
      "gemini-3.8-flash-lite-tts",
      undefined,
      "2026-12-13",
    );

    // 100 input tokens ($0.50/1M = 50 micros), 50 audio tokens = 2s ($6/1M = 300 micros) -> 350 micros
    const res = calculateTokenCost(pricing, {
      inputTokens: 100,
      cachedInputTokens: 0,
      outputTokens: 0,
      thinkingTokens: 0,
      audioOutputTokens: 50,
      totalTokens: 150,
      usageKnown: true,
    });

    expect(res.costMicros).toBe(350);
    expect(res.estimatedCostUsd).toBe(0.00035);
  });

  it("estimates positive conservative worst-case costs for text and TTS pre-flight reservations", () => {
    const textPricing = resolveModelPricingFromCatalog(
      "gemini-3.1-flash-lite",
      undefined,
      "2026-12-13",
    );
    const ttsPricing = resolveModelPricingFromCatalog(
      "gemini-3.8-flash-lite-tts",
      undefined,
      "2026-12-13",
    );

    expect(estimateWorstCaseTextCostUsd(textPricing, 1200, 1024)).toBeGreaterThan(
      0.001,
    );
    expect(estimateWorstCaseTtsCostUsd(ttsPricing, 40)).toBeGreaterThanOrEqual(
      0.0002,
    );
  });
});
