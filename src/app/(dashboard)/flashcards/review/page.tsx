import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { requirePageAuth } from "@/lib/supabase/server";
import { ReviewSession } from "@/features/flashcards/components/ReviewSession";
import { listDueFlashcardsForReview } from "@/features/flashcards/services/flashcards.service";

async function ReviewSessionLoader({
  searchParams,
}: {
  searchParams: Promise<{ deckId?: string }>;
}) {
  const { supabase, user, timezone } = await requirePageAuth();
  const params = await searchParams;
  const deckId = params.deckId;

  const [deckRes, queue] = await Promise.all([
    deckId
      ? supabase
          .from("decks")
          .select("name")
          .eq("id", deckId)
          .eq("user_id", user.id)
          .maybeSingle<{ name: string }>()
      : Promise.resolve({ data: null }),
    listDueFlashcardsForReview(supabase, user.id, timezone, deckId),
  ]);

  const deckName = deckId ? deckRes.data?.name ?? "Selected deck" : "All decks";

  return (
    <ReviewSession
      key={deckId ?? "all"}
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
