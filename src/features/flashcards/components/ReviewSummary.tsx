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
  { key: "again", label: "Again", colorClass: "text-[#F87171]" },
  { key: "hard", label: "Hard", colorClass: "text-[#FBBF24]" },
  { key: "good", label: "Good", colorClass: "text-[#4ADE80]" },
  { key: "easy", label: "Easy", colorClass: "text-[#60A5FA]" },
];

export function ReviewSummary({
  deckName,
  reviewedCount,
  breakdown,
  onRestartSession,
}: ReviewSummaryProps) {
  return (
    <div className="mx-auto max-w-xl rounded-lg border border-[#242424] bg-[#121212] p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#4ADE80]/30 bg-[#4ADE80]/10 text-[#4ADE80]">
          <CheckCircle2 className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#F5F5F5]">
            Session complete
          </h1>
          <p className="text-xs text-[#A1A1AA]">{deckName}</p>
        </div>
      </div>

      <div className="mt-6 border-y border-[#242424] py-4">
        <p className="text-xs uppercase tracking-wider text-[#8A8A93]">
          Cards reviewed
        </p>
        <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-[#FFFFFF]">
          {reviewedCount}
        </p>
      </div>

      <div className="grid grid-cols-2 divide-y divide-[#242424] border-b border-[#242424] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {RATING_LABELS.map((item) => (
          <div key={item.key} className="px-3 py-4 text-center">
            <span
              className={`block font-mono text-xl font-semibold tabular-nums ${item.colorClass}`}
            >
              {breakdown[item.key]}
            </span>
            <span className="mt-1 block text-xs text-[#A1A1AA]">
              {item.label}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/flashcards"
          className="inline-flex h-9 items-center gap-2 rounded-md border border-[#242424] bg-[#181818] px-3.5 text-sm text-[#F5F5F5] transition-colors hover:border-[#2F2F2F] hover:bg-[#1D1D1D]"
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
