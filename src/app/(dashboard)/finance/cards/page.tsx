import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { requirePageAuth } from "@/lib/supabase/server";
import { getCurrentFinanceMonthKey } from "@/features/finance/domain/dates";
import { listAccounts } from "@/features/finance/services/accounts.service";
import { listCategories } from "@/features/finance/services/categories.service";
import { listCardsWorkspaceData } from "@/features/finance/services/cards.service";
import { CardsWorkspace } from "@/features/finance/cards/components/CardsWorkspace";

async function CardsDataLoader() {
  const { supabase, user, timezone } = await requirePageAuth();
  const currentMonthKey = getCurrentFinanceMonthKey(timezone);

  const [data, allAccounts, allCategories] = await Promise.all([
    listCardsWorkspaceData(supabase, user.id, currentMonthKey, timezone),
    listAccounts(supabase, user.id),
    listCategories(supabase, user.id, { includeArchived: false }),
  ]);

  return (
    <CardsWorkspace
      initialData={data}
      currentMonthKey={currentMonthKey}
      allAccounts={allAccounts}
      allCategories={allCategories}
    />
  );
}

export default function FinanceCardsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-14 w-full" />
          <div className="grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
          <Skeleton className="h-72 w-full" />
        </div>
      }
    >
      <CardsDataLoader />
    </Suspense>
  );
}
