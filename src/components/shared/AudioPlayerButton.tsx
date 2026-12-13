"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Loader2,
  RefreshCw,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AudioStatus } from "@/types/database";
import { cn } from "@/utils/cn";

export interface AudioPlayerButtonProps {
  flashcardId: string;
  status: AudioStatus;
  errorMessage?: string | null;
  compact?: boolean;
  onAudioUpdated?: (update: {
    audioStatus: AudioStatus;
    audioError: string | null;
    audioStoragePath: string | null;
  }) => void;
}

export function AudioPlayerButton({
  flashcardId,
  status,
  errorMessage,
  compact = false,
  onAudioUpdated,
}: AudioPlayerButtonProps) {
  const [override, setOverride] = useState<{
    cardId: string;
    status: AudioStatus;
    error: string | null;
  } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const localStatus =
    override && override.cardId === flashcardId ? override.status : status;
  const localError =
    override && override.cardId === flashcardId
      ? override.error
      : errorMessage ?? null;

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, [flashcardId]);

  const handlePlayToggle = async () => {
    if (playing && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlaying(false);
      return;
    }

    setLoadingUrl(true);
    try {
      const res = await fetch(`/api/flashcards/${flashcardId}/audio`);
      const payload = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !payload.url) {
        throw new Error(payload.error || "Unable to load audio playback URL.");
      }

      if (audioRef.current) {
        audioRef.current.pause();
      }

      const audio = new Audio(payload.url);
      audioRef.current = audio;
      audio.onended = () => setPlaying(false);
      audio.onerror = () => {
        setPlaying(false);
        setOverride({
          cardId: flashcardId,
          status: localStatus,
          error: "Playback failed.",
        });
      };
      await audio.play();
      setPlaying(true);
    } catch (err) {
      setOverride({
        cardId: flashcardId,
        status: localStatus,
        error: err instanceof Error ? err.message : "Playback failed.",
      });
      setPlaying(false);
    } finally {
      setLoadingUrl(false);
    }
  };

  const handleRetryGenerate = async () => {
    setRetrying(true);
    setOverride({ cardId: flashcardId, status: "generating", error: null });

    try {
      const res = await fetch(`/api/flashcards/${flashcardId}/audio`, {
        method: "POST",
      });
      const payload = (await res.json()) as {
        audio_status?: AudioStatus;
        audio_error?: string | null;
        audio_storage_path?: string | null;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(payload.error || "Failed to generate audio.");
      }

      const nextStatus = payload.audio_status ?? "failed";
      const nextErr = payload.audio_error ?? null;
      setOverride({ cardId: flashcardId, status: nextStatus, error: nextErr });
      onAudioUpdated?.({
        audioStatus: nextStatus,
        audioError: nextErr,
        audioStoragePath: payload.audio_storage_path ?? null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Audio generation failed.";
      setOverride({ cardId: flashcardId, status: "failed", error: msg });
    } finally {
      setRetrying(false);
    }
  };

  if (localStatus === "generating" || retrying) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-md border border-[#252525] bg-[#161616] px-2.5 py-1.5 text-xs text-[#A3A3A3]"
        aria-live="polite"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        {!compact ? <span>Generating audio...</span> : null}
      </span>
    );
  }

  if (localStatus === "ready") {
    return (
      <button
        type="button"
        onClick={handlePlayToggle}
        disabled={loadingUrl}
        title={playing ? "Stop pronunciation" : "Play pronunciation"}
        aria-label={playing ? "Stop pronunciation" : "Play pronunciation"}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
          playing
            ? "border-[#FFFFFF] bg-[#FFFFFF] text-[#090909]"
            : "border-[#252525] bg-[#161616] text-[#F5F5F5] hover:border-[#363636] hover:bg-[#1C1C1C]",
        )}
      >
        {loadingUrl ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : playing ? (
          <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
        ) : (
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        {!compact ? <span>{playing ? "Stop" : "Listen"}</span> : null}
      </button>
    );
  }

  if (localStatus === "unconfigured") {
    return (
      <button
        type="button"
        onClick={handleRetryGenerate}
        title={
          localError ||
          "TTS provider is not configured on the server. Configure TTS_PROVIDER and click to generate."
        }
        className="inline-flex items-center gap-1.5 rounded-md border border-[#252525] bg-[#101010] px-2.5 py-1.5 text-xs text-[#737373] transition-colors hover:border-[#363636] hover:text-[#A3A3A3] cursor-pointer"
      >
        <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
        {!compact ? <span>TTS unconfigured</span> : null}
      </button>
    );
  }

  if (localStatus === "failed") {
    return (
      <button
        type="button"
        onClick={handleRetryGenerate}
        title={localError || "Audio generation failed. Click to retry."}
        className="inline-flex items-center gap-1.5 rounded-md border border-[#EF4444]/40 bg-[#EF4444]/10 px-2.5 py-1.5 text-xs text-[#EF4444] transition-colors hover:bg-[#EF4444]/15 cursor-pointer"
      >
        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
        {!compact ? <span>Retry audio</span> : null}
      </button>
    );
  }

  // Idle state
  return (
    <button
      type="button"
      onClick={handleRetryGenerate}
      title="Generate pronunciation audio"
      className="inline-flex items-center gap-1.5 rounded-md border border-[#252525] bg-[#161616] px-2.5 py-1.5 text-xs text-[#A3A3A3] transition-colors hover:border-[#363636] hover:text-[#F5F5F5] cursor-pointer"
    >
      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
      {!compact ? <span>Generate audio</span> : null}
    </button>
  );
}
