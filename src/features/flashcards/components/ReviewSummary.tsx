"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import type { ReviewRating } from "@/types/database";

export interface ReviewSummaryProps {
  deckName: string;
  deckId?: string;
  reviewedCount: number;
  breakdown: Record<ReviewRating, number>;
  onContinue: () => void;
  continuing: boolean;
}

type RemainingDue =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; count: number };

const RATING_LABELS: { key: ReviewRating; label: string; colorClass: string }[] = [
  { key: "again", label: "Again", colorClass: "text-[#F87171]" },
  { key: "hard", label: "Hard", colorClass: "text-[#FBBF24]" },
  { key: "good", label: "Good", colorClass: "text-[#4ADE80]" },
  { key: "easy", label: "Easy", colorClass: "text-[#60A5FA]" },
];

export function ReviewSummary({
  deckName,
  deckId,
  reviewedCount,
  breakdown,
  onContinue,
  continuing,
}: ReviewSummaryProps) {
  const [remaining, setRemaining] = useState<RemainingDue>({
    status: "loading",
  });

  // Cards still being learned return to the queue the same day, so a finished
  // round does not always mean the day is finished.
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ dueOnly: "true" });
    if (deckId) params.set("deckId", deckId);

    fetch(`/api/flashcards?${params.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load due cards.");
        const data = (await res.json()) as { cards: unknown[] };
        setRemaining({ status: "ready", count: data.cards.length });
      })
      .catch(() => {
        if (!controller.signal.aborted) setRemaining({ status: "error" });
      });

    return () => controller.abort();
  }, [deckId]);

  const hasMore = remaining.status === "ready" && remaining.count > 0;
  const dayIsDone = remaining.status === "ready" && remaining.count === 0;

  return (
    <div className="mx-auto max-w-xl rounded-lg border border-[#242424] bg-[#121212] p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#4ADE80]/30 bg-[#4ADE80]/10 text-[#4ADE80]">
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#F5F5F5]">
            {reviewedCount} {reviewedCount === 1 ? "review" : "reviews"} saved
          </h1>
          <p className="text-xs text-[#A1A1AA]">{deckName}</p>
        </div>
      </div>

      <div role="status" className="mt-5 text-sm leading-relaxed text-[#A1A1AA]">
        {remaining.status === "loading" ? (
          <>
            <span className="sr-only">Checking what is left for today</span>
            <Skeleton className="h-5 w-64 max-w-full" />
          </>
        ) : remaining.status === "error" ? (
          "Your reviews are saved, but we could not check what is left for today."
        ) : hasMore ? (
          `${remaining.count} ${remaining.count === 1 ? "card is" : "cards are"} still due today. Cards you are learning come back until they stick.`
        ) : (
          "Nothing else is due today."
        )}
      </div>

      <dl className="mt-5 grid grid-cols-4 divide-x divide-[#242424] border-y border-[#242424]">
        {RATING_LABELS.map((item) => (
          <div key={item.key} className="flex flex-col-reverse px-2 py-4 text-center">
            <dt className="mt-1 text-xs text-[#A1A1AA]">{item.label}</dt>
            <dd
              className={`font-mono text-xl font-semibold tabular-nums ${item.colorClass}`}
            >
              {breakdown[item.key]}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          {hasMore ? (
            <Button variant="primary" onClick={onContinue} loading={continuing}>
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              Continue review ({remaining.count})
            </Button>
          ) : remaining.status === "error" ? (
            <Button variant="secondary" onClick={onContinue} loading={continuing}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Check for due cards
            </Button>
          ) : null}
          <Link
            href="/dashboard"
            className={
              dayIsDone
                ? "inline-flex h-9 items-center justify-center rounded-md border border-[#FFFFFF] bg-[#FFFFFF] px-3.5 text-sm font-medium text-[#090909] transition-colors hover:bg-[#E5E5E5]"
                : "inline-flex h-9 items-center justify-center rounded-md border border-[#242424] bg-[#181818] px-3.5 text-sm text-[#F5F5F5] transition-colors hover:border-[#363636]"
            }
          >
            Go to dashboard
          </Link>
        </div>
        <Link
          href="/flashcards"
          className="inline-flex h-9 items-center justify-center gap-2 text-sm text-[#A1A1AA] transition-colors hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          All flashcards
        </Link>
      </div>
    </div>
  );
}
