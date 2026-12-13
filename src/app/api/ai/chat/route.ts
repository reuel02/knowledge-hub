import type { Content } from "@google/genai";
import { NextRequest } from "next/server";
import { z } from "zod";
import { getOrCreateStudyPreferences } from "@/features/ai/settings/services/preferences.service";
import {
  buildSelectiveStudyContext,
  trimConversationHistory,
} from "@/lib/ai/context/builder";
import { buildModeSystemPrompt } from "@/lib/ai/prompts/modes";
import { isGeminiConfigured } from "@/lib/ai/providers/gemini/client";
import { enforceRateLimit } from "@/lib/ai/rate-limit";
import { GEMINI_AGENT_TOOLS } from "@/lib/ai/tools/declarations";
import { jsonError } from "@/lib/api-response";
import { AppError, requireApiAuth } from "@/lib/supabase/server";
import {
  getBudgetSnapshot,
  getOrCreateAISettings,
} from "@/services/ai/ai-budget.service";
import {
  appendConversationMessage,
  createConversation,
  getConversationWithMessages,
  updateConversation,
} from "@/services/ai/ai-conversations.service";
import { executeControlledToolCall } from "@/services/ai/ai-tools.service";
import { runGuardedGeminiStream } from "@/services/ai/ai.service";
import type {
  AIConversationMode,
  AIFeatureKey,
  AIModelPreference,
  AIToolCallTrace,
  TokenUsageBreakdown,
} from "@/types/ai";

const chatRequestSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  message: z.string().trim().min(1, "Message cannot be empty").max(8000),
  mode: z
    .enum([
      "general",
      "english_tutor",
      "flashcard_generator",
      "notes_assistant",
      "study_analyst",
      "study_planner",
    ])
    .optional(),
  modelPreference: z
    .enum(["auto", "economy", "default", "advanced"])
    .optional(),
});

function modeToFeatureKey(mode: AIConversationMode): AIFeatureKey {
  switch (mode) {
    case "english_tutor":
      return "english_tutor";
    case "flashcard_generator":
      return "flashcard_generation";
    case "notes_assistant":
      return "notes_assist";
    case "study_analyst":
      return "study_analysis";
    case "study_planner":
      return "study_planning";
    default:
      return "chat_general";
  }
}

export async function POST(req: NextRequest) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    enforceRateLimit(user.id, {
      bucketKey: "ai_chat",
      limit: 25,
      windowMs: 60_000,
    });

    if (!isGeminiConfigured()) {
      throw new AppError(
        "GEMINI_API_KEY is not configured on the server.",
        503,
        "AI_UNCONFIGURED",
      );
    }

    const body: unknown = await req.json();
    const parsed = chatRequestSchema.parse(body);

    const [settings, preferences] = await Promise.all([
      getOrCreateAISettings(supabase, user.id),
      getOrCreateStudyPreferences(supabase, user.id),
    ]);

    if (!settings.aiEnabled) {
      throw new AppError(
        "AI Assistant is currently disabled in AI Settings.",
        403,
        "AI_DISABLED",
      );
    }

    const existingConv = parsed.conversationId
      ? await getConversationWithMessages(supabase, user.id, parsed.conversationId)
      : null;

    const effectiveMode: AIConversationMode =
      parsed.mode ?? existingConv?.conversation.mode ?? "general";
    const effectivePreference: AIModelPreference =
      parsed.modelPreference ??
      existingConv?.conversation.modelPreference ??
      "auto";

    const conversation =
      existingConv?.conversation ??
      (await createConversation(supabase, user.id, {
        title:
          parsed.message.length > 52
            ? `${parsed.message.slice(0, 49)}...`
            : parsed.message,
        mode: effectiveMode,
        modelPreference: effectivePreference,
      }));

    if (
      existingConv &&
      (parsed.mode !== undefined || parsed.modelPreference !== undefined)
    ) {
      await updateConversation(supabase, user.id, conversation.id, {
        mode: effectiveMode,
        modelPreference: effectivePreference,
      });
    }

    // Persist user message immediately so conversation history never loses prompts on errors/aborts
    const userMessage = await appendConversationMessage(supabase, user.id, {
      conversationId: conversation.id,
      role: "user",
      content: parsed.message,
    });

    const priorHistory = trimConversationHistory(
      existingConv?.messages ?? [],
      14,
      16_000,
    );

    const selectiveContext = await buildSelectiveStudyContext(
      supabase,
      user.id,
      timezone,
      settings,
      preferences,
      effectiveMode,
    );

    const systemInstruction = `${buildModeSystemPrompt(
      effectiveMode,
      preferences.correctionDetailLevel,
    )}\n\n--- WORKSPACE CONTEXT ---\n${selectiveContext}`;

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const sendEvent = (payload: Record<string, unknown>) => {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`),
          );
        };

        let accumulatedText = "";
        const toolTraces: AIToolCallTrace[] = [];
        let lastModelUsed = settings.defaultModel;
        let wasDowngraded = false;
        let downgradeReason: string | null = null;
        let totalCostUsd = 0;
        const aggregatedUsage: TokenUsageBreakdown = {
          inputTokens: 0,
          cachedInputTokens: 0,
          outputTokens: 0,
          thinkingTokens: 0,
          audioOutputTokens: 0,
          totalTokens: 0,
          usageKnown: false,
        };

        const loopContents: Content[] = [
          ...priorHistory,
          { role: "user", parts: [{ text: parsed.message }] },
        ];

        try {
          const maxIterations = Math.min(
            12,
            Math.max(1, settings.maxAgentIterations),
          );

          for (let step = 0; step < maxIterations; step += 1) {
            if (req.signal.aborted) break;

            const gen = runGuardedGeminiStream(supabase, {
              userId: user.id,
              timeZone: timezone,
              feature: modeToFeatureKey(effectiveMode),
              preference: effectivePreference,
              conversationId: conversation.id,
              contents: loopContents,
              systemInstruction,
              tools: GEMINI_AGENT_TOOLS,
              abortSignal: req.signal,
              metadata: { mode: effectiveMode, step },
            });

            let stepResult:
              | Awaited<ReturnType<typeof gen.next>>
              | undefined;
            while (true) {
              const next = await gen.next();
              if (next.done) {
                stepResult = next;
                break;
              }
              if (next.value.textDelta) {
                accumulatedText += next.value.textDelta;
                sendEvent({ type: "text", delta: next.value.textDelta });
              }
            }

            const finalVal = stepResult?.value;
            if (!finalVal) break;

            lastModelUsed = finalVal.modelId;
            if (finalVal.wasDowngraded) {
              wasDowngraded = true;
              downgradeReason = finalVal.downgradeReason;
            }
            totalCostUsd += finalVal.estimatedCostUsd;
            if (finalVal.usage.usageKnown) {
              aggregatedUsage.usageKnown = true;
              aggregatedUsage.inputTokens += finalVal.usage.inputTokens;
              aggregatedUsage.cachedInputTokens +=
                finalVal.usage.cachedInputTokens;
              aggregatedUsage.outputTokens += finalVal.usage.outputTokens;
              aggregatedUsage.thinkingTokens += finalVal.usage.thinkingTokens;
              aggregatedUsage.totalTokens += finalVal.usage.totalTokens;
            }

            if (step === 0) {
              sendEvent({
                type: "meta",
                conversationId: conversation.id,
                userMessageId: userMessage.id,
                model: lastModelUsed,
                wasDowngraded,
                downgradeReason,
              });
            }

            if (req.signal.aborted) break;

            const calls = finalVal.functionCalls;
            if (!calls || calls.length === 0) {
              break;
            }

            // Append model turn containing functionCall + any thoughtSignature
            if (finalVal.modelContent) {
              loopContents.push(finalVal.modelContent);
            }

            const functionResponseParts: NonNullable<Content["parts"]> = [];
            for (const call of calls) {
              const toolName = call.name ?? "unknown_tool";
              const args =
                call.args && typeof call.args === "object" ? call.args : {};

              const executed = await executeControlledToolCall(supabase, {
                userId: user.id,
                timeZone: timezone,
                settings,
                conversationId: conversation.id,
                toolName,
                args,
              });

              toolTraces.push(executed.trace);
              sendEvent({
                type: "tool",
                trace: executed.trace,
                proposal: executed.createdProposal ?? null,
              });

              functionResponseParts.push({
                functionResponse: {
                  id: call.id,
                  name: toolName,
                  response: { output: executed.responseForModel },
                },
              });
            }

            loopContents.push({
              role: "user",
              parts: functionResponseParts,
            });
          }

          const wasAborted = req.signal.aborted;
          const savedMessage = await appendConversationMessage(
            supabase,
            user.id,
            {
              conversationId: conversation.id,
              role: "assistant",
              content:
                accumulatedText.trim().length > 0
                  ? accumulatedText
                  : wasAborted
                    ? "(Generation stopped by user before output was received.)"
                    : "Action completed.",
              model: lastModelUsed,
              status: wasAborted ? "partial" : "complete",
              toolCalls: toolTraces.length > 0 ? toolTraces : null,
              usage: {
                ...aggregatedUsage,
                estimatedCostUsd: totalCostUsd,
              },
            },
          );

          const { snapshot } = await getBudgetSnapshot(
            supabase,
            user.id,
            timezone,
          );

          if (!wasAborted) {
            sendEvent({
              type: "done",
              conversationId: conversation.id,
              message: savedMessage,
              snapshot,
            });
          }
        } catch (err) {
          const isAbort = req.signal.aborted;
          const errMessage =
            err instanceof Error ? err.message : "Failed to generate reply.";
          const errCode =
            err instanceof AppError ? err.code : "AI_CHAT_ERROR";

          let partialSaved = false;
          if (accumulatedText.trim().length > 0 || isAbort) {
            await appendConversationMessage(supabase, user.id, {
              conversationId: conversation.id,
              role: "assistant",
              content:
                accumulatedText.trim().length > 0
                  ? accumulatedText
                  : "(Generation stopped before response completed.)",
              model: lastModelUsed,
              status: "partial",
              toolCalls: toolTraces.length > 0 ? toolTraces : null,
              usage: {
                ...aggregatedUsage,
                estimatedCostUsd: totalCostUsd,
              },
            }).catch(() => undefined);
            partialSaved = true;
          }

          if (!isAbort) {
            sendEvent({
              type: "error",
              code: errCode,
              error: errMessage,
              partialSaved,
              conversationId: conversation.id,
            });
          }
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
