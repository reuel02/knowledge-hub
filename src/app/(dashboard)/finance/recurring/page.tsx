import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { requirePageAuth } from "@/lib/supabase/server";
import { getCurrentFinanceMonthKey } from "@/features/finance/domain/dates";
import { RecurringWorkspace } from "@/features/finance/recurring/components/RecurringWorkspace";
import { listRecurringWorkspaceData } from "@/features/finance/services/recurring.service";

async function RecurringDataLoader() {
  const { supabase, user, timezone } = await requirePageAuth();
  const currentMonthKey = getCurrentFinanceMonthKey(timezone);
  const data = await listRecurringWorkspaceData(
    supabase,
    user.id,
    currentMonthKey,
    timezone,
  );
  return (
    <RecurringWorkspace
      initialData={data}
      currentMonthKey={currentMonthKey}
    />
  );
}

export default function FinanceRecurringPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-14 w-full" />
          <div className="grid gap-6 lg:grid-cols-2">
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
          <Skeleton className="h-56 w-full" />
        </div>
      }
    >
      <RecurringDataLoader />
    </Suspense>
  );
}
