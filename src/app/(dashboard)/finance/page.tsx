import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { requirePageAuth } from "@/lib/supabase/server";
import { getCurrentFinanceMonthKey } from "@/features/finance/domain/dates";
import { FinanceOverviewWorkspace } from "@/features/finance/dashboard/components/FinanceOverviewWorkspace";
import { getFinanceOverviewData } from "@/features/finance/services/overview.service";

async function FinanceOverviewLoader() {
  const { supabase, user, timezone } = await requirePageAuth();
  const currentMonthKey = getCurrentFinanceMonthKey(timezone);
  const data = await getFinanceOverviewData(
    supabase,
    user.id,
    currentMonthKey,
    timezone,
  );
  return (
    <FinanceOverviewWorkspace
      initialData={data}
      currentMonthKey={currentMonthKey}
    />
  );
}

export default function FinanceOverviewPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-14 w-full" />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
          <Skeleton className="h-36 w-full" />
          <div className="grid gap-6 lg:grid-cols-12">
            <Skeleton className="h-72 w-full lg:col-span-7" />
            <Skeleton className="h-72 w-full lg:col-span-5" />
          </div>
        </div>
      }
    >
      <FinanceOverviewLoader />
    </Suspense>
  );
}
