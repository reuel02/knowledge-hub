import { createHash } from "node:crypto";

export function normalizeTextForAudio(plainText: string): string {
  return plainText.trim().replace(/\s+/g, " ");
}

export function computeAudioTextHash(plainText: string): string {
  const normalized = normalizeTextForAudio(plainText);
  return createHash("sha256").update(normalized, "utf8").digest("hex");
}
