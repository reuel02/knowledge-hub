import type { SupabaseClient } from "@supabase/supabase-js";
import {
  calculateTokenCost,
  estimateWorstCaseTtsCostUsd,
} from "@/lib/ai/pricing/calculator";
import {
  finalizeBudgetReservation,
  getOrCreateAISettings,
  logAIUsage,
  reserveBudgetAtomically,
} from "@/services/ai/ai-budget.service";
import { resolveEffectiveModelPricing } from "@/services/ai/ai-pricing.service";
import type { AISettingsRecord, TokenUsageBreakdown } from "@/types/ai";
import type { AudioStatus } from "@/types/database";
import { getLocalToday } from "@/utils/dates";
import { GeminiTTSProvider } from "./gemini-provider";
import { computeAudioTextHash, normalizeTextForAudio } from "./hash";
import { getTTSConfigurationStatus, getTTSProvider } from "./provider";
import type { TTSProvider } from "./types";

export const AUDIO_BUCKET_NAME = "flashcard-audio";

export interface SyncFlashcardAudioParams {
  supabase: SupabaseClient;
  userId: string;
  flashcardId: string;
  frontPlain: string;
  existingHash: string | null;
  existingPath: string | null;
  existingStatus: AudioStatus;
  force?: boolean;
  timeZone?: string;
  providerOverride?: TTSProvider | null;
}

export interface SyncFlashcardAudioResult {
  audio_status: AudioStatus;
  audio_storage_path: string | null;
  audio_text_hash: string;
  audio_error: string | null;
  audio_provider: string | null;
  audio_generated_at: string | null;
  regenerated: boolean;
}

export async function syncFlashcardAudio({
  supabase,
  userId,
  flashcardId,
  frontPlain,
  existingHash,
  existingPath,
  existingStatus,
  force = false,
  timeZone = "UTC",
  providerOverride,
}: SyncFlashcardAudioParams): Promise<SyncFlashcardAudioResult> {
  const normalizedText = normalizeTextForAudio(frontPlain);
  const configStatus = getTTSConfigurationStatus();

  // Check Gemini user settings only when using Gemini live provider without mock override
  const usingGeminiManaged =
    providerOverride === undefined &&
    configStatus.configured &&
    configStatus.provider === "gemini";

  let geminiSettings: AISettingsRecord | null = null;
  if (usingGeminiManaged) {
    geminiSettings = await getOrCreateAISettings(supabase, userId);

    if (!geminiSettings.ttsEnabled || (!force && !geminiSettings.autoGenerateAudio)) {
      const nextHash = computeAudioTextHash(normalizedText, {
        language: "en",
        voice: geminiSettings.ttsVoice,
        model: geminiSettings.ttsModel,
      });
      if (existingStatus === "ready" && existingPath && existingHash === nextHash) {
        return {
          audio_status: "ready",
          audio_storage_path: existingPath,
          audio_text_hash: nextHash,
          audio_error: null,
          audio_provider: null,
          audio_generated_at: null,
          regenerated: false,
        };
      }

      await supabase
        .from("flashcards")
        .update({
          audio_status: "idle",
          audio_text_hash: nextHash,
          audio_error: null,
        })
        .eq("id", flashcardId)
        .eq("user_id", userId);

      return {
        audio_status: "idle",
        audio_storage_path: existingPath,
        audio_text_hash: nextHash,
        audio_error: null,
        audio_provider: null,
        audio_generated_at: null,
        regenerated: false,
      };
    }
  }

  const newHash = geminiSettings
    ? computeAudioTextHash(normalizedText, {
        language: "en",
        voice: geminiSettings.ttsVoice,
        model: geminiSettings.ttsModel,
      })
    : computeAudioTextHash(normalizedText);

  // Visual-only updates (such as highlights) keep frontPlain + voice + model unchanged -> reuse stored audio at $0 cost
  if (
    !force &&
    existingHash === newHash &&
    existingStatus === "ready" &&
    existingPath
  ) {
    return {
      audio_status: "ready",
      audio_storage_path: existingPath,
      audio_text_hash: newHash,
      audio_error: null,
      audio_provider: null,
      audio_generated_at: null,
      regenerated: false,
    };
  }

  const provider: TTSProvider | null =
    providerOverride !== undefined
      ? providerOverride
      : geminiSettings
        ? new GeminiTTSProvider(
            geminiSettings.ttsModel,
            geminiSettings.ttsVoice,
            "en",
          )
        : getTTSProvider();

  if (!provider) {
    const message =
      configStatus.missingRequirements[0] ??
      "Text-to-Speech provider is not configured.";

    await supabase
      .from("flashcards")
      .update({
        audio_status: "unconfigured",
        audio_text_hash: newHash,
        audio_error: message,
      })
      .eq("id", flashcardId)
      .eq("user_id", userId);

    return {
      audio_status: "unconfigured",
      audio_storage_path: null,
      audio_text_hash: newHash,
      audio_error: message,
      audio_provider: null,
      audio_generated_at: null,
      regenerated: false,
    };
  }

  // Centralized atomic budget reservation for Gemini TTS calls
  let reservationId: string | null = null;
  let periodKey = "";
  let usageDate = "";
  let pricingUsed: Awaited<ReturnType<typeof resolveEffectiveModelPricing>> | null =
    null;

  if (usingGeminiManaged && geminiSettings) {
    usageDate = getLocalToday(timeZone);
    periodKey = usageDate.slice(0, 7);
    pricingUsed = await resolveEffectiveModelPricing(
      supabase,
      geminiSettings.ttsModel,
      usageDate,
    );
    const worstCaseCostUsd = estimateWorstCaseTtsCostUsd(
      pricingUsed,
      normalizedText.length,
    );

    const reservation = await reserveBudgetAtomically(supabase, {
      userId,
      timeZone,
      feature: "tts_audio",
      model: geminiSettings.ttsModel,
      estimatedCostUsd: worstCaseCostUsd,
      settings: geminiSettings,
    });

    if (!reservation.allowed || !reservation.reservationId) {
      const budgetMessage =
        reservation.reason === "monthly_limit"
          ? "Audio paused: monthly AI budget reached. Your flashcard was saved without audio."
          : "Audio paused: daily AI budget limit reached. Retry later or adjust limits.";

      await supabase
        .from("flashcards")
        .update({
          audio_status: "pending_budget",
          audio_text_hash: newHash,
          audio_error: budgetMessage,
        })
        .eq("id", flashcardId)
        .eq("user_id", userId);

      return {
        audio_status: "pending_budget",
        audio_storage_path: existingPath,
        audio_text_hash: newHash,
        audio_error: budgetMessage,
        audio_provider: "gemini",
        audio_generated_at: null,
        regenerated: false,
      };
    }

    reservationId = reservation.reservationId;
  }

  await supabase
    .from("flashcards")
    .update({
      audio_status: "generating",
      audio_error: null,
    })
    .eq("id", flashcardId)
    .eq("user_id", userId);

  try {
    const synthesis = await provider.synthesize(normalizedText);
    const storagePath = `${userId}/${flashcardId}/${newHash}.${synthesis.extension}`;

    const { error: uploadError } = await supabase.storage
      .from(AUDIO_BUCKET_NAME)
      .upload(storagePath, synthesis.audioBuffer, {
        contentType: synthesis.contentType,
        upsert: true,
      });

    if (uploadError) {
      throw new Error(`Storage upload failed: ${uploadError.message}`);
    }

    if (existingPath && existingPath !== storagePath) {
      await supabase.storage.from(AUDIO_BUCKET_NAME).remove([existingPath]);
    }

    const generatedAt = new Date().toISOString();

    const { error: updateError } = await supabase
      .from("flashcards")
      .update({
        audio_status: "ready",
        audio_storage_path: storagePath,
        audio_text_hash: newHash,
        audio_error: null,
        audio_provider: synthesis.providerName,
        audio_generated_at: generatedAt,
      })
      .eq("id", flashcardId)
      .eq("user_id", userId);

    if (updateError) {
      throw new Error(`Database update failed: ${updateError.message}`);
    }

    if (reservationId && pricingUsed && geminiSettings) {
      const pcmDataBytes = Math.max(0, synthesis.audioBuffer.byteLength - 44);
      const fallbackAudioTokens = Math.max(
        1,
        Math.round(
          (pcmDataBytes / 48000) * (pricingUsed.audioTokensPerSecond ?? 25),
        ),
      );
      const usage: TokenUsageBreakdown = synthesis.usage?.usageKnown
        ? synthesis.usage
        : {
            inputTokens: Math.max(8, Math.ceil(normalizedText.length / 4)),
            cachedInputTokens: 0,
            outputTokens: 0,
            thinkingTokens: 0,
            audioOutputTokens: fallbackAudioTokens,
            totalTokens:
              Math.max(8, Math.ceil(normalizedText.length / 4)) +
              fallbackAudioTokens,
            usageKnown: Boolean(synthesis.usage?.usageKnown),
          };

      const computed = calculateTokenCost(pricingUsed, usage);

      await finalizeBudgetReservation(supabase, {
        reservationId,
        actualCostUsd: computed.estimatedCostUsd,
        status: "committed",
      });

      await logAIUsage(supabase, {
        userId,
        reservationId,
        periodKey,
        usageDate,
        feature: "tts_audio",
        model: geminiSettings.ttsModel,
        usage,
        estimatedCostUsd: computed.estimatedCostUsd,
        status: "completed",
        pricingSnapshot: {
          provider: "google_gemini",
          modelId: pricingUsed.modelId,
          inputPricePerMillionUsd: pricingUsed.inputPricePerMillionUsd,
          audioOutputPricePerMillionUsd:
            pricingUsed.audioOutputPricePerMillionUsd,
        },
        metadata: {
          flashcardId,
          voice: geminiSettings.ttsVoice,
        },
      });
    }

    return {
      audio_status: "ready",
      audio_storage_path: storagePath,
      audio_text_hash: newHash,
      audio_error: null,
      audio_provider: synthesis.providerName,
      audio_generated_at: generatedAt,
      regenerated: true,
    };
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : "Audio synthesis failed.";

    if (reservationId && pricingUsed && geminiSettings) {
      await finalizeBudgetReservation(supabase, {
        reservationId,
        actualCostUsd: 0,
        status: "released",
      });
      await logAIUsage(supabase, {
        userId,
        reservationId,
        periodKey,
        usageDate,
        feature: "tts_audio",
        model: geminiSettings.ttsModel,
        usage: {
          inputTokens: 0,
          cachedInputTokens: 0,
          outputTokens: 0,
          thinkingTokens: 0,
          audioOutputTokens: 0,
          totalTokens: 0,
          usageKnown: false,
        },
        estimatedCostUsd: 0,
        status: "failed",
        pricingSnapshot: { modelId: geminiSettings.ttsModel },
        metadata: { flashcardId, error: errorMessage },
      });
    }

    await supabase
      .from("flashcards")
      .update({
        audio_status: "failed",
        audio_text_hash: newHash,
        audio_error: errorMessage,
      })
      .eq("id", flashcardId)
      .eq("user_id", userId);

    return {
      audio_status: "failed",
      audio_storage_path: existingPath,
      audio_text_hash: newHash,
      audio_error: errorMessage,
      audio_provider: provider.name,
      audio_generated_at: null,
      regenerated: false,
    };
  }
}

/**
 * Generates audio for multiple flashcards in bounded parallel workers (default max 2 concurrent)
 * so batch creation never spikes TTS rate limits or concurrent reservations.
 */
export async function syncBatchFlashcardAudio(
  items: SyncFlashcardAudioParams[],
  concurrency = 2,
): Promise<SyncFlashcardAudioResult[]> {
  if (items.length === 0) return [];
  const limit = Math.max(1, Math.min(2, concurrency));
  const results = new Array<SyncFlashcardAudioResult>(items.length);
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= items.length) break;
      results[idx] = await syncFlashcardAudio(items[idx]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => worker()),
  );
  return results;
}

export async function getSignedFlashcardAudioUrl(
  supabase: SupabaseClient,
  storagePath: string,
  expiresInSeconds = 3600,
): Promise<string> {
  const { data, error } = await supabase.storage
    .from(AUDIO_BUCKET_NAME)
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || "Failed to generate audio playback URL.");
  }

  return data.signedUrl;
}

export async function deleteFlashcardAudioFile(
  supabase: SupabaseClient,
  storagePath: string | null,
): Promise<void> {
  if (!storagePath) return;
  await supabase.storage.from(AUDIO_BUCKET_NAME).remove([storagePath]);
}
