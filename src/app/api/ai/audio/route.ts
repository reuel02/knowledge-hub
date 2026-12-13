import { NextRequest } from "next/server";
import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import {
  calculateTokenCost,
  estimateWorstCaseTtsCostUsd,
} from "@/lib/ai/pricing/calculator";
import { isGeminiConfigured } from "@/lib/ai/providers/gemini/client";
import { enforceRateLimit } from "@/lib/ai/rate-limit";
import { GeminiTTSProvider } from "@/lib/audio/gemini-provider";
import { syncFlashcardAudio } from "@/lib/audio/service";
import { AppError, requireApiAuth } from "@/lib/supabase/server";
import {
  finalizeBudgetReservation,
  getOrCreateAISettings,
  logAIUsage,
  reserveBudgetAtomically,
} from "@/services/ai/ai-budget.service";
import { resolveEffectiveModelPricing } from "@/services/ai/ai-pricing.service";
import type { FlashcardRow } from "@/types/database";
import type { TokenUsageBreakdown } from "@/types/ai";
import { getLocalToday } from "@/utils/dates";

const aiAudioRequestSchema = z.object({
  flashcardId: z.string().uuid().optional(),
  text: z.string().trim().min(1).max(600).optional(),
  voice: z.string().trim().min(2).max(40).optional(),
  language: z.string().trim().min(2).max(20).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    enforceRateLimit(user.id, {
      bucketKey: "ai_audio",
      limit: 20,
      windowMs: 60_000,
    });

    const body: unknown = await req.json();
    const parsed = aiAudioRequestSchema.parse(body);

    if (parsed.flashcardId) {
      const { data: card, error } = await supabase
        .from("flashcards")
        .select(
          "id, front_plain, audio_text_hash, audio_storage_path, audio_status",
        )
        .eq("id", parsed.flashcardId)
        .eq("user_id", user.id)
        .single<
          Pick<
            FlashcardRow,
            | "id"
            | "front_plain"
            | "audio_text_hash"
            | "audio_storage_path"
            | "audio_status"
          >
        >();

      if (error || !card) {
        throw new AppError("Flashcard not found.", 404, "FLASHCARD_NOT_FOUND");
      }

      const result = await syncFlashcardAudio({
        supabase,
        userId: user.id,
        flashcardId: card.id,
        frontPlain: card.front_plain,
        existingHash: card.audio_text_hash,
        existingPath: card.audio_storage_path,
        existingStatus: card.audio_status,
        force: true,
        timeZone: timezone,
      });

      return jsonOk(result);
    }

    if (!parsed.text) {
      throw new AppError(
        "Provide either flashcardId or text for pronunciation synthesis.",
        400,
        "INVALID_AUDIO_REQUEST",
      );
    }

    if (!isGeminiConfigured()) {
      throw new AppError(
        "GEMINI_API_KEY is not configured on the server.",
        503,
        "AI_UNCONFIGURED",
      );
    }

    const settings = await getOrCreateAISettings(supabase, user.id);
    if (!settings.aiEnabled || !settings.ttsEnabled) {
      throw new AppError(
        "Gemini TTS audio is disabled in AI Settings.",
        403,
        "TTS_DISABLED",
      );
    }

    const voice = parsed.voice || settings.ttsVoice;
    const language = parsed.language || "en";
    const usageDate = getLocalToday(timezone);
    const periodKey = usageDate.slice(0, 7);
    const pricing = await resolveEffectiveModelPricing(
      supabase,
      settings.ttsModel,
      usageDate,
    );
    const worstCaseCostUsd = estimateWorstCaseTtsCostUsd(
      pricing,
      parsed.text.length,
    );

    const reservation = await reserveBudgetAtomically(supabase, {
      userId: user.id,
      timeZone: timezone,
      feature: "tts_audio",
      model: settings.ttsModel,
      estimatedCostUsd: worstCaseCostUsd,
      settings,
    });

    if (!reservation.allowed || !reservation.reservationId) {
      throw new AppError(
        reservation.reason === "monthly_limit"
          ? "Monthly AI budget limit reached."
          : "Daily AI budget limit reached.",
        429,
        reservation.reason === "monthly_limit"
          ? "AI_MONTHLY_BUDGET_REACHED"
          : "AI_DAILY_BUDGET_REACHED",
      );
    }

    const reservationId = reservation.reservationId;

    try {
      const provider = new GeminiTTSProvider(settings.ttsModel, voice, language);
      const synthesis = await provider.synthesize(parsed.text);

      const pcmBytes = Math.max(0, synthesis.audioBuffer.byteLength - 44);
      const fallbackAudioTokens = Math.max(
        1,
        Math.round(
          (pcmBytes / 48000) * (pricing.audioTokensPerSecond ?? 25),
        ),
      );
      const usage: TokenUsageBreakdown = synthesis.usage?.usageKnown
        ? synthesis.usage
        : {
            inputTokens: Math.max(8, Math.ceil(parsed.text.length / 4)),
            cachedInputTokens: 0,
            outputTokens: 0,
            thinkingTokens: 0,
            audioOutputTokens: fallbackAudioTokens,
            totalTokens:
              Math.max(8, Math.ceil(parsed.text.length / 4)) +
              fallbackAudioTokens,
            usageKnown: Boolean(synthesis.usage?.usageKnown),
          };

      const costResult = calculateTokenCost(pricing, usage);

      await finalizeBudgetReservation(supabase, {
        reservationId,
        actualCostUsd: costResult.estimatedCostUsd,
        status: "committed",
      });

      await logAIUsage(supabase, {
        userId: user.id,
        reservationId,
        periodKey,
        usageDate,
        feature: "tts_audio",
        model: settings.ttsModel,
        usage,
        estimatedCostUsd: costResult.estimatedCostUsd,
        status: "completed",
        pricingSnapshot: {
          provider: "google_gemini",
          modelId: pricing.modelId,
          audioOutputPricePerMillionUsd: pricing.audioOutputPricePerMillionUsd,
        },
        metadata: { adHoc: true, voice, language },
      });

      return jsonOk({
        audioBase64: Buffer.from(synthesis.audioBuffer).toString("base64"),
        contentType: synthesis.contentType,
        model: settings.ttsModel,
        voice,
        estimatedCostUsd: costResult.estimatedCostUsd,
      });
    } catch (err) {
      await finalizeBudgetReservation(supabase, {
        reservationId,
        actualCostUsd: 0,
        status: "released",
      });
      throw err;
    }
  } catch (err) {
    return jsonError(err);
  }
}
