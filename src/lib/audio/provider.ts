import { isGeminiConfigured } from "@/lib/ai/providers/gemini/client";
import { ElevenLabsTTSProvider } from "./elevenlabs-provider";
import { GeminiTTSProvider } from "./gemini-provider";
import { OpenAITTSProvider } from "./openai-provider";
import type { TTSProvider } from "./types";

export interface TTSConfigurationStatus {
  configured: boolean;
  provider: string | null;
  missingRequirements: string[];
}

export function getTTSConfigurationStatus(): TTSConfigurationStatus {
  const configuredEnv = process.env.TTS_PROVIDER?.trim().toLowerCase() || "";
  const effectiveProvider =
    configuredEnv || (isGeminiConfigured() ? "gemini" : "");

  if (!effectiveProvider) {
    return {
      configured: false,
      provider: null,
      missingRequirements: [
        "Set GEMINI_API_KEY (recommended default TTS) or configure TTS_PROVIDER=openai / elevenlabs in server environment variables.",
      ],
    };
  }

  if (effectiveProvider === "gemini") {
    if (!isGeminiConfigured()) {
      return {
        configured: false,
        provider: "gemini",
        missingRequirements: ["GEMINI_API_KEY is missing."],
      };
    }
    return { configured: true, provider: "gemini", missingRequirements: [] };
  }

  if (effectiveProvider === "openai") {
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

  if (effectiveProvider === "elevenlabs") {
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
    provider: effectiveProvider,
    missingRequirements: [
      `Unsupported TTS_PROVIDER="${effectiveProvider}". Supported values: gemini, openai, elevenlabs.`,
    ],
  };
}

export function getTTSProvider(options?: {
  model?: string;
  voice?: string;
  language?: string;
}): TTSProvider | null {
  const status = getTTSConfigurationStatus();
  if (!status.configured || !status.provider) {
    return null;
  }

  if (status.provider === "gemini") {
    return new GeminiTTSProvider(
      options?.model?.trim() ||
        process.env.GEMINI_MODEL_TTS?.trim() ||
        "gemini-3.8-flash-lite-tts",
      options?.voice?.trim() || process.env.GEMINI_TTS_VOICE?.trim() || "Kore",
      options?.language?.trim() || "en",
    );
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
