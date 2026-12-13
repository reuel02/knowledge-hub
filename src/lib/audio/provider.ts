import { ElevenLabsTTSProvider } from "./elevenlabs-provider";
import { OpenAITTSProvider } from "./openai-provider";
import type { TTSProvider } from "./types";

export interface TTSConfigurationStatus {
  configured: boolean;
  provider: string | null;
  missingRequirements: string[];
}

export function getTTSConfigurationStatus(): TTSConfigurationStatus {
  const provider = process.env.TTS_PROVIDER?.trim().toLowerCase() || "";

  if (!provider) {
    return {
      configured: false,
      provider: null,
      missingRequirements: [
        "Set TTS_PROVIDER=openai (with OPENAI_API_KEY) or TTS_PROVIDER=elevenlabs (with ELEVENLABS_API_KEY) in server environment variables.",
      ],
    };
  }

  if (provider === "openai") {
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      return {
        configured: false,
        provider: "openai",
        missingRequirements: ["OPENAI_API_KEY is missing."],
      };
    }
    return { configured: true, provider: "openai", missingRequirements: [] };
  }

  if (provider === "elevenlabs") {
    const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
    if (!apiKey) {
      return {
        configured: false,
        provider: "elevenlabs",
        missingRequirements: ["ELEVENLABS_API_KEY is missing."],
      };
    }
    return { configured: true, provider: "elevenlabs", missingRequirements: [] };
  }

  return {
    configured: false,
    provider,
    missingRequirements: [
      `Unsupported TTS_PROVIDER="${provider}". Supported values: openai, elevenlabs.`,
    ],
  };
}

export function getTTSProvider(): TTSProvider | null {
  const status = getTTSConfigurationStatus();
  if (!status.configured || !status.provider) {
    return null;
  }

  if (status.provider === "openai") {
    return new OpenAITTSProvider(
      process.env.OPENAI_API_KEY!.trim(),
      process.env.OPENAI_TTS_MODEL?.trim() || "gpt-4o-mini-tts",
      process.env.OPENAI_TTS_VOICE?.trim() || "alloy",
    );
  }

  if (status.provider === "elevenlabs") {
    return new ElevenLabsTTSProvider(
      process.env.ELEVENLABS_API_KEY!.trim(),
      process.env.ELEVENLABS_VOICE_ID?.trim() || "JBFqnCBsd6RMkjVDRZzb",
      process.env.ELEVENLABS_MODEL_ID?.trim() || "eleven_multilingual_v2",
    );
  }

  return null;
}
