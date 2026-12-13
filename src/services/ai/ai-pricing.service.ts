import type { SupabaseClient } from "@supabase/supabase-js";
import {
  BUILTIN_GEMINI_PRICING_CATALOG,
  resolveModelPricingFromCatalog,
} from "@/lib/ai/pricing/catalog";
import type { AIModelPricingEntry, AIModelTier, AIProviderId } from "@/types/ai";

interface PricingRow {
  provider: string;
  model_id: string;
  tier: string;
  display_name: string;
  input_price_per_million_usd: string | number;
  cached_input_price_per_million_usd: string | number;
  output_price_per_million_usd: string | number;
  audio_output_price_per_million_usd: string | number | null;
  audio_tokens_per_second: number | null;
  effective_from: string;
  effective_until: string | null;
  is_active: boolean;
  source_url: string | null;
  notes: string | null;
}

function mapPricingRow(row: PricingRow): AIModelPricingEntry {
  return {
    provider: (row.provider === "google_gemini"
      ? "google_gemini"
      : "google_gemini") as AIProviderId,
    modelId: row.model_id,
    tier: row.tier as AIModelTier,
    displayName: row.display_name,
    inputPricePerMillionUsd: Number(row.input_price_per_million_usd) || 0,
    cachedInputPricePerMillionUsd:
      Number(row.cached_input_price_per_million_usd) || 0,
    outputPricePerMillionUsd: Number(row.output_price_per_million_usd) || 0,
    audioOutputPricePerMillionUsd:
      row.audio_output_price_per_million_usd !== null
        ? Number(row.audio_output_price_per_million_usd)
        : null,
    audioTokensPerSecond: row.audio_tokens_per_second,
    effectiveFrom: row.effective_from,
    effectiveUntil: row.effective_until,
    isActive: Boolean(row.is_active),
    sourceUrl: row.source_url,
    notes: row.notes,
  };
}

export async function listModelPricingCatalog(
  supabase: SupabaseClient,
): Promise<AIModelPricingEntry[]> {
  const { data, error } = await supabase
    .from("ai_model_pricing")
    .select("*")
    .eq("is_active", true)
    .order("tier", { ascending: true })
    .order("effective_from", { ascending: false });

  if (error || !data || data.length === 0) {
    return BUILTIN_GEMINI_PRICING_CATALOG;
  }

  return (data as PricingRow[]).map(mapPricingRow);
}

export async function resolveEffectiveModelPricing(
  supabase: SupabaseClient,
  modelId: string,
  asOfDateISO: string,
): Promise<AIModelPricingEntry> {
  const catalog = await listModelPricingCatalog(supabase);
  return resolveModelPricingFromCatalog(modelId, catalog, asOfDateISO);
}
