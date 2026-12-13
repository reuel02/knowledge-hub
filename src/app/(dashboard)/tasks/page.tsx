import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { requirePageAuth } from "@/lib/supabase/server";
import { addDaysToISODate, getLocalToday } from "@/utils/dates";
import { TasksWorkspace } from "@/features/tasks/components/TasksWorkspace";
import {
  getTaskOccurrencesForRange,
  listTaskDefinitions,
} from "@/features/tasks/services/tasks.service";

async function TasksDataLoader() {
  const { supabase, user, timezone } = await requirePageAuth();
  const today = getLocalToday(timezone);
  const upcomingEnd = addDaysToISODate(today, 6);
  const historyStart = addDaysToISODate(today, -30);

  const [todayOcc, upcomingOcc, historyOcc, definitions] = await Promise.all([
    getTaskOccurrencesForRange(supabase, user.id, today, today),
    getTaskOccurrencesForRange(supabase, user.id, today, upcomingEnd),
    getTaskOccurrencesForRange(supabase, user.id, historyStart, today),
    listTaskDefinitions(supabase, user.id),
  ]);

  return (
    <TasksWorkspace
      today={today}
      initialTodayOccurrences={todayOcc}
      initialUpcomingOccurrences={upcomingOcc}
      initialHistoryOccurrences={historyOcc}
      initialDefinitions={definitions}
    />
  );
}

export default function TasksPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-10 w-80" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      }
    >
      <TasksDataLoader />
    </Suspense>
  );
}
