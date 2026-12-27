"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Eye } from "lucide-react";
import { AudioPlayerButton } from "@/components/shared/AudioPlayerButton";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useRefreshOnReturn } from "@/hooks/useRefreshOnReturn";
import { useToast } from "@/hooks/useToast";
import type { ReviewRating } from "@/types/database";
import type { ReviewCardItem } from "@/types/domain";
import { cn } from "@/utils/cn";
import {
  compareTypedAnswer,
  type AnswerComparisonResult,
} from "../lib/answer-comparison";
import { MaskedRichTextRenderer, RichTextRenderer } from "./RichTextRenderer";
import { ReviewSummary } from "./ReviewSummary";

export interface ReviewSessionProps {
  deckName: string;
  deckId?: string;
  initialQueue: ReviewCardItem[];
}

const RATING_CONFIG: {
  rating: ReviewRating;
  label: string;
  shortcut: string;
  accentClass: string;
}[] = [
  {
    rating: "again",
    label: "Again",
    shortcut: "1",
    accentClass: "hover:border-[#F87171]/70 hover:text-[#F87171]",
  },
  {
    rating: "hard",
    label: "Hard",
    shortcut: "2",
    accentClass: "hover:border-[#FBBF24]/70 hover:text-[#FBBF24]",
  },
  {
    rating: "good",
    label: "Good",
    shortcut: "3",
    accentClass: "hover:border-[#4ADE80]/70 hover:text-[#4ADE80]",
  },
  {
    rating: "easy",
    label: "Easy",
    shortcut: "4",
    accentClass: "hover:border-[#60A5FA]/70 hover:text-[#60A5FA]",
  },
];

export function ReviewSession({
  deckName,
  deckId,
  initialQueue,
}: ReviewSessionProps) {
  const { toast } = useToast();
  const [queue, setQueue] = useState<ReviewCardItem[]>(initialQueue);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [comparison, setComparison] = useState<AnswerComparisonResult | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [reloadingQueue, setReloadingQueue] = useState(false);
  const [breakdown, setBreakdown] = useState<Record<ReviewRating, number>>({
    again: 0,
    hard: 0,
    good: 0,
    easy: 0,
  });

  const currentCard = queue[currentIndex] ?? null;
  const sessionDone = queue.length > 0 && currentIndex >= queue.length;
  const totalCount = queue.length;
  const remainingCount = Math.max(0, totalCount - currentIndex);
  const progressPct =
    totalCount > 0 ? Math.round((currentIndex / totalCount) * 100) : 100;

  const handleRevealOrCheck = useCallback(() => {
    if (!currentCard || revealed) return;

    if (currentCard.cardType === "qa") {
      setComparison(compareTypedAnswer(typedAnswer, currentCard.backPlain));
    } else if (currentCard.cardType === "fill_in_blank") {
      const expectedBlank =
        currentCard.typeData.blank_text ?? currentCard.backPlain;
      setComparison(compareTypedAnswer(typedAnswer, expectedBlank));
    } else {
      setComparison(null);
    }

    setRevealed(true);
  }, [currentCard, revealed, typedAnswer]);

  const handleRate = useCallback(
    async (rating: ReviewRating) => {
      if (!currentCard || !revealed || submitting) return;

      setSubmitting(true);
      try {
        const res = await fetch(`/api/flashcards/${currentCard.id}/review`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rating }),
        });

        const payload = (await res.json()) as { error?: string };
        if (!res.ok) {
          throw new Error(payload.error || "Failed to record review.");
        }

        setBreakdown((prev) => ({
          ...prev,
          [rating]: prev[rating] + 1,
        }));
        setCurrentIndex((prev) => prev + 1);
        setRevealed(false);
        setTypedAnswer("");
        setComparison(null);
      } catch (err) {
        toast({
          variant: "error",
          title: "Could not save review",
          description: err instanceof Error ? err.message : undefined,
        });
      } finally {
        setSubmitting(false);
      }
    },
    [currentCard, revealed, submitting, toast],
  );

  const reloadDueQueue = async () => {
    setReloadingQueue(true);
    try {
      const params = new URLSearchParams({ dueOnly: "true" });
      if (deckId) params.set("deckId", deckId);
      const res = await fetch(`/api/flashcards?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load due cards.");
      const data = (await res.json()) as { cards: ReviewCardItem[] };
      setQueue(data.cards);
      setCurrentIndex(0);
      setRevealed(false);
      setTypedAnswer("");
      setComparison(null);
      setBreakdown({ again: 0, hard: 0, good: 0, easy: 0 });
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not refresh queue",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setReloadingQueue(false);
    }
  };

  // Coming back mid-session keeps the current card. Coming back to a finished or
  // empty session loads what is due now instead of showing the old result.
  useRefreshOnReturn(() => {
    if (!currentCard) void reloadDueQueue();
  });

  // Keyboard shortcuts for distraction-free study flow
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if (!currentCard || sessionDone) return;

      if (!revealed) {
        if (event.code === "Space" && !isTyping) {
          event.preventDefault();
          handleRevealOrCheck();
        }
        return;
      }

      if (isTyping) return;
      if (event.key === "1") void handleRate("again");
      else if (event.key === "2") void handleRate("hard");
      else if (event.key === "3") void handleRate("good");
      else if (event.key === "4") void handleRate("easy");
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentCard, sessionDone, revealed, handleRevealOrCheck, handleRate]);

  if (queue.length === 0) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Link
          href="/flashcards"
          className="inline-flex items-center gap-1.5 text-xs text-[#A1A1AA] transition-colors hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Flashcards
        </Link>
        <EmptyState
          title="Nothing to review right now"
          description={
            deckId
              ? `No cards are due today in ${deckName}.`
              : "No cards are due today. Add new cards or come back when the next ones are scheduled."
          }
          action={
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                loading={reloadingQueue}
                onClick={reloadDueQueue}
              >
                Check again
              </Button>
              <Link
                href="/flashcards"
                className="inline-flex h-9 items-center rounded-md border border-[#FFFFFF] bg-[#FFFFFF] px-3.5 text-sm font-medium text-[#090909]"
              >
                Open flashcards
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  if (sessionDone) {
    return (
      <ReviewSummary
        deckName={deckName}
        reviewedCount={totalCount}
        breakdown={breakdown}
        deckId={deckId}
        onContinue={reloadDueQueue}
        continuing={reloadingQueue}
      />
    );
  }

  if (!currentCard) return null;

  const isFillBlank =
    currentCard.cardType === "fill_in_blank" &&
    typeof currentCard.typeData.blank_start === "number" &&
    typeof currentCard.typeData.blank_end === "number";

  const showAudioControl =
    currentCard.cardType !== "fill_in_blank" || revealed;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Top session status bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/flashcards"
          className="inline-flex items-center gap-1.5 text-xs text-[#A1A1AA] transition-colors hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Exit session
        </Link>

        <div className="flex items-center gap-3 text-xs text-[#A1A1AA]">
          <span className="font-medium text-[#F5F5F5]">
            {currentCard.deckName}
          </span>
          <span className="text-[#8A8A93]">·</span>
          <span className="font-mono tabular-nums">
            {remainingCount} remaining
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="space-y-1.5">
        <div className="h-1 w-full overflow-hidden rounded-full bg-[#181818]">
          <div
            className="h-full bg-[#FFFFFF] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="flex justify-between font-mono text-xs tabular-nums text-[#8A8A93]">
          <span>
            Card {currentIndex + 1} of {totalCount}
          </span>
          <span>{progressPct}%</span>
        </div>
        <p className="text-xs text-[#8A8A93]">
          Each rating is saved right away, so you can leave and continue later.
        </p>
      </div>

      {/* Main Flashcard Surface */}
      <div className="rounded-lg border border-[#242424] bg-[#121212] p-6 sm:p-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">
              {currentCard.cardType === "basic"
                ? "Basic Review"
                : currentCard.cardType === "qa"
                  ? "Question & Answer"
                  : "Fill in the Blank"}
            </Badge>
            {currentCard.categories.map((cat) => (
              <Badge key={cat.id} variant="neutral">
                {cat.name}
              </Badge>
            ))}
          </div>

          {showAudioControl ? (
            <AudioPlayerButton
              flashcardId={currentCard.id}
              status={currentCard.audioStatus}
              errorMessage={currentCard.audioError}
            />
          ) : (
            <span className="text-xs text-[#8A8A93]">
              Audio unlocks after checking
            </span>
          )}
        </div>

        {/* Card Front / Prompt */}
        <div className="min-h-[110px] py-2">
          <p className="mb-2 text-xs uppercase tracking-wider text-[#8A8A93]">
            {currentCard.cardType === "qa"
              ? "Question"
              : currentCard.cardType === "fill_in_blank"
                ? revealed
                  ? "Complete sentence"
                  : "Fill in the missing part"
                : "Prompt"}
          </p>

          <div className="text-lg font-medium leading-relaxed text-[#FFFFFF] sm:text-xl">
            {isFillBlank && !revealed ? (
              <MaskedRichTextRenderer
                segments={currentCard.frontContent}
                blankStart={currentCard.typeData.blank_start!}
                blankEnd={currentCard.typeData.blank_end!}
              />
            ) : (
              <RichTextRenderer segments={currentCard.frontContent} />
            )}
          </div>
        </div>

        {/* Typed Input for Q&A and Fill in the Blank */}
        {(currentCard.cardType === "qa" ||
          currentCard.cardType === "fill_in_blank") &&
        !revealed ? (
          <div className="mt-4 space-y-2 border-t border-[#242424] pt-4">
            <label
              htmlFor="kh-review-typed-answer"
              className="block text-xs font-medium text-[#A1A1AA]"
            >
              {currentCard.cardType === "fill_in_blank"
                ? "Type the missing word or phrase"
                : "Type your answer"}
            </label>
            {currentCard.cardType === "qa" ? (
              <textarea
                id="kh-review-typed-answer"
                rows={3}
                value={typedAnswer}
                onChange={(e) => setTypedAnswer(e.target.value)}
                placeholder="Write your answer before checking..."
                className="w-full rounded-md border border-[#242424] bg-[#090909] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#8A8A93] focus:border-[#F5F5F5] focus:outline-none"
              />
            ) : (
              <input
                id="kh-review-typed-answer"
                type="text"
                value={typedAnswer}
                onChange={(e) => setTypedAnswer(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleRevealOrCheck();
                  }
                }}
                placeholder="Missing text..."
                className="h-10 w-full rounded-md border border-[#242424] bg-[#090909] px-3 text-sm text-[#F5F5F5] placeholder:text-[#8A8A93] focus:border-[#F5F5F5] focus:outline-none"
              />
            )}
          </div>
        ) : null}

        {/* Answer Reveal Area */}
        {revealed ? (
          <div className="mt-5 space-y-4 border-t border-[#242424] pt-5">
            {comparison ? (
              <div
                className={cn(
                  "rounded-md border px-3 py-2.5 text-xs",
                  comparison.level === "exact"
                    ? "border-[#4ADE80]/35 bg-[#4ADE80]/10 text-[#4ADE80]"
                    : comparison.level === "close"
                      ? "border-[#FBBF24]/35 bg-[#FBBF24]/10 text-[#FBBF24]"
                      : "border-[#242424] bg-[#181818] text-[#A1A1AA]",
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{comparison.message}</span>
                  {typedAnswer.trim() ? (
                    <span className="font-mono text-xs opacity-90">
                      Your answer: &quot;{typedAnswer.trim()}&quot;
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div>
              <p className="mb-1.5 text-xs uppercase tracking-wider text-[#8A8A93]">
                {currentCard.cardType === "qa"
                  ? "Expected Answer"
                  : currentCard.cardType === "fill_in_blank"
                    ? "Correct Blank"
                    : "Back"}
              </p>

              {currentCard.cardType === "fill_in_blank" ? (
                <div className="space-y-2">
                  <p className="font-mono text-base font-semibold text-[#FFFFFF]">
                    {currentCard.typeData.blank_text}
                  </p>
                  {currentCard.backPlain &&
                  currentCard.backPlain !== currentCard.typeData.blank_text ? (
                    <div className="text-sm text-[#A1A1AA]">
                      <RichTextRenderer segments={currentCard.backContent} />
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="text-base leading-relaxed text-[#E5E5E5]">
                  <RichTextRenderer segments={currentCard.backContent} />
                </div>
              )}
            </div>
          </div>
        ) : null}

        {/* Action / Rating Controls */}
        <div className="mt-6 border-t border-[#242424] pt-5">
          {!revealed ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Button
                variant="primary"
                size="lg"
                onClick={handleRevealOrCheck}
                className="w-full sm:w-auto"
              >
                {currentCard.cardType === "basic" ? (
                  <>
                    <Eye className="h-4 w-4" />
                    Show answer
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    Check answer
                  </>
                )}
              </Button>
              {currentCard.cardType === "basic" ? (
                <span className="hidden text-xs text-[#8A8A93] sm:inline">
                  Press{" "}
                  <kbd className="rounded border border-[#242424] px-1.5 py-0.5 font-mono text-xs">
                    Space
                  </kbd>{" "}
                  to reveal
                </span>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-[#8A8A93]">
                Rate recall difficulty (shortcuts 1–4):
              </p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {RATING_CONFIG.map((item) => {
                  const preview = currentCard.intervalPreviews[item.rating];
                  return (
                    <button
                      key={item.rating}
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleRate(item.rating)}
                      className={cn(
                        "flex cursor-pointer flex-col items-center justify-center rounded-md border border-[#242424] bg-[#181818] px-3 py-2.5 text-center transition-colors disabled:opacity-50",
                        item.accentClass,
                      )}
                    >
                      <span className="text-sm font-medium text-[#F5F5F5]">
                        {item.label}
                      </span>
                      <span className="mt-0.5 font-mono text-xs tabular-nums text-[#8A8A93]">
                        {preview?.label ?? "—"} · [{item.shortcut}]
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
