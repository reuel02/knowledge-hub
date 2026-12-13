import {
  GoogleGenAI,
  type Content,
  type FunctionCall,
  type FunctionDeclaration,
  type GenerateContentConfig,
  type GenerateContentResponseUsageMetadata,
  type ModalityTokenCount,
} from "@google/genai";
import { AppError } from "@/lib/supabase/server";
import type { TokenUsageBreakdown } from "@/types/ai";

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;
let cachedApiVersion: string | null = null;

export function getGeminiApiKey(): string | null {
  const raw = process.env.GEMINI_API_KEY?.trim();
  return raw && raw.length > 0 ? raw : null;
}

export function isGeminiConfigured(): boolean {
  return getGeminiApiKey() !== null;
}

export function sanitizeGeminiErrorMessage(err: unknown): string {
  const rawMsg =
    err instanceof Error ? err.message : typeof err === "string" ? err : "Gemini API request failed.";
  const apiKey = getGeminiApiKey();
  let cleaned = rawMsg.replace(/AIza[0-9A-Za-z\-_]{20,}/g, "[REDACTED_KEY]");
  if (apiKey) {
    cleaned = cleaned.split(apiKey).join("[REDACTED_KEY]");
  }

  const jsonStart = cleaned.indexOf("{");
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(cleaned.slice(jsonStart)) as {
        error?: { code?: number; status?: string; message?: string };
      };
      const rpcMessage = parsed?.error?.message?.trim();
      if (rpcMessage) {
        const meta = [parsed.error?.code, parsed.error?.status]
          .filter((v): v is number | string => v !== undefined && v !== "")
          .join(" ");
        return meta ? `Gemini API error (${meta}): ${rpcMessage}` : rpcMessage;
      }
    } catch {
      // Keep cleaned text if substring is not valid JSON
    }
  }

  return cleaned;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new AppError(
      "GEMINI_API_KEY is not configured on the server.",
      503,
      "AI_UNCONFIGURED",
    );
  }

  const apiVersion = process.env.GEMINI_API_VERSION?.trim() || "v1beta";

  if (
    cachedClient &&
    cachedApiKey === apiKey &&
    cachedApiVersion === apiVersion
  ) {
    return cachedClient;
  }

  cachedApiKey = apiKey;
  cachedApiVersion = apiVersion;
  cachedClient = new GoogleGenAI({ apiKey, apiVersion });
  return cachedClient;
}

function extractAudioOutputTokens(
  details: ModalityTokenCount[] | undefined,
): number {
  if (!Array.isArray(details)) {
    return 0;
  }
  let sum = 0;
  for (const item of details) {
    if (String(item.modality).toUpperCase().includes("AUDIO")) {
      sum += item.tokenCount ?? 0;
    }
  }
  return sum;
}

export function normalizeUsageMetadata(
  meta: GenerateContentResponseUsageMetadata | undefined,
): { breakdown: TokenUsageBreakdown; toolUsePromptTokens: number } {
  if (!meta) {
    return {
      breakdown: {
        inputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        thinkingTokens: 0,
        audioOutputTokens: 0,
        totalTokens: 0,
        usageKnown: false,
      },
      toolUsePromptTokens: 0,
    };
  }

  const inputTokens = meta.promptTokenCount ?? 0;
  const cachedInputTokens = meta.cachedContentTokenCount ?? 0;
  const outputTokens = meta.candidatesTokenCount ?? 0;
  const thinkingTokens = meta.thoughtsTokenCount ?? 0;
  const audioOutputTokens = extractAudioOutputTokens(meta.candidatesTokensDetails);
  const toolUsePromptTokens = meta.toolUsePromptTokenCount ?? 0;
  const totalTokens =
    meta.totalTokenCount ??
    inputTokens + toolUsePromptTokens + outputTokens + thinkingTokens;

  return {
    breakdown: {
      inputTokens,
      cachedInputTokens,
      outputTokens,
      thinkingTokens,
      audioOutputTokens,
      totalTokens,
      usageKnown: true,
    },
    toolUsePromptTokens,
  };
}

function isRetryableStatusError(err: unknown): boolean {
  const message =
    err instanceof Error ? err.message : typeof err === "string" ? err : "";
  return (
    /\b429\b/.test(message) ||
    /\b503\b/.test(message) ||
    /RESOURCE_EXHAUSTED/i.test(message) ||
    /UNAVAILABLE/i.test(message) ||
    /rate limit/i.test(message)
  );
}

async function withRetry<T>(
  fn: () => Promise<T>,
  abortSignal?: AbortSignal,
  maxRetries = 1,
): Promise<T> {
  let attempt = 0;
  while (true) {
    if (abortSignal?.aborted) {
      throw new AppError("Request aborted by client.", 499, "AI_ABORTED");
    }
    try {
      return await fn();
    } catch (err) {
      if (abortSignal?.aborted) {
        throw new AppError("Request aborted by client.", 499, "AI_ABORTED");
      }
      if (attempt < maxRetries && isRetryableStatusError(err)) {
        attempt += 1;
        await new Promise((resolve) => setTimeout(resolve, 650 * attempt));
        continue;
      }
      throw new AppError(sanitizeGeminiErrorMessage(err), 502, "GEMINI_ERROR");
    }
  }
}

export interface GeminiGenerateParams {
  model: string;
  contents: Content[];
  systemInstruction?: string;
  maxOutputTokens?: number;
  temperature?: number;
  responseMimeType?: string;
  responseJsonSchema?: unknown;
  tools?: FunctionDeclaration[];
  abortSignal?: AbortSignal;
}

export interface GeminiUnaryResult {
  text: string;
  functionCalls: FunctionCall[];
  modelContent: Content | null;
  usage: TokenUsageBreakdown;
  toolUsePromptTokens: number;
}

export async function generateGeminiUnary(
  params: GeminiGenerateParams,
): Promise<GeminiUnaryResult> {
  const client = getGeminiClient();

  const config: GenerateContentConfig = {
    abortSignal: params.abortSignal,
    maxOutputTokens: params.maxOutputTokens,
    temperature: params.temperature,
    systemInstruction: params.systemInstruction,
    responseMimeType: params.responseMimeType,
    responseJsonSchema: params.responseJsonSchema,
  };

  if (params.tools && params.tools.length > 0) {
    config.tools = [{ functionDeclarations: params.tools }];
  }

  const response = await withRetry(
    () =>
      client.models.generateContent({
        model: params.model,
        contents: params.contents,
        config,
      }),
    params.abortSignal,
  );

  const candidateContent = response.candidates?.[0]?.content ?? null;
  const parts = candidateContent?.parts ?? [];
  const textParts: string[] = [];
  const functionCalls: FunctionCall[] = [];

  for (const part of parts) {
    if (typeof part.text === "string" && !part.thought) {
      textParts.push(part.text);
    }
    if (part.functionCall) {
      functionCalls.push(part.functionCall);
    }
  }

  const normalizedUsage = normalizeUsageMetadata(response.usageMetadata);

  return {
    text: textParts.join(""),
    functionCalls,
    modelContent: candidateContent,
    usage: normalizedUsage.breakdown,
    toolUsePromptTokens: normalizedUsage.toolUsePromptTokens,
  };
}

export interface GeminiStreamChunk {
  textDelta?: string;
  functionCalls?: FunctionCall[];
  modelContent?: Content | null;
  usage?: TokenUsageBreakdown;
  toolUsePromptTokens?: number;
}

export async function* streamGeminiContent(
  params: GeminiGenerateParams,
): AsyncGenerator<GeminiStreamChunk, GeminiUnaryResult, void> {
  const client = getGeminiClient();

  const config: GenerateContentConfig = {
    abortSignal: params.abortSignal,
    maxOutputTokens: params.maxOutputTokens,
    temperature: params.temperature,
    systemInstruction: params.systemInstruction,
    responseMimeType: params.responseMimeType,
    responseJsonSchema: params.responseJsonSchema,
  };

  if (params.tools && params.tools.length > 0) {
    config.tools = [{ functionDeclarations: params.tools }];
  }

  let stream;
  try {
    stream = await client.models.generateContentStream({
      model: params.model,
      contents: params.contents,
      config,
    });
  } catch (err) {
    if (params.abortSignal?.aborted) {
      throw new AppError("Request aborted by client.", 499, "AI_ABORTED");
    }
    throw new AppError(sanitizeGeminiErrorMessage(err), 502, "GEMINI_ERROR");
  }

  let accumulatedText = "";
  const collectedFunctionCalls: FunctionCall[] = [];
  const collectedParts: NonNullable<Content["parts"]> = [];
  let lastUsage: TokenUsageBreakdown = {
    inputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    thinkingTokens: 0,
    audioOutputTokens: 0,
    totalTokens: 0,
    usageKnown: false,
  };
  let lastToolPromptTokens = 0;

  try {
    for await (const chunk of stream) {
      if (params.abortSignal?.aborted) {
        break;
      }

      const candidateParts = chunk.candidates?.[0]?.content?.parts ?? [];
      let textDelta = "";
      const chunkCalls: FunctionCall[] = [];

      for (const part of candidateParts) {
        collectedParts.push(part);
        if (typeof part.text === "string" && !part.thought) {
          textDelta += part.text;
          accumulatedText += part.text;
        }
        if (part.functionCall) {
          chunkCalls.push(part.functionCall);
          collectedFunctionCalls.push(part.functionCall);
        }
      }

      if (chunk.usageMetadata) {
        const normalized = normalizeUsageMetadata(chunk.usageMetadata);
        lastUsage = normalized.breakdown;
        lastToolPromptTokens = normalized.toolUsePromptTokens;
      }

      if (textDelta || chunkCalls.length > 0 || chunk.usageMetadata) {
        yield {
          textDelta: textDelta || undefined,
          functionCalls: chunkCalls.length > 0 ? chunkCalls : undefined,
          usage: chunk.usageMetadata ? lastUsage : undefined,
          toolUsePromptTokens: chunk.usageMetadata
            ? lastToolPromptTokens
            : undefined,
        };
      }
    }
  } catch (err) {
    if (!params.abortSignal?.aborted) {
      throw new AppError(sanitizeGeminiErrorMessage(err), 502, "GEMINI_ERROR");
    }
  }

  const finalContent: Content | null =
    collectedParts.length > 0
      ? { role: "model", parts: collectedParts }
      : null;

  return {
    text: accumulatedText,
    functionCalls: collectedFunctionCalls,
    modelContent: finalContent,
    usage: lastUsage,
    toolUsePromptTokens: lastToolPromptTokens,
  };
}

export interface GeminiTtsResult {
  inlineDataBase64: string;
  mimeType: string;
  usage: TokenUsageBreakdown;
}

export async function generateGeminiTtsAudio(params: {
  model: string;
  text: string;
  voiceName: string;
  languageCode?: string;
  abortSignal?: AbortSignal;
}): Promise<GeminiTtsResult> {
  const client = getGeminiClient();
  const spokenText = params.text.trim();
  if (!spokenText) {
    throw new AppError("Text is required for audio synthesis.", 400, "TTS_EMPTY_TEXT");
  }

  const normalizedLanguage = params.languageCode?.trim();
  const speechConfig: {
    voiceConfig: { prebuiltVoiceConfig: { voiceName: string } };
    languageCode?: string;
  } = {
    voiceConfig: {
      prebuiltVoiceConfig: {
        voiceName: params.voiceName,
      },
    },
  };

  if (normalizedLanguage && /^[a-z]{2,3}-[A-Z]{2}$/.test(normalizedLanguage)) {
    speechConfig.languageCode = normalizedLanguage;
  }

  const response = await withRetry(
    () =>
      client.models.generateContent({
        model: params.model,
        contents: [{ role: "user", parts: [{ text: spokenText }] }],
        config: {
          httpOptions: { apiVersion: "v1beta" },
          abortSignal: params.abortSignal,
          responseModalities: ["AUDIO"],
          speechConfig,
        },
      }),
    params.abortSignal,
  );

  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const audioPart = parts.find((p) => p.inlineData?.data);

  if (!audioPart?.inlineData?.data) {
    throw new AppError(
      "Gemini TTS did not return audio data.",
      502,
      "TTS_EMPTY_RESPONSE",
    );
  }

  const normalized = normalizeUsageMetadata(response.usageMetadata);

  return {
    inlineDataBase64: audioPart.inlineData.data,
    mimeType: audioPart.inlineData.mimeType || "audio/L16;rate=24000",
    usage: normalized.breakdown,
  };
}
