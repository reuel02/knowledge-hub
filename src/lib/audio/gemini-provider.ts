import { generateGeminiTtsAudio } from "@/lib/ai/providers/gemini/client";
import type { TTSProvider, TTSSynthesisResult } from "./types";

/**
 * Ensures Gemini TTS audio output is wrapped as a valid RIFF/WAVE PCM16 mono container.
 * Passes through existing RIFF/WAV streams untouched and wraps raw 24kHz PCM16 mono bytes cleanly.
 */
export function wrapPcm16MonoAsWav(
  bytes: Uint8Array,
  sampleRate = 24000,
): Uint8Array {
  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x41 && // A
    bytes[10] === 0x56 && // V
    bytes[11] === 0x45 // E
  ) {
    return bytes;
  }

  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = bytes.byteLength;
  const wavBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(wavBuffer);

  // RIFF chunk descriptor
  view.setUint8(0, 0x52); // R
  view.setUint8(1, 0x49); // I
  view.setUint8(2, 0x46); // F
  view.setUint8(3, 0x46); // F
  view.setUint32(4, 36 + dataSize, true);
  view.setUint8(8, 0x57); // W
  view.setUint8(9, 0x41); // A
  view.setUint8(10, 0x56); // V
  view.setUint8(11, 0x45); // E

  // fmt sub-chunk
  view.setUint8(12, 0x66); // f
  view.setUint8(13, 0x6d); // m
  view.setUint8(14, 0x74); // t
  view.setUint8(15, 0x20); // space
  view.setUint32(16, 16, true); // PCM subchunk size
  view.setUint16(20, 1, true); // AudioFormat = PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // data sub-chunk
  view.setUint8(36, 0x64); // d
  view.setUint8(37, 0x61); // a
  view.setUint8(38, 0x74); // t
  view.setUint8(39, 0x61); // a
  view.setUint32(40, dataSize, true);

  const out = new Uint8Array(wavBuffer);
  out.set(bytes, 44);
  return out;
}

export function extractPcmSampleRate(mimeType: string, fallback = 24000): number {
  const match = mimeType.match(/rate=(\d+)/i);
  if (!match) return fallback;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export class GeminiTTSProvider implements TTSProvider {
  public readonly name = "gemini";

  constructor(
    private readonly model: string,
    private readonly voiceName: string,
    private readonly languageCode = "en",
  ) {}

  async synthesize(text: string): Promise<TTSSynthesisResult> {
    const result = await generateGeminiTtsAudio({
      model: this.model,
      text,
      voiceName: this.voiceName,
      languageCode: this.languageCode,
    });

    const rawBytes = new Uint8Array(
      Buffer.from(result.inlineDataBase64, "base64"),
    );

    const mimeLower = result.mimeType.toLowerCase();
    if (mimeLower.includes("mpeg") || mimeLower.includes("mp3")) {
      return {
        audioBuffer: rawBytes,
        contentType: "audio/mpeg",
        extension: "mp3",
        providerName: "gemini",
        usage: result.usage,
      };
    }

    const wavBytes = wrapPcm16MonoAsWav(
      rawBytes,
      extractPcmSampleRate(result.mimeType),
    );

    return {
      audioBuffer: wavBytes,
      contentType: "audio/wav",
      extension: "wav",
      providerName: "gemini",
      usage: result.usage,
    };
  }
}
