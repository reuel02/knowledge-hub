import React, { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { isGeminiConfigured } from "@/lib/ai/providers/gemini/client";
import { requirePageAuth } from "@/lib/supabase/server";
import { getOrCreateAISettings } from "@/services/ai/ai-budget.service";
import { listModelPricingCatalog } from "@/services/ai/ai-pricing.service";
import { getOrCreateStudyPreferences } from "@/features/ai/settings/services/preferences.service";
import { AISettingsWorkspace } from "@/features/ai/settings/components/AISettingsWorkspace";

async function AISettingsContent() {
  const { supabase, user } = await requirePageAuth();
  const [settings, preferences, pricingCatalog] = await Promise.all([
    getOrCreateAISettings(supabase, user.id),
    getOrCreateStudyPreferences(supabase, user.id),
    listModelPricingCatalog(supabase),
  ]);

  return (
    <AISettingsWorkspace
      apiConfigured={isGeminiConfigured()}
      initialSettings={settings}
      initialPreferences={preferences}
      pricingCatalog={pricingCatalog}
    />
  );
}

export default function AISettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-14 w-72" />
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      }
    >
      <AISettingsContent />
    </Suspense>
  );
}
