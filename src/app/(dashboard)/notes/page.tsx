import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { requirePageAuth } from "@/lib/supabase/server";
import { NotesWorkspace } from "@/features/notes/components/NotesWorkspace";
import {
  listNotebooks,
  listNotes,
} from "@/features/notes/services/notes.service";

async function NotesDataLoader() {
  const { supabase, user } = await requirePageAuth();
  const [notebooks, notes] = await Promise.all([
    listNotebooks(supabase, user.id),
    listNotes(supabase, user.id),
  ]);

  return (
    <NotesWorkspace initialNotebooks={notebooks} initialNotes={notes} />
  );
}

export default function NotesPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-5">
          <Skeleton className="h-14 w-full" />
          <div className="grid gap-4 lg:grid-cols-12">
            <Skeleton className="h-[540px] w-full lg:col-span-3" />
            <Skeleton className="h-[540px] w-full lg:col-span-9" />
          </div>
        </div>
      }
    >
      <NotesDataLoader />
    </Suspense>
  );
}
