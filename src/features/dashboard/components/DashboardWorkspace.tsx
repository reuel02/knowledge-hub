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
import { useToast } from "@/hooks/useToast";
import { TaskItem } from "@/features/tasks/components/TaskItem";
import type { DashboardData, ResolvedTaskOccurrence } from "@/types/domain";
import { cn } from "@/utils/cn";
import { formatDisplayDate, formatMonthLabel } from "@/utils/dates";

export function DashboardWorkspace({
  initialData,
}: {
  initialData: DashboardData;
}) {
  const { toast } = useToast();
  const [data, setData] = useState<DashboardData>(initialData);
  const [pendingToggleKey, setPendingToggleKey] = useState<string | null>(null);

  const refreshDashboard = useCallback(async () => {
    const res = await fetch("/api/dashboard");
    if (res.ok) {
      const next = (await res.json()) as DashboardData;
      setData(next);
    }
  }, []);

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

  return (
    <div className="space-y-8">
      <PageHeader
        title="Dashboard"
        description={`${formatDisplayDate(data.today)} · Study routine, consistency, and spaced repetition overview.`}
        actions={
          <>
            <Link
              href="/ai"
              className="inline-flex h-9 items-center gap-2 rounded-md border border-[#242424] bg-[#121212] px-3.5 text-sm font-medium text-[#F5F5F5] transition-colors duration-150 hover:border-[#363636] hover:bg-[#181818]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#A1A1AA]" />
              <span>Ask AI</span>
            </Link>
            <Link
              href="/flashcards/review"
              className="inline-flex h-9 items-center gap-2 rounded-md border border-[#FFFFFF] bg-[#FFFFFF] px-3.5 text-sm font-medium text-[#090909] transition-colors duration-150 hover:bg-[#E4E4E7]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Start review ({flashcards.dueToday})</span>
            </Link>
          </>
        }
      />

      {/* Unified Key Metrics Bar (flat hairline dividers, no nested card clutter) */}
      <section
        aria-label="Study metrics"
        className="grid divide-y divide-[#242424] rounded-lg border border-[#242424] bg-[#121212] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4"
      >
        <div className="p-4">
          <span className="block text-xs font-medium text-[#A1A1AA]">
            Studied Days (Month)
          </span>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#FFFFFF]">
              {monthlyGoal.studiedDays}
              {monthlyGoal.targetDays !== null ? (
                <span className="text-sm font-normal text-[#8A8A93]">
                  {" "}
                  / {monthlyGoal.targetDays}
                </span>
              ) : null}
            </span>
            {monthlyGoal.targetDays !== null ? (
              <span className="font-mono text-xs tabular-nums text-[#A1A1AA]">
                {monthlyGoal.percentage}%
              </span>
            ) : null}
          </div>
        </div>

        <div className="p-4">
          <span className="block text-xs font-medium text-[#A1A1AA]">
            Study Streak
          </span>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#FFFFFF]">
              {streak.currentStreak}d
            </span>
            <span className="font-mono text-xs tabular-nums text-[#8A8A93]">
              Best {streak.longestStreak}d
            </span>
          </div>
        </div>

        <div className="p-4">
          <span className="block text-xs font-medium text-[#A1A1AA]">
            Today&apos;s Tasks
          </span>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#FFFFFF]">
              {data.tasksCompletedToday}
              <span className="text-sm font-normal text-[#8A8A93]">
                {" "}
                / {data.todayTasks.length}
              </span>
            </span>
            <span className="font-mono text-xs tabular-nums text-[#A1A1AA]">
              {data.tasksPendingToday} pending
            </span>
          </div>
        </div>

        <div className="p-4">
          <span className="block text-xs font-medium text-[#A1A1AA]">
            Flashcards
          </span>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#FFFFFF]">
              {flashcards.dueToday}{" "}
              <span className="font-sans text-xs font-normal text-[#8A8A93]">
                due
              </span>
            </span>
            <span className="font-mono text-xs tabular-nums text-[#A1A1AA]">
              {flashcards.totalReviewed} reviewed
            </span>
          </div>
        </div>
      </section>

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

      {/* Today's Tasks + Flashcard Review Overview */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-lg border border-[#242424] bg-[#121212] p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
                Today&apos;s Tasks
              </h2>
              <p className="mt-0.5 text-xs text-[#8A8A93]">
                Complete or undo scheduled study tasks directly from here.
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

        <section className="flex flex-col justify-between rounded-lg border border-[#242424] bg-[#121212] p-5 lg:col-span-5">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
                  Flashcard Review Overview
                </h2>
                <p className="mt-0.5 text-xs text-[#8A8A93]">
                  FSRS spaced repetition queue status.
                </p>
              </div>
              <Link
                href="/flashcards"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#FFFFFF]"
              >
                <span>Library</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 divide-x divide-y divide-[#242424] border-y border-[#242424]">
              <div className="py-3 pr-3">
                <span className="block text-xs text-[#8A8A93]">New Cards</span>
                <span className="mt-1 block font-mono text-xl font-semibold tabular-nums text-[#60A5FA]">
                  {flashcards.newCards}
                </span>
              </div>
              <div className="py-3 pl-3">
                <span className="block text-xs text-[#8A8A93]">
                  Learning Cards
                </span>
                <span className="mt-1 block font-mono text-xl font-semibold tabular-nums text-[#FBBF24]">
                  {flashcards.learningCards}
                </span>
              </div>
              <div className="py-3 pr-3">
                <span className="block text-xs text-[#8A8A93]">
                  Review Cards
                </span>
                <span className="mt-1 block font-mono text-xl font-semibold tabular-nums text-[#4ADE80]">
                  {flashcards.reviewCards}
                </span>
              </div>
              <div className="py-3 pl-3">
                <span className="block text-xs text-[#8A8A93]">
                  Cards Due Today
                </span>
                <span className="mt-1 block font-mono text-xl font-semibold tabular-nums text-[#FFFFFF]">
                  {flashcards.dueToday}
                </span>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between text-xs text-[#A1A1AA]">
              <span>Reviewed today</span>
              <span className="font-mono font-medium tabular-nums text-[#F5F5F5]">
                {flashcards.reviewedToday}
              </span>
            </div>
          </div>

          <div className="mt-5 border-t border-[#242424] pt-4">
            <Link
              href="/flashcards/review"
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-[#FFFFFF] bg-[#FFFFFF] px-4 text-sm font-medium text-[#090909] transition-colors hover:bg-[#E4E4E7]"
            >
              <Layers className="h-4 w-4" />
              <span>
                {flashcards.dueToday > 0
                  ? `Start Review Session (${flashcards.dueToday} due)`
                  : "Start Review Session"}
              </span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
