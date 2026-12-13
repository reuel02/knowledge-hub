import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { requirePageAuth } from "@/lib/supabase/server";
import { FlashcardsWorkspace } from "@/features/flashcards/components/FlashcardsWorkspace";
import { getFlashcardsWorkspaceData } from "@/features/flashcards/services/flashcards.service";

async function FlashcardsDataLoader() {
  const { supabase, user, timezone } = await requirePageAuth();

  const { decks, categories, cards } = await getFlashcardsWorkspaceData(
    supabase,
    user.id,
    timezone,
  );

  return (
    <FlashcardsWorkspace
      initialDecks={decks}
      initialCategories={categories}
      initialCards={cards}
    />
  );
}

export default function FlashcardsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-14 w-full" />
          <div className="grid gap-3 sm:grid-cols-3">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <FlashcardsDataLoader />
    </Suspense>
  );
}
