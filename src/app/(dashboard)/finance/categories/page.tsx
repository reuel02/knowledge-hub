import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { requirePageAuth } from "@/lib/supabase/server";
import { CategoriesWorkspace } from "@/features/finance/categories/components/CategoriesWorkspace";
import { listCategories } from "@/features/finance/services/categories.service";

async function CategoriesDataLoader() {
  const { supabase, user } = await requirePageAuth();
  const categories = await listCategories(supabase, user.id, {
    includeArchived: true,
  });
  return <CategoriesWorkspace initialCategories={categories} />;
}

export default function FinanceCategoriesPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-14 w-full" />
          <div className="grid gap-6 lg:grid-cols-2">
            <Skeleton className="h-80 w-full" />
            <Skeleton className="h-80 w-full" />
          </div>
        </div>
      }
    >
      <CategoriesDataLoader />
    </Suspense>
  );
}
