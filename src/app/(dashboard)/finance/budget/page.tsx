import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { requirePageAuth } from "@/lib/supabase/server";
import { getCurrentFinanceMonthKey } from "@/features/finance/domain/dates";
import { BudgetWorkspace } from "@/features/finance/budget/components/BudgetWorkspace";
import { getBudgetWorkspaceData } from "@/features/finance/services/budget.service";

async function BudgetDataLoader() {
  const { supabase, user, timezone } = await requirePageAuth();
  const currentMonthKey = getCurrentFinanceMonthKey(timezone);
  const data = await getBudgetWorkspaceData(
    supabase,
    user.id,
    currentMonthKey,
    timezone,
  );
  return (
    <BudgetWorkspace initialData={data} currentMonthKey={currentMonthKey} />
  );
}

export default function FinanceBudgetPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-14 w-full" />
          <div className="grid gap-3 sm:grid-cols-4">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Skeleton className="h-72 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        </div>
      }
    >
      <BudgetDataLoader />
    </Suspense>
  );
}
