import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { generateContentMock, GoogleGenAIMock } = vi.hoisted(() => {
  const genMock = vi.fn();
  const ctorMock = vi.fn(function MockGoogleGenAI(
    this: { models: { generateContent: typeof genMock } },
  ) {
    this.models = { generateContent: genMock };
  });
  return {
    generateContentMock: genMock,
    GoogleGenAIMock: ctorMock,
  };
});

vi.mock("@google/genai", () => ({
  GoogleGenAI: GoogleGenAIMock,
}));

import {
  generateGeminiTtsAudio,
  sanitizeGeminiErrorMessage,
} from "../client";
import { GeminiTTSProvider } from "@/lib/audio/gemini-provider";

describe("Gemini TTS client", () => {
  const prevApiKey = process.env.GEMINI_API_KEY;
  const prevApiVersion = process.env.GEMINI_API_VERSION;

  beforeEach(() => {
    process.env.GEMINI_API_KEY = "AIzaTestKeyForUnitTestsOnly1234567890";
    delete process.env.GEMINI_API_VERSION;
    generateContentMock.mockReset();
    GoogleGenAIMock.mockClear();
  });

  afterEach(() => {
    if (prevApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = prevApiKey;
    }
    if (prevApiVersion === undefined) {
      delete process.env.GEMINI_API_VERSION;
    } else {
      process.env.GEMINI_API_VERSION = prevApiVersion;
    }
  });

  it("uses v1beta API version, enforces v1beta on TTS config, and sends verbatim transcript", async () => {
    const samplePcm = Buffer.from([0x10, 0x00, 0x20, 0x00]).toString("base64");
    generateContentMock.mockResolvedValueOnce({
      candidates: [
        {
          content: {
            parts: [
              {
                inlineData: {
                  data: samplePcm,
                  mimeType: "audio/L16;rate=24000",
                },
              },
            ],
          },
        },
      ],
      usageMetadata: {
        promptTokenCount: 12,
        candidatesTokenCount: 0,
        candidatesTokensDetails: [{ modality: "AUDIO", tokenCount: 50 }],
      },
    });

    const result = await generateGeminiTtsAudio({
      model: "gemini-3.8-flash-lite-tts",
      text: "  I'd rather stay home tonight.  ",
      voiceName: "Kore",
      languageCode: "en",
    });

    expect(GoogleGenAIMock).toHaveBeenCalledWith({
      apiKey: "AIzaTestKeyForUnitTestsOnly1234567890",
      apiVersion: "v1beta",
    });
    expect(generateContentMock).toHaveBeenCalledTimes(1);

    const callArg = generateContentMock.mock.calls[0][0] as {
      model: string;
      contents: Array<{ role: string; parts: Array<{ text: string }> }>;
      config: {
        httpOptions?: { apiVersion?: string };
        responseModalities?: string[];
        speechConfig?: {
          voiceConfig?: { prebuiltVoiceConfig?: { voiceName?: string } };
          languageCode?: string;
        };
      };
    };

    expect(callArg.model).toBe("gemini-3.8-flash-lite-tts");
    expect(callArg.contents[0].parts[0].text).toBe("I'd rather stay home tonight.");
    expect(callArg.config.httpOptions).toEqual({ apiVersion: "v1beta" });
    expect(callArg.config.responseModalities).toEqual(["AUDIO"]);
    expect(callArg.config.speechConfig).toEqual({
      voiceConfig: {
        prebuiltVoiceConfig: { voiceName: "Kore" },
      },
    });
    expect(result.usage.audioOutputTokens).toBe(50);
  });

  it("includes speechConfig.languageCode only for full BCP-47 locale tags", async () => {
    const samplePcm = Buffer.from([0x01, 0x02]).toString("base64");
    generateContentMock.mockResolvedValueOnce({
      candidates: [
        {
          content: {
            parts: [{ inlineData: { data: samplePcm, mimeType: "audio/wav" } }],
          },
        },
      ],
    });

    await generateGeminiTtsAudio({
      model: "gemini-3.8-flash-lite-tts",
      text: "Bom dia!",
      voiceName: "Kore",
      languageCode: "pt-BR",
    });

    const callArg = generateContentMock.mock.calls[0][0] as {
      config: {
        speechConfig?: { languageCode?: string };
      };
    };
    expect(callArg.config.speechConfig?.languageCode).toBe("pt-BR");
  });

  it("wraps raw PCM16 with parsed sample rate and preserves complete WAV bytes in GeminiTTSProvider", async () => {
    const rawPcm = Buffer.from([0x10, 0x00, 0x20, 0x00]).toString("base64");
    generateContentMock.mockResolvedValueOnce({
      candidates: [
        {
          content: {
            parts: [
              {
                inlineData: {
                  data: rawPcm,
                  mimeType: "audio/L16;rate=16000",
                },
              },
            ],
          },
        },
      ],
    });

    const provider = new GeminiTTSProvider("gemini-3.8-flash-lite-tts", "Kore", "en");
    const wavResult = await provider.synthesize("Hello");
    expect(wavResult.extension).toBe("wav");
    expect(wavResult.contentType).toBe("audio/wav");
    expect(wavResult.audioBuffer.byteLength).toBe(48);
    const view = new DataView(wavResult.audioBuffer.buffer);
    expect(view.getUint32(24, true)).toBe(16000);

    // Complete RIFF/WAVE returned directly from Gemini 3.8 TTS passes through unchanged
    const existingWav = wavResult.audioBuffer;
    generateContentMock.mockResolvedValueOnce({
      candidates: [
        {
          content: {
            parts: [
              {
                inlineData: {
                  data: Buffer.from(existingWav).toString("base64"),
                  mimeType: "audio/wav",
                },
              },
            ],
          },
        },
      ],
    });

    const passthrough = await provider.synthesize("Hello again");
    expect(passthrough.audioBuffer).toEqual(existingWav);
  });

  it("parses Google RPC JSON payloads in sanitizeGeminiErrorMessage and redacts keys", () => {
    const rawJson = JSON.stringify({
      error: {
        code: 400,
        message: "Unknown field for key AIzaTestKeyForUnitTestsOnly1234567890",
        status: "INVALID_ARGUMENT",
      },
    });

    const formatted = sanitizeGeminiErrorMessage(new Error(rawJson));
    expect(formatted).toBe(
      "Gemini API error (400 INVALID_ARGUMENT): Unknown field for key [REDACTED_KEY]",
    );
  });
});
