import { jsonError, jsonOk } from "@/lib/api-response";
import {
  getSignedFlashcardAudioUrl,
  syncFlashcardAudio,
} from "@/lib/audio/service";
import { AppError, requireApiAuth } from "@/lib/supabase/server";
import type { FlashcardRow } from "@/types/database";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;

    const { data: card, error } = await supabase
      .from("flashcards")
      .select("id, audio_storage_path, audio_status")
      .eq("id", id)
      .eq("user_id", user.id)
      .single<Pick<FlashcardRow, "id" | "audio_storage_path" | "audio_status">>();

    if (error || !card) {
      throw new AppError("Flashcard not found.", 404, "FLASHCARD_NOT_FOUND");
    }

    if (!card.audio_storage_path || card.audio_status !== "ready") {
      throw new AppError(
        "Audio is not available for this flashcard.",
        404,
        "AUDIO_NOT_READY",
      );
    }

    const signedUrl = await getSignedFlashcardAudioUrl(
      supabase,
      card.audio_storage_path,
    );

    return jsonOk({ url: signedUrl });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const { id } = await context.params;

    const { data: card, error } = await supabase
      .from("flashcards")
      .select(
        "id, front_plain, audio_text_hash, audio_storage_path, audio_status",
      )
      .eq("id", id)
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
  } catch (error) {
    return jsonError(error);
  }
}
