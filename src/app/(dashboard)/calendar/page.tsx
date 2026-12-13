import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { requirePageAuth } from "@/lib/supabase/server";
import { getLocalToday, parseISODateParts } from "@/utils/dates";
import { CalendarWorkspace } from "@/features/calendar/components/CalendarWorkspace";
import { getCalendarMonthData } from "@/features/calendar/services/calendar.service";

async function CalendarDataLoader() {
  const { supabase, user, timezone } = await requirePageAuth();
  const { year, month } = parseISODateParts(getLocalToday(timezone));
  const initialData = await getCalendarMonthData(
    supabase,
    user.id,
    year,
    month,
    timezone,
  );
  return <CalendarWorkspace initialData={initialData} />;
}

export default function CalendarPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-14 w-full" />
          <div className="grid gap-6 lg:grid-cols-12">
            <Skeleton className="h-96 w-full lg:col-span-8" />
            <Skeleton className="h-96 w-full lg:col-span-4" />
          </div>
        </div>
      }
    >
      <CalendarDataLoader />
    </Suspense>
  );
}
