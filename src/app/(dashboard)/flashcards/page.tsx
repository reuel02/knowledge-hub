import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { requirePageAuth } from "@/lib/supabase/server";
import { FlashcardsWorkspace } from "@/features/flashcards/components/FlashcardsWorkspace";
import { listCategories } from "@/features/flashcards/services/categories.service";
import { listDecks } from "@/features/flashcards/services/decks.service";
import { listFlashcards } from "@/features/flashcards/services/flashcards.service";

async function FlashcardsDataLoader() {
  const { supabase, user, timezone } = await requirePageAuth();

  const [decks, categories, cards] = await Promise.all([
    listDecks(supabase, user.id, timezone),
    listCategories(supabase, user.id),
    listFlashcards(supabase, user.id),
  ]);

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
