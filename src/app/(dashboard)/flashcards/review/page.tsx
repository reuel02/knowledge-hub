import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { requirePageAuth } from "@/lib/supabase/server";
import { ReviewSession } from "@/features/flashcards/components/ReviewSession";
import { listDecks } from "@/features/flashcards/services/decks.service";
import { listDueFlashcardsForReview } from "@/features/flashcards/services/flashcards.service";

async function ReviewSessionLoader({
  searchParams,
}: {
  searchParams: Promise<{ deckId?: string }>;
}) {
  const { supabase, user, timezone } = await requirePageAuth();
  const params = await searchParams;
  const deckId = params.deckId;

  const [decks, queue] = await Promise.all([
    listDecks(supabase, user.id, timezone),
    listDueFlashcardsForReview(supabase, user.id, timezone, deckId),
  ]);

  const deckName = deckId
    ? decks.find((d) => d.id === deckId)?.name ?? "Selected Deck"
    : "All Due Decks";

  return (
    <ReviewSession
      deckName={deckName}
      deckId={deckId}
      initialQueue={queue}
    />
  );
}

export default function FlashcardsReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ deckId?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl space-y-5">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-80 w-full" />
        </div>
      }
    >
      <ReviewSessionLoader searchParams={searchParams} />
    </Suspense>
  );
}
