import React, { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { isGeminiConfigured } from "@/lib/ai/providers/gemini/client";
import { requirePageAuth } from "@/lib/supabase/server";
import { getBudgetSnapshot } from "@/services/ai/ai-budget.service";
import { listConversations } from "@/services/ai/ai-conversations.service";
import { listSavedAnalyses } from "@/services/ai/study-analytics.service";
import { AIAssistantWorkspace } from "@/features/ai/assistant/components/AIAssistantWorkspace";

async function AIAssistantContent() {
  const { supabase, user, timezone } = await requirePageAuth();

  const [{ settings, snapshot }, conversations, analyses] = await Promise.all([
    getBudgetSnapshot(supabase, user.id, timezone),
    listConversations(supabase, user.id),
    listSavedAnalyses(supabase, user.id),
  ]);

  return (
    <AIAssistantWorkspace
      apiConfigured={isGeminiConfigured()}
      initialSettings={settings}
      initialSnapshot={snapshot}
      initialConversations={conversations}
      initialAnalyses={analyses}
    />
  );
}

export default function AIAssistantPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-14 w-72" />
          <Skeleton className="h-[560px] w-full" />
        </div>
      }
    >
      <AIAssistantContent />
    </Suspense>
  );
}
