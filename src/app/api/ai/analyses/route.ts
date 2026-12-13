import { NextRequest } from "next/server";
import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { enforceRateLimit } from "@/lib/ai/rate-limit";
import { AppError, requireApiAuth } from "@/lib/supabase/server";
import { getOrCreateAISettings } from "@/services/ai/ai-budget.service";
import { runGuardedGeminiUnary } from "@/services/ai/ai.service";
import {
  computeStudyAnalytics,
  createSavedAnalysis,
  listSavedAnalyses,
} from "@/services/ai/study-analytics.service";

const createAnalysisSchema = z.object({
  periodDays: z.number().int().min(7).max(365).default(30),
  conversationId: z.string().uuid().optional().nullable(),
  title: z.string().trim().max(120).optional(),
  modelPreference: z
    .enum(["auto", "economy", "default", "advanced"])
    .default("auto"),
});

export async function GET() {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const [analyses, snapshot] = await Promise.all([
      listSavedAnalyses(supabase, user.id),
      computeStudyAnalytics(supabase, user.id, timezone, 30),
    ]);
    return jsonOk({ analyses, snapshot });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    enforceRateLimit(user.id, {
      bucketKey: "ai_analyses",
      limit: 6,
      windowMs: 60_000,
    });

    const body: unknown = await req.json().catch(() => ({}));
    const parsed = createAnalysisSchema.parse(body);
    const settings = await getOrCreateAISettings(supabase, user.id);

    if (!settings.useStudyContext) {
      throw new AppError(
        "Study analytics require 'Include study goals, streak & due-card summary' enabled in AI Settings -> Privacy.",
        403,
        "STUDY_CONTEXT_DISABLED",
      );
    }

    const metrics = await computeStudyAnalytics(
      supabase,
      user.id,
      timezone,
      parsed.periodDays,
    );

    const prompt = [
      `Analyze the user's verified ${metrics.periodDays}-day Knowledge Hub study metrics below.`,
      "STRICT RULE: Quote ONLY figures present in this JSON payload. Never invent metrics.",
      "Output crisp Markdown with 3 short sections:",
      "1. **Key Observations** (streak, goal pace, FSRS accuracy vs lapses, task completion)",
      "2. **Bottlenecks** (decks/routines causing friction)",
      "3. **Concrete Next Steps** (3 concise recommendations)",
      "",
      JSON.stringify(metrics, null, 2),
    ].join("\n");

    const aiRes = await runGuardedGeminiUnary(supabase, {
      userId: user.id,
      timeZone: timezone,
      feature: "study_analysis",
      preference: parsed.modelPreference,
      conversationId: parsed.conversationId ?? null,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      maxOutputTokensOverride: 900,
      temperature: 0.2,
      metadata: { periodDays: parsed.periodDays },
    });

    const analysis = await createSavedAnalysis(supabase, user.id, {
      conversationId: parsed.conversationId ?? null,
      title:
        parsed.title?.trim() ||
        `Study Diagnostic (${metrics.periodDays}d ending ${metrics.endDate})`,
      periodDays: metrics.periodDays,
      metricsSnapshot: metrics as unknown as Record<string, unknown>,
      reportMarkdown: aiRes.text,
      model: aiRes.modelId,
    });

    return jsonOk(
      {
        analysis,
        estimatedCostUsd: aiRes.estimatedCostUsd,
      },
      201,
    );
  } catch (err) {
    return jsonError(err);
  }
}
