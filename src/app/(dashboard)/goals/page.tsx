import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { requirePageAuth } from "@/lib/supabase/server";
import { GoalsWorkspace } from "@/features/goals/components/GoalsWorkspace";
import { getGoalsOverview } from "@/features/goals/services/goals.service";

async function GoalsDataLoader() {
  const { supabase, user, timezone } = await requirePageAuth();
  const data = await getGoalsOverview(supabase, user.id, timezone);
  return <GoalsWorkspace initialData={data} />;
}

export default function GoalsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-14 w-full" />
          <div className="grid gap-4 lg:grid-cols-3">
            <Skeleton className="h-44 w-full lg:col-span-2" />
            <Skeleton className="h-44 w-full" />
          </div>
          <Skeleton className="h-56 w-full" />
        </div>
      }
    >
      <GoalsDataLoader />
    </Suspense>
  );
}
