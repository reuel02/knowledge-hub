import React, { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { requirePageAuth } from "@/lib/supabase/server";
import { getAIUsageDashboard } from "@/services/ai/ai-budget.service";
import { AIUsageWorkspace } from "@/features/ai/usage/components/AIUsageWorkspace";

async function AIUsageContent() {
  const { supabase, user, timezone } = await requirePageAuth();
  const data = await getAIUsageDashboard(supabase, user.id, timezone);
  return <AIUsageWorkspace initialData={data} />;
}

export default function AIUsagePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-14 w-72" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <AIUsageContent />
    </Suspense>
  );
}
