import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import * as budgetService from "@/services/ai/ai-budget.service";
import * as pricingService from "@/services/ai/ai-pricing.service";
import { BUILTIN_GEMINI_PRICING_CATALOG } from "@/lib/ai/pricing/catalog";
import {
  extractPcmSampleRate,
  wrapPcm16MonoAsWav,
} from "../gemini-provider";
import { computeAudioTextHash } from "../hash";
import { syncBatchFlashcardAudio, syncFlashcardAudio } from "../service";
import type { TTSProvider } from "../types";

function createMockSupabase() {
  const updates: unknown[] = [];
  const uploads: unknown[] = [];
  const removed: unknown[] = [];

  const mock = {
    from: () => ({
      update: (payload: unknown) => {
        updates.push(payload);
        return {
          eq: () => ({
            eq: async () => ({ error: null }),
          }),
        };
      },
    }),
    storage: {
      from: () => ({
        upload: async (path: string, data: Uint8Array) => {
          uploads.push({ path, size: data.byteLength });
          return { error: null };
        },
        remove: async (paths: string[]) => {
          removed.push(paths);
          return { error: null };
        },
      }),
    },
  };

  return {
    supabase: mock as unknown as SupabaseClient,
    updates,
    uploads,
    removed,
  };
}

describe("TTS audio pipeline", () => {
  it("keeps hash identical for visual highlight edits and changes when text changes", () => {
    const h1 = computeAudioTextHash("I'd rather   stay home tonight.");
    const h2 = computeAudioTextHash("I'd rather stay home tonight.");
    const h3 = computeAudioTextHash("I'd rather go out tonight.");

    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });

  it("skips TTS regeneration when front plain text hash is unchanged and audio is ready", async () => {
    const { supabase, uploads } = createMockSupabase();
    const synthesize = vi.fn();
    const provider: TTSProvider = {
      name: "mock",
      synthesize,
    };

    const existingHash = computeAudioTextHash("I'd rather stay home tonight.");

    const result = await syncFlashcardAudio({
      supabase,
      userId: "user-1",
      flashcardId: "card-1",
      frontPlain: "I'd rather stay home tonight.",
      existingHash,
      existingPath: "user-1/card-1/existing.mp3",
      existingStatus: "ready",
      providerOverride: provider,
    });

    expect(result.regenerated).toBe(false);
    expect(result.audio_status).toBe("ready");
    expect(synthesize).not.toHaveBeenCalled();
    expect(uploads).toHaveLength(0);
  });

  it("regenerates and cleans up old audio file when front plain text changes", async () => {
    const { supabase, uploads, removed } = createMockSupabase();
    const synthesize = vi.fn(async () => ({
      audioBuffer: new Uint8Array([1, 2, 3, 4]),
      contentType: "audio/mpeg",
      extension: "mp3" as const,
      providerName: "mock",
    }));

    const provider: TTSProvider = {
      name: "mock",
      synthesize,
    };

    const result = await syncFlashcardAudio({
      supabase,
      userId: "user-1",
      flashcardId: "card-1",
      frontPlain: "Updated English sentence.",
      existingHash: computeAudioTextHash("Old English sentence."),
      existingPath: "user-1/card-1/old.mp3",
      existingStatus: "ready",
      providerOverride: provider,
    });

    expect(result.regenerated).toBe(true);
    expect(result.audio_status).toBe("ready");
    expect(synthesize).toHaveBeenCalledWith("Updated English sentence.");
    expect(uploads).toHaveLength(1);
    expect(removed).toEqual([["user-1/card-1/old.mp3"]]);
  });

  it("persists explicit unconfigured status rather than simulating audio when no TTS provider is configured", async () => {
    const { supabase, updates } = createMockSupabase();

    const result = await syncFlashcardAudio({
      supabase,
      userId: "user-1",
      flashcardId: "card-1",
      frontPlain: "Hello world",
      existingHash: null,
      existingPath: null,
      existingStatus: "idle",
      providerOverride: null,
    });

    expect(result.audio_status).toBe("unconfigured");
    expect(result.audio_storage_path).toBeNull();
    expect(result.regenerated).toBe(false);
    expect(updates.length).toBeGreaterThan(0);
  });

  it("wraps raw 24kHz PCM16 mono bytes in a valid 44-byte RIFF/WAVE header and preserves existing WAV", () => {
    const rawPcm = new Uint8Array([0x10, 0x00, 0x20, 0x00]);
    const wav = wrapPcm16MonoAsWav(rawPcm, 24000);

    expect(wav.byteLength).toBe(48);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe("RIFF");
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe("WAVE");
    expect(String.fromCharCode(...wav.slice(36, 40))).toBe("data");

    // Existing RIFF WAV bytes must pass through unchanged
    const passthrough = wrapPcm16MonoAsWav(wav, 24000);
    expect(passthrough).toBe(wav);

    expect(extractPcmSampleRate("audio/L16;rate=16000")).toBe(16000);
    expect(extractPcmSampleRate("audio/wav")).toBe(24000);
  });

  it("computes composite hash sensitive to language, voice, and model", () => {
    const base = computeAudioTextHash("Speak clearly.", {
      language: "en",
      voice: "Kore",
      model: "gemini-3.8-flash-lite-tts",
    });
    const diffVoice = computeAudioTextHash("Speak clearly.", {
      language: "en",
      voice: "Puck",
      model: "gemini-3.8-flash-lite-tts",
    });
    const diffModel = computeAudioTextHash("Speak clearly.", {
      language: "en",
      voice: "Kore",
      model: "gemini-3.8-flash-tts",
    });

    expect(base).not.toBe(diffVoice);
    expect(base).not.toBe(diffModel);
  });

  it("bounds batch TTS generation concurrency to max 2 workers", async () => {
    const { supabase } = createMockSupabase();
    let active = 0;
    let peak = 0;

    const slowProvider: TTSProvider = {
      name: "mock",
      async synthesize() {
        active += 1;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 10));
        active -= 1;
        return {
          audioBuffer: new Uint8Array([1, 2, 3, 4]),
          contentType: "audio/wav",
          extension: "wav",
          providerName: "mock",
        };
      },
    };

    const items = Array.from({ length: 5 }, (_, i) => ({
      supabase,
      userId: "user-1",
      flashcardId: `card-${i}`,
      frontPlain: `Sentence ${i}`,
      existingHash: null,
      existingPath: null,
      existingStatus: "idle" as const,
      providerOverride: slowProvider,
    }));

    const results = await syncBatchFlashcardAudio(items, 10);
    expect(results).toHaveLength(5);
    expect(results.every((r) => r.audio_status === "ready")).toBe(true);
    expect(peak).toBeLessThanOrEqual(2);
  });

  it("sets audio_status to pending_budget without throwing when budget limit blocks Gemini TTS", async () => {
    const { supabase, updates } = createMockSupabase();
    const prevKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "test-key-for-unit-test";

    const settingsSpy = vi
      .spyOn(budgetService, "getOrCreateAISettings")
      .mockResolvedValue({
        userId: "user-1",
        aiEnabled: true,
        economyModel: "gemini-2.5-flash-lite",
        defaultModel: "gemini-3.1-flash-lite",
        advancedModel: "gemini-4-hydrogen",
        ttsModel: "gemini-3.8-flash-lite-tts",
        ttsVoice: "Kore",
        advancedModelEnabled: false,
        ttsEnabled: true,
        monthlyCreditsUsd: 10,
        monthlyBudgetUsd: 9,
        safetyReserveUsd: 1,
        budgetMode: "adaptive",
        dailyBudgetOverrideUsd: null,
        defaultMaxOutputTokens: 1024,
        maxAgentIterations: 5,
        autoGenerateAudio: true,
        useStudyContext: true,
        useNotesContext: true,
        useFlashcardsContext: true,
        updatedAt: new Date().toISOString(),
      });

    const pricingSpy = vi
      .spyOn(pricingService, "resolveEffectiveModelPricing")
      .mockResolvedValue(BUILTIN_GEMINI_PRICING_CATALOG[4]);

    const reserveSpy = vi
      .spyOn(budgetService, "reserveBudgetAtomically")
      .mockResolvedValue({
        allowed: false,
        reservationId: null,
        reason: "daily_limit",
        snapshot: {
          periodKey: "2026-12",
          usageDate: "2026-12-13",
          daysInMonth: 31,
          dayOfMonth: 13,
          remainingDaysInMonth: 19,
          budgetMode: "adaptive",
          creditsUsd: 10,
          monthlyBudgetUsd: 9,
          safetyReserveUsd: 1,
          monthlyUsedUsd: 1,
          monthlyReservedUsd: 0,
          monthlyRemainingUsd: 8,
          monthlyUsagePct: 11.1,
          dailyBudgetUsd: 0.4,
          dailyUsedUsd: 0.4,
          dailyReservedUsd: 0,
          dailyRemainingUsd: 0,
          dailyUsagePct: 100,
          adjustmentsTotalUsd: 0,
          unknownUsageCount: 0,
          monthlyBlocked: false,
          dailyBlocked: true,
          alerts: {
            threshold50SentAt: null,
            threshold80SentAt: null,
            threshold90SentAt: null,
            threshold100SentAt: null,
            newlyTriggered: [],
          },
        },
      });

    try {
      const result = await syncFlashcardAudio({
        supabase,
        userId: "user-1",
        flashcardId: "card-budget",
        frontPlain: "Practice makes progress.",
        existingHash: null,
        existingPath: null,
        existingStatus: "idle",
        timeZone: "UTC",
      });

      expect(result.audio_status).toBe("pending_budget");
      expect(result.regenerated).toBe(false);
      expect(updates[0]).toMatchObject({ audio_status: "pending_budget" });
    } finally {
      settingsSpy.mockRestore();
      pricingSpy.mockRestore();
      reserveSpy.mockRestore();
      if (prevKey === undefined) {
        delete process.env.GEMINI_API_KEY;
      } else {
        process.env.GEMINI_API_KEY = prevKey;
      }
    }
  });
});
