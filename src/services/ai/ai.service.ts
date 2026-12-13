import type { Content, FunctionCall, FunctionDeclaration } from "@google/genai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { selectModelForFeature } from "@/lib/ai/models/router";
import {
  calculateTokenCost,
  estimateWorstCaseTextCostUsd,
} from "@/lib/ai/pricing/calculator";
import {
  generateGeminiUnary,
  isGeminiConfigured,
  streamGeminiContent,
  type GeminiStreamChunk,
} from "@/lib/ai/providers/gemini/client";
import { AppError } from "@/lib/supabase/server";
import type {
  AIBudgetSnapshot,
  AIFeatureKey,
  AIModelPreference,
  AISettingsRecord,
  TokenUsageBreakdown,
} from "@/types/ai";
import {
  finalizeBudgetReservation,
  getBudgetSnapshot,
  logAIUsage,
  reserveBudgetAtomically,
} from "./ai-budget.service";
import { resolveEffectiveModelPricing } from "./ai-pricing.service";

export interface PreparedAIExecution {
  settings: AISettingsRecord;
  snapshot: AIBudgetSnapshot;
  modelId: string;
  tier: string;
  wasDowngraded: boolean;
  downgradeReason: string | null;
  maxOutputTokens: number;
  reservationId: string;
  pricingSnapshot: Record<string, unknown>;
  calculateAndCommit: (params: {
    usage: TokenUsageBreakdown;
    toolUsePromptTokens?: number;
    status: "completed" | "aborted" | "failed";
    metadata?: Record<string, unknown>;
  }) => Promise<number>;
}

/**
 * Single centralized gateway for every Gemini call (text, structured output, tools, streaming).
 * Enforces API configuration check, AI enablement check, deterministic model routing,
 * atomic pre-flight budget reservation, post-call exact cost calculation, and ledger persistence.
 */
export async function prepareGuardedAIExecution(
  supabase: SupabaseClient,
  params: {
    userId: string;
    timeZone: string;
    feature: AIFeatureKey;
    preference?: AIModelPreference;
    conversationId?: string | null;
    estimatedInputChars: number;
    maxOutputTokensOverride?: number;
    shortActionHint?: boolean;
  },
): Promise<PreparedAIExecution> {
  if (!isGeminiConfigured()) {
    throw new AppError(
      "AI features require GEMINI_API_KEY configured on the server.",
      503,
      "AI_UNCONFIGURED",
    );
  }

  const { settings, snapshot } = await getBudgetSnapshot(
    supabase,
    params.userId,
    params.timeZone,
  );

  if (!settings.aiEnabled) {
    throw new AppError(
      "AI Assistant is currently disabled in AI Settings.",
      403,
      "AI_DISABLED",
    );
  }

  const routed = selectModelForFeature({
    feature: params.feature,
    preference: params.preference,
    settings,
    budget: snapshot,
    shortActionHint: params.shortActionHint,
  });

  const pricing = await resolveEffectiveModelPricing(
    supabase,
    routed.modelId,
    snapshot.usageDate,
  );

  const maxOutputTokens = Math.min(
    8192,
    Math.max(
      128,
      params.maxOutputTokensOverride ?? settings.defaultMaxOutputTokens,
    ),
  );

  const worstCaseCostUsd = estimateWorstCaseTextCostUsd(
    pricing,
    params.estimatedInputChars,
    maxOutputTokens,
  );

  const reservation = await reserveBudgetAtomically(supabase, {
    userId: params.userId,
    timeZone: params.timeZone,
    feature: params.feature,
    model: routed.modelId,
    estimatedCostUsd: worstCaseCostUsd,
    settings,
  });

  if (!reservation.allowed || !reservation.reservationId) {
    const code =
      reservation.reason === "monthly_limit"
        ? "AI_MONTHLY_BUDGET_REACHED"
        : "AI_DAILY_BUDGET_REACHED";
    const msg =
      reservation.reason === "monthly_limit"
        ? "Monthly AI operational budget reached ($1.00 safety reserve protected). Stage 1 features remain fully available."
        : "Daily AI budget limit reached. Try again tomorrow or adjust budget mode in AI Settings.";
    throw new AppError(msg, 429, code);
  }

  const reservationId = reservation.reservationId;
  const pricingSnapshot: Record<string, unknown> = {
    provider: pricing.provider,
    modelId: pricing.modelId,
    tier: pricing.tier,
    inputPricePerMillionUsd: pricing.inputPricePerMillionUsd,
    cachedInputPricePerMillionUsd: pricing.cachedInputPricePerMillionUsd,
    outputPricePerMillionUsd: pricing.outputPricePerMillionUsd,
    effectiveFrom: pricing.effectiveFrom,
    effectiveUntil: pricing.effectiveUntil,
  };

  let finalized = false;

  const calculateAndCommit = async (commitParams: {
    usage: TokenUsageBreakdown;
    toolUsePromptTokens?: number;
    status: "completed" | "aborted" | "failed";
    metadata?: Record<string, unknown>;
  }): Promise<number> => {
    if (finalized) return 0;
    finalized = true;

    const costResult = commitParams.usage.usageKnown
      ? calculateTokenCost(
          pricing,
          commitParams.usage,
          commitParams.toolUsePromptTokens ?? 0,
        ).estimatedCostUsd
      : commitParams.status === "failed"
        ? 0
        : Math.min(worstCaseCostUsd, 0.0005);

    await finalizeBudgetReservation(supabase, {
      reservationId,
      actualCostUsd: costResult,
      status: commitParams.status === "failed" ? "released" : "committed",
    });

    await logAIUsage(supabase, {
      userId: params.userId,
      reservationId,
      periodKey: snapshot.periodKey,
      usageDate: snapshot.usageDate,
      feature: params.feature,
      model: routed.modelId,
      conversationId: params.conversationId,
      usage: commitParams.usage,
      estimatedCostUsd: costResult,
      status: commitParams.status,
      pricingSnapshot,
      metadata: commitParams.metadata,
    });

    return costResult;
  };

  return {
    settings,
    snapshot,
    modelId: routed.modelId,
    tier: routed.tier,
    wasDowngraded: routed.wasDowngraded,
    downgradeReason: routed.downgradeReason,
    maxOutputTokens,
    reservationId,
    pricingSnapshot,
    calculateAndCommit,
  };
}

export interface RunGuardedUnaryResult {
  text: string;
  functionCalls: FunctionCall[];
  modelContent: Content | null;
  usage: TokenUsageBreakdown;
  estimatedCostUsd: number;
  modelId: string;
  wasDowngraded: boolean;
  downgradeReason: string | null;
}

export async function runGuardedGeminiUnary(
  supabase: SupabaseClient,
  params: {
    userId: string;
    timeZone: string;
    feature: AIFeatureKey;
    preference?: AIModelPreference;
    conversationId?: string | null;
    contents: Content[];
    systemInstruction?: string;
    temperature?: number;
    maxOutputTokensOverride?: number;
    responseMimeType?: string;
    responseJsonSchema?: unknown;
    tools?: FunctionDeclaration[];
    shortActionHint?: boolean;
    abortSignal?: AbortSignal;
    metadata?: Record<string, unknown>;
  },
): Promise<RunGuardedUnaryResult> {
  const inputChars =
    (params.systemInstruction?.length ?? 0) +
    JSON.stringify(params.contents).length;

  const execution = await prepareGuardedAIExecution(supabase, {
    userId: params.userId,
    timeZone: params.timeZone,
    feature: params.feature,
    preference: params.preference,
    conversationId: params.conversationId,
    estimatedInputChars: inputChars,
    maxOutputTokensOverride: params.maxOutputTokensOverride,
    shortActionHint: params.shortActionHint,
  });

  try {
    const result = await generateGeminiUnary({
      model: execution.modelId,
      contents: params.contents,
      systemInstruction: params.systemInstruction,
      maxOutputTokens: execution.maxOutputTokens,
      temperature: params.temperature,
      responseMimeType: params.responseMimeType,
      responseJsonSchema: params.responseJsonSchema,
      tools: params.tools,
      abortSignal: params.abortSignal,
    });

    const estimatedCostUsd = await execution.calculateAndCommit({
      usage: result.usage,
      toolUsePromptTokens: result.toolUsePromptTokens,
      status: "completed",
      metadata: params.metadata,
    });

    return {
      text: result.text,
      functionCalls: result.functionCalls,
      modelContent: result.modelContent,
      usage: result.usage,
      estimatedCostUsd,
      modelId: execution.modelId,
      wasDowngraded: execution.wasDowngraded,
      downgradeReason: execution.downgradeReason,
    };
  } catch (err) {
    const isAbort = params.abortSignal?.aborted === true;
    await execution.calculateAndCommit({
      usage: {
        inputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        thinkingTokens: 0,
        audioOutputTokens: 0,
        totalTokens: 0,
        usageKnown: false,
      },
      status: isAbort ? "aborted" : "failed",
      metadata: {
        ...(params.metadata ?? {}),
        error: err instanceof Error ? err.message : "Unknown error",
      },
    });
    throw err;
  }
}

export async function* runGuardedGeminiStream(
  supabase: SupabaseClient,
  params: {
    userId: string;
    timeZone: string;
    feature: AIFeatureKey;
    preference?: AIModelPreference;
    conversationId?: string | null;
    contents: Content[];
    systemInstruction?: string;
    temperature?: number;
    maxOutputTokensOverride?: number;
    tools?: FunctionDeclaration[];
    shortActionHint?: boolean;
    abortSignal?: AbortSignal;
    metadata?: Record<string, unknown>;
  },
): AsyncGenerator<
  GeminiStreamChunk,
  {
    text: string;
    functionCalls: FunctionCall[];
    modelContent: Content | null;
    usage: TokenUsageBreakdown;
    estimatedCostUsd: number;
    modelId: string;
    wasDowngraded: boolean;
    downgradeReason: string | null;
  },
  void
> {
  const inputChars =
    (params.systemInstruction?.length ?? 0) +
    JSON.stringify(params.contents).length;

  const execution = await prepareGuardedAIExecution(supabase, {
    userId: params.userId,
    timeZone: params.timeZone,
    feature: params.feature,
    preference: params.preference,
    conversationId: params.conversationId,
    estimatedInputChars: inputChars,
    maxOutputTokensOverride: params.maxOutputTokensOverride,
    shortActionHint: params.shortActionHint,
  });

  let finalText = "";
  let finalCalls: FunctionCall[] = [];
  let finalModelContent: Content | null = null;
  let finalUsage: TokenUsageBreakdown = {
    inputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    thinkingTokens: 0,
    audioOutputTokens: 0,
    totalTokens: 0,
    usageKnown: false,
  };
  let finalToolPromptTokens = 0;

  try {
    const stream = streamGeminiContent({
      model: execution.modelId,
      contents: params.contents,
      systemInstruction: params.systemInstruction,
      maxOutputTokens: execution.maxOutputTokens,
      temperature: params.temperature,
      tools: params.tools,
      abortSignal: params.abortSignal,
    });

    while (true) {
      const next = await stream.next();
      if (next.done) {
        finalText = next.value.text;
        finalCalls = next.value.functionCalls;
        finalModelContent = next.value.modelContent;
        finalUsage = next.value.usage;
        finalToolPromptTokens = next.value.toolUsePromptTokens;
        break;
      }

      if (next.value.usage) {
        finalUsage = next.value.usage;
      }
      if (next.value.toolUsePromptTokens !== undefined) {
        finalToolPromptTokens = next.value.toolUsePromptTokens;
      }
      if (next.value.textDelta) {
        finalText += next.value.textDelta;
      }
      yield next.value;
    }

    const estimatedCostUsd = await execution.calculateAndCommit({
      usage: finalUsage,
      toolUsePromptTokens: finalToolPromptTokens,
      status: params.abortSignal?.aborted ? "aborted" : "completed",
      metadata: params.metadata,
    });

    return {
      text: finalText,
      functionCalls: finalCalls,
      modelContent: finalModelContent,
      usage: finalUsage,
      estimatedCostUsd,
      modelId: execution.modelId,
      wasDowngraded: execution.wasDowngraded,
      downgradeReason: execution.downgradeReason,
    };
  } catch (err) {
    const isAbort = params.abortSignal?.aborted === true;
    await execution.calculateAndCommit({
      usage: finalUsage,
      toolUsePromptTokens: finalToolPromptTokens,
      status: isAbort ? "aborted" : "failed",
      metadata: {
        ...(params.metadata ?? {}),
        error: err instanceof Error ? err.message : "Unknown stream error",
      },
    });
    throw err;
  }
}
