"use client";

import Link from "next/link";
import { ArrowLeft, CheckCircle2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { ReviewRating } from "@/types/database";

export interface ReviewSummaryProps {
  deckName: string;
  reviewedCount: number;
  breakdown: Record<ReviewRating, number>;
  onRestartSession?: () => void;
}

const RATING_LABELS: { key: ReviewRating; label: string; colorClass: string }[] = [
  { key: "again", label: "Again", colorClass: "text-[#EF4444]" },
  { key: "hard", label: "Hard", colorClass: "text-[#F59E0B]" },
  { key: "good", label: "Good", colorClass: "text-[#22C55E]" },
  { key: "easy", label: "Easy", colorClass: "text-[#3B82F6]" },
];

export function ReviewSummary({
  deckName,
  reviewedCount,
  breakdown,
  onRestartSession,
}: ReviewSummaryProps) {
  return (
    <div className="mx-auto max-w-xl rounded-lg border border-[#252525] bg-[#101010] p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/10 text-[#22C55E]">
          <CheckCircle2 className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#F5F5F5]">
            Session complete
          </h1>
          <p className="text-xs text-[#A3A3A3]">{deckName}</p>
        </div>
      </div>

      <div className="mt-6 rounded-md border border-[#252525] bg-[#090909] p-4">
        <p className="text-xs uppercase tracking-wider text-[#737373]">
          Cards reviewed
        </p>
        <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-[#FFFFFF]">
          {reviewedCount}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {RATING_LABELS.map((item) => (
          <div
            key={item.key}
            className="rounded-md border border-[#252525] bg-[#090909] p-3 text-center"
          >
            <span className={`block font-mono text-xl font-semibold tabular-nums ${item.colorClass}`}>
              {breakdown[item.key]}
            </span>
            <span className="mt-1 block text-xs text-[#A3A3A3]">
              {item.label}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#252525] pt-5">
        <Link
          href="/flashcards"
          className="inline-flex h-9 items-center gap-2 rounded-md border border-[#252525] bg-[#161616] px-3.5 text-sm text-[#F5F5F5] transition-colors hover:border-[#363636] hover:bg-[#1C1C1C]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Flashcards
        </Link>

        <div className="flex items-center gap-2">
          {onRestartSession ? (
            <Button variant="secondary" onClick={onRestartSession}>
              <RotateCcw className="h-3.5 w-3.5" />
              Check due again
            </Button>
          ) : null}
          <Link
            href="/dashboard"
            className="inline-flex h-9 items-center rounded-md border border-[#FFFFFF] bg-[#FFFFFF] px-3.5 text-sm font-medium text-[#090909] transition-colors hover:bg-[#E5E5E5]"
          >
            Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
