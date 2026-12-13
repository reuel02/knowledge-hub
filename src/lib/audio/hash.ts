import { createHash } from "node:crypto";

export interface AudioHashOptions {
  language?: string;
  voice?: string;
  model?: string;
}

export function normalizeTextForAudio(plainText: string): string {
  return plainText.trim().replace(/\s+/g, " ");
}

export function computeAudioTextHash(
  plainText: string,
  options?: AudioHashOptions,
): string {
  const normalized = normalizeTextForAudio(plainText);
  if (!options) {
    return createHash("sha256").update(normalized, "utf8").digest("hex");
  }

  const key = [
    normalized,
    `lang:${options.language?.trim() || "en"}`,
    `voice:${options.voice?.trim() || "default"}`,
    `model:${options.model?.trim() || "default"}`,
  ].join("|");

  return createHash("sha256").update(key, "utf8").digest("hex");
}
