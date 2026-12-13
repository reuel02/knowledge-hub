import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { computeAudioTextHash } from "../hash";
import { syncFlashcardAudio } from "../service";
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
});
