import type { SupabaseClient } from "@supabase/supabase-js";
import type { AudioStatus } from "@/types/database";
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
  providerOverride,
}: SyncFlashcardAudioParams): Promise<SyncFlashcardAudioResult> {
  const normalizedText = normalizeTextForAudio(frontPlain);
  const newHash = computeAudioTextHash(normalizedText);

  // Visual-only updates (such as highlights) keep frontPlain unchanged -> reuse stored audio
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

  const provider =
    providerOverride !== undefined ? providerOverride : getTTSProvider();

  if (!provider) {
    const configStatus = getTTSConfigurationStatus();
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
