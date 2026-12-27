"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckSquare,
  Flame,
  Layers,
  Play,
  Sparkles,
  Target,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { useRefreshOnReturn } from "@/hooks/useRefreshOnReturn";
import { useToast } from "@/hooks/useToast";
import { TaskItem } from "@/features/tasks/components/TaskItem";
import type { DashboardData, ResolvedTaskOccurrence } from "@/types/domain";
import { getReviewPrompt } from "../lib/review-prompt";
import { cn } from "@/utils/cn";
import { formatDisplayDate, formatMonthLabel } from "@/utils/dates";

const MAX_DUE_DECKS = 4;

export function DashboardWorkspace({
  initialData,
}: {
  initialData: DashboardData;
}) {
  const { toast } = useToast();
  const [data, setData] = useState<DashboardData>(initialData);
  const [pendingToggleKey, setPendingToggleKey] = useState<string | null>(null);

  const refreshDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard");
      if (!res.ok) throw new Error("Failed to load the latest progress.");
      setData((await res.json()) as DashboardData);
    } catch {
      toast({
        variant: "error",
        title: "Could not refresh your progress",
        description: "The numbers shown may be out of date. Reload to try again.",
      });
    }
  }, [toast]);

  useRefreshOnReturn(() => void refreshDashboard());

  const handleToggleTask = async (occ: ResolvedTaskOccurrence) => {
    const key = `${occ.taskId}:${occ.occurrenceDate}`;
    setPendingToggleKey(key);
    try {
      const res = await fetch("/api/tasks/occurrences/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: occ.taskId,
          occurrenceDate: occ.occurrenceDate,
          completed: occ.status !== "completed",
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to update task.");
      }
      await refreshDashboard();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not update task",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setPendingToggleKey(null);
    }
  };

  const { monthlyGoal, streak, flashcards } = data;
  const reviewPrompt = getReviewPrompt(flashcards);
  const hasDueCards =
    reviewPrompt.state === "start" || reviewPrompt.state === "continue";

  return (
    <div className="space-y-8">
      <PageHeader
        title="Dashboard"
        description={formatDisplayDate(data.today)}
        actions={
          <Link
            href="/ai"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[#242424] bg-[#121212] px-3.5 text-sm font-medium text-[#F5F5F5] transition-colors duration-150 hover:border-[#363636] hover:bg-[#181818]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#A1A1AA]" />
            <span>Ask AI</span>
          </Link>
        }
      />

      {/* What to do now: resume the review queue and today's tasks */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section
          aria-labelledby="review-heading"
          className="flex flex-col rounded-lg border border-[#242424] bg-[#121212] p-5 lg:col-span-7"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="review-heading"
                className="text-lg font-semibold tracking-tight text-[#F5F5F5]"
              >
                {reviewPrompt.title}
              </h2>
              <p className="mt-1 text-sm text-[#A1A1AA]">
                {reviewPrompt.description}
              </p>
            </div>
            {hasDueCards ? (
              <Link
                href="/flashcards"
                className="inline-flex shrink-0 items-center gap-1 py-1 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#FFFFFF]"
              >
                <span>All flashcards</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : null}
          </div>

          <Link
            href={reviewPrompt.href}
            className={cn(
              "mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border px-5 text-sm font-medium transition-colors duration-150 sm:w-auto sm:self-start",
              reviewPrompt.state === "done"
                ? "border-[#242424] bg-[#181818] text-[#F5F5F5] hover:border-[#363636]"
                : "border-[#FFFFFF] bg-[#FFFFFF] text-[#090909] hover:bg-[#E4E4E7]",
            )}
          >
            {hasDueCards ? (
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            ) : (
              <Layers className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{reviewPrompt.actionLabel}</span>
          </Link>

          {flashcards.dueDecks.length > 0 ? (
            <div className="mt-5 border-t border-[#242424] pt-4">
              <h3 className="text-xs font-medium text-[#A1A1AA]">
                {flashcards.dueDecks.length > 1
                  ? "Or review one deck"
                  : "Deck with cards due"}
              </h3>
              <ul className="mt-1 divide-y divide-[#242424]">
                {flashcards.dueDecks.slice(0, MAX_DUE_DECKS).map((deck) => (
                  <li key={deck.id}>
                    <Link
                      href={`/flashcards/review?deckId=${deck.id}`}
                      className="group flex items-center justify-between gap-3 py-2.5 text-sm text-[#F5F5F5]"
                    >
                      <span className="truncate group-hover:underline">
                        {deck.name}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-xs tabular-nums text-[#A1A1AA]">
                        {deck.dueCards} due
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {reviewPrompt.state !== "empty" ? (
            <p className="mt-auto border-t border-[#242424] pt-3 text-xs text-[#8A8A93]">
              Library: {flashcards.newCards} new · {flashcards.learningCards}{" "}
              learning · {flashcards.reviewCards} in review ·{" "}
              {flashcards.totalReviewed} reviews all time
            </p>
          ) : null}
        </section>

        <section className="rounded-lg border border-[#242424] bg-[#121212] p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
                Today&apos;s Tasks
              </h2>
              <p className="mt-0.5 text-xs text-[#8A8A93]">
                {data.todayTasks.length === 0
                  ? "Nothing planned yet."
                  : `${data.tasksCompletedToday} of ${data.todayTasks.length} done`}
              </p>
            </div>
            <Link
              href="/tasks"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#FFFFFF]"
            >
              <span>All tasks</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {data.todayTasks.length === 0 ? (
            <EmptyState
              icon={<CheckSquare className="h-4 w-4" />}
              title="No tasks scheduled for today"
              description="Add a one-off or recurring study task in Tasks to plan your daily routine."
              action={
                <Link
                  href="/tasks"
                  className="inline-flex h-8 items-center rounded-md border border-[#242424] bg-[#181818] px-3 text-xs font-medium text-[#F5F5F5] hover:border-[#363636]"
                >
                  Open Tasks
                </Link>
              }
            />
          ) : (
            <div className="space-y-2">
              {data.todayTasks.map((occ) => (
                <TaskItem
                  key={`${occ.taskId}:${occ.occurrenceDate}`}
                  occurrence={occ}
                  pendingToggle={
                    pendingToggleKey === `${occ.taskId}:${occ.occurrenceDate}`
                  }
                  onToggle={handleToggleTask}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Monthly Goal + Streak Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-lg border border-[#242424] bg-[#121212] p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
              Monthly Goal · {formatMonthLabel(monthlyGoal.year, monthlyGoal.month)}
            </h2>
            <Link
              href="/goals"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#FFFFFF]"
            >
              <span>Manage goal</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {monthlyGoal.targetDays === null ? (
            <div className="mt-4 border-t border-[#242424] pt-4">
              <p className="text-sm leading-relaxed text-[#A1A1AA]">
                No study target set for{" "}
                {formatMonthLabel(monthlyGoal.year, monthlyGoal.month)}. You
                have studied{" "}
                <strong className="font-mono text-[#F5F5F5]">
                  {monthlyGoal.studiedDays}
                </strong>{" "}
                {monthlyGoal.studiedDays === 1 ? "day" : "days"} so far.
              </p>
              <Link
                href="/goals"
                className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-md border border-[#242424] bg-[#181818] px-3 text-xs font-medium text-[#F5F5F5] hover:border-[#363636]"
              >
                <Target className="h-3.5 w-3.5" />
                Set monthly target
              </Link>
            </div>
          ) : (
            <div className="mt-5 space-y-3 border-t border-[#242424] pt-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-mono text-xl font-semibold tabular-nums text-[#FFFFFF]">
                  {monthlyGoal.studiedDays} / {monthlyGoal.targetDays}{" "}
                  <span className="font-sans text-xs font-normal text-[#A1A1AA]">
                    study days
                  </span>
                </p>
                <span className="font-mono text-sm font-medium tabular-nums text-[#F5F5F5]">
                  {monthlyGoal.percentage}% completed
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[#1C1C1C]">
                <div
                  className={cn(
                    "h-full transition-all duration-300",
                    monthlyGoal.status === "completed"
                      ? "bg-[#22C55E]"
                      : "bg-[#FFFFFF]",
                  )}
                  style={{ width: `${monthlyGoal.percentage}%` }}
                />
              </div>

              <p className="text-xs text-[#A1A1AA]">
                {monthlyGoal.remainingDays === 0
                  ? "Monthly goal achieved."
                  : `${monthlyGoal.remainingDays} ${monthlyGoal.remainingDays === 1 ? "day" : "days"} remaining to reach your goal.`}
              </p>
            </div>
          )}
        </section>

        <section className="rounded-lg border border-[#242424] bg-[#121212] p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
              Streak
            </h2>
            <Badge variant={streak.studiedToday ? "success" : "neutral"}>
              <Flame className="h-3 w-3" />
              {streak.studiedToday ? "Studied today" : "Pending today"}
            </Badge>
          </div>

          <div className="mt-4 flex items-baseline gap-8 border-t border-[#242424] pt-4">
            <div>
              <span className="block font-mono text-2xl font-semibold tabular-nums text-[#FFFFFF]">
                {streak.currentStreak}
              </span>
              <span className="text-xs text-[#8A8A93]">Current streak</span>
            </div>
            <div>
              <span className="block font-mono text-2xl font-semibold tabular-nums text-[#A1A1AA]">
                {streak.longestStreak}
              </span>
              <span className="text-xs text-[#8A8A93]">Personal best</span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-7 gap-1.5">
            {streak.last7Days.map((day) => (
              <div
                key={day.isoDate}
                title={`${day.isoDate}: ${day.studied ? "Studied" : "No activity"}`}
                className="flex flex-col items-center gap-1"
              >
                <div
                  className={cn(
                    "h-5 w-full rounded-sm border transition-colors",
                    day.studied
                      ? "border-[#22C55E]/50 bg-[#22C55E]/20"
                      : day.isToday
                        ? "border-[#FFFFFF]/40 bg-[#181818]"
                        : "border-[#242424] bg-[#090909]",
                  )}
                />
                <span
                  className={cn(
                    "font-mono text-xs",
                    day.isToday ? "font-semibold text-[#FFFFFF]" : "text-[#8A8A93]",
                  )}
                >
                  {day.label}
                </span>
              </div>
            ))}
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#A1A1AA]">
            {streak.motivationMessage}
          </p>
        </section>
      </div>
    </div>
  );
}
