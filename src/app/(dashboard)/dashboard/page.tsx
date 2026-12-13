import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { requirePageAuth } from "@/lib/supabase/server";
import { DashboardWorkspace } from "@/features/dashboard/components/DashboardWorkspace";
import { getDashboardData } from "@/features/dashboard/services/dashboard.service";

async function DashboardDataLoader() {
  const { supabase, user, timezone } = await requirePageAuth();
  const data = await getDashboardData(supabase, user.id, timezone);
  return <DashboardWorkspace initialData={data} />;
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-14 w-full" />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
          <div className="grid gap-4 lg:grid-cols-12">
            <Skeleton className="h-44 w-full lg:col-span-7" />
            <Skeleton className="h-44 w-full lg:col-span-5" />
          </div>
          <Skeleton className="h-72 w-full" />
        </div>
      }
    >
      <DashboardDataLoader />
    </Suspense>
  );
}
