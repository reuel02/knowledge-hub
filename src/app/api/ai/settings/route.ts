import { NextRequest } from "next/server";
import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { isGeminiConfigured } from "@/lib/ai/providers/gemini/client";
import { requireApiAuth } from "@/lib/supabase/server";
import { getOrCreateStudyPreferences } from "@/features/ai/settings/services/preferences.service";
import {
  getOrCreateAISettings,
  updateAISettings,
} from "@/services/ai/ai-budget.service";
import { listModelPricingCatalog } from "@/services/ai/ai-pricing.service";

const updateSettingsSchema = z.object({
  aiEnabled: z.boolean().optional(),
  economyModel: z.string().trim().min(3).max(80).optional(),
  defaultModel: z.string().trim().min(3).max(80).optional(),
  advancedModel: z.string().trim().min(3).max(80).optional(),
  ttsModel: z.string().trim().min(3).max(80).optional(),
  ttsVoice: z.string().trim().min(2).max(40).optional(),
  advancedModelEnabled: z.boolean().optional(),
  ttsEnabled: z.boolean().optional(),
  monthlyCreditsUsd: z.number().finite().min(0).max(5000).optional(),
  monthlyBudgetUsd: z.number().finite().min(0).max(5000).optional(),
  safetyReserveUsd: z.number().finite().min(0).max(1000).optional(),
  budgetMode: z.enum(["fixed", "adaptive"]).optional(),
  dailyBudgetOverrideUsd: z
    .number()
    .finite()
    .min(0)
    .max(500)
    .nullable()
    .optional(),
  defaultMaxOutputTokens: z.number().int().min(64).max(8192).optional(),
  maxAgentIterations: z.number().int().min(1).max(12).optional(),
  autoGenerateAudio: z.boolean().optional(),
  useStudyContext: z.boolean().optional(),
  useNotesContext: z.boolean().optional(),
  useFlashcardsContext: z.boolean().optional(),
});

export async function GET() {
  try {
    const { supabase, user } = await requireApiAuth();
    const [settings, preferences, pricingCatalog] = await Promise.all([
      getOrCreateAISettings(supabase, user.id),
      getOrCreateStudyPreferences(supabase, user.id),
      listModelPricingCatalog(supabase),
    ]);

    return jsonOk({
      apiConfigured: isGeminiConfigured(),
      settings,
      preferences,
      pricingCatalog,
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await req.json();
    const parsed = updateSettingsSchema.parse(body);

    const settings = await updateAISettings(supabase, user.id, parsed);
    return jsonOk({
      apiConfigured: isGeminiConfigured(),
      settings,
    });
  } catch (err) {
    return jsonError(err);
  }
}
