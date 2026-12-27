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
          <div className="grid gap-6 lg:grid-cols-12">
            <Skeleton className="h-64 w-full lg:col-span-7" />
            <Skeleton className="h-64 w-full lg:col-span-5" />
          </div>
          <div className="grid gap-6 lg:grid-cols-12">
            <Skeleton className="h-44 w-full lg:col-span-7" />
            <Skeleton className="h-44 w-full lg:col-span-5" />
          </div>
        </div>
      }
    >
      <DashboardDataLoader />
    </Suspense>
  );
}
