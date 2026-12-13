"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckSquare,
  Flame,
  Layers,
  Play,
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
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={`${formatDisplayDate(data.today)} · Central overview of your study routine, consistency, and reviews.`}
        actions={
          <Link
            href="/flashcards/review"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[#FFFFFF] bg-[#FFFFFF] px-3.5 text-sm font-medium text-[#090909] transition-colors hover:bg-[#E5E5E5]"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Start review ({flashcards.dueToday})</span>
          </Link>
        }
      />

      {/* Key Metrics Strip */}
      <section aria-label="Study metrics" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#252525] bg-[#101010] p-4">
          <span className="text-xs text-[#A3A3A3]">Studied Days (Month)</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#FFFFFF]">
              {monthlyGoal.studiedDays}
              {monthlyGoal.targetDays !== null ? (
                <span className="text-sm font-normal text-[#737373]">
                  {" "}
                  / {monthlyGoal.targetDays}
                </span>
              ) : null}
            </span>
            {monthlyGoal.targetDays !== null ? (
              <span className="font-mono text-xs text-[#A3A3A3]">
                {monthlyGoal.percentage}%
              </span>
            ) : null}
          </div>
        </div>

        <div className="rounded-lg border border-[#252525] bg-[#101010] p-4">
          <span className="text-xs text-[#A3A3A3]">Study Streak</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#FFFFFF]">
              {streak.currentStreak}d
            </span>
            <span className="font-mono text-xs text-[#737373]">
              Best {streak.longestStreak}d
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-[#252525] bg-[#101010] p-4">
          <span className="text-xs text-[#A3A3A3]">Today&apos;s Tasks</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#FFFFFF]">
              {data.tasksCompletedToday}
              <span className="text-sm font-normal text-[#737373]">
                {" "}
                / {data.todayTasks.length}
              </span>
            </span>
            <span className="font-mono text-xs text-[#A3A3A3]">
              {data.tasksPendingToday} pending
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-[#252525] bg-[#101010] p-4">
          <span className="text-xs text-[#A3A3A3]">Flashcards</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#FFFFFF]">
              {flashcards.dueToday}{" "}
              <span className="font-sans text-xs font-normal text-[#737373]">
                due
              </span>
            </span>
            <span className="font-mono text-xs text-[#A3A3A3]">
              {flashcards.totalReviewed} reviewed
            </span>
          </div>
        </div>
      </section>

      {/* Monthly Goal + Streak Row */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Monthly Goal */}
        <section className="rounded-lg border border-[#252525] bg-[#101010] p-5 lg:col-span-7">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-medium uppercase tracking-wider text-[#737373]">
                {formatMonthLabel(monthlyGoal.year, monthlyGoal.month)}
              </span>
              <h2 className="mt-0.5 text-base font-semibold text-[#F5F5F5]">
                Monthly Goal
              </h2>
            </div>
            <Link
              href="/goals"
              className="inline-flex items-center gap-1 text-xs text-[#A3A3A3] transition-colors hover:text-[#FFFFFF]"
            >
              <span>Manage goal</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          {monthlyGoal.targetDays === null ? (
            <div className="mt-4 rounded-md border border-dashed border-[#252525] bg-[#090909] p-4">
              <p className="text-xs leading-relaxed text-[#A3A3A3]">
                No study goal set for{" "}
                {formatMonthLabel(monthlyGoal.year, monthlyGoal.month)}. You
                have studied{" "}
                <strong className="font-mono text-[#F5F5F5]">
                  {monthlyGoal.studiedDays}
                </strong>{" "}
                {monthlyGoal.studiedDays === 1 ? "day" : "days"} this month.
              </p>
              <Link
                href="/goals"
                className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-md border border-[#252525] bg-[#161616] px-3 text-xs font-medium text-[#F5F5F5] hover:border-[#363636]"
              >
                <Target className="h-3.5 w-3.5" />
                Set monthly target
              </Link>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-mono text-xl font-semibold tabular-nums text-[#FFFFFF]">
                  {monthlyGoal.studiedDays} / {monthlyGoal.targetDays}{" "}
                  <span className="font-sans text-xs font-normal text-[#A3A3A3]">
                    study days
                  </span>
                </p>
                <span className="font-mono text-sm font-medium text-[#F5F5F5]">
                  {monthlyGoal.percentage}% completed
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[#161616]">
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

              <p className="text-xs text-[#A3A3A3]">
                {monthlyGoal.remainingDays === 0
                  ? "Monthly goal achieved."
                  : `${monthlyGoal.remainingDays} ${monthlyGoal.remainingDays === 1 ? "day" : "days"} remaining to reach your goal.`}
              </p>
            </div>
          )}
        </section>

        {/* Streak Consistency */}
        <section className="rounded-lg border border-[#252525] bg-[#101010] p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#F5F5F5]">Streak</h2>
            <Badge variant={streak.studiedToday ? "success" : "neutral"}>
              <Flame className="h-3 w-3" />
              {streak.studiedToday ? "Studied today" : "Pending today"}
            </Badge>
          </div>

          <div className="mt-4 flex items-baseline gap-6">
            <div>
              <span className="block font-mono text-2xl font-semibold tabular-nums text-[#FFFFFF]">
                {streak.currentStreak}
              </span>
              <span className="text-[11px] text-[#737373]">Current streak</span>
            </div>
            <div>
              <span className="block font-mono text-2xl font-semibold tabular-nums text-[#A3A3A3]">
                {streak.longestStreak}
              </span>
              <span className="text-[11px] text-[#737373]">Personal best</span>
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
                    "h-6 w-full rounded border transition-colors",
                    day.studied
                      ? "border-[#22C55E]/50 bg-[#22C55E]/20"
                      : day.isToday
                        ? "border-[#FFFFFF]/40 bg-[#161616]"
                        : "border-[#252525] bg-[#090909]",
                  )}
                />
                <span
                  className={cn(
                    "font-mono text-[10px]",
                    day.isToday ? "font-semibold text-[#FFFFFF]" : "text-[#737373]",
                  )}
                >
                  {day.label}
                </span>
              </div>
            ))}
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#A3A3A3]">
            {streak.motivationMessage}
          </p>
        </section>
      </div>

      {/* Today's Tasks + Flashcard Review Overview */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Today's Tasks */}
        <section className="rounded-lg border border-[#252525] bg-[#101010] p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#F5F5F5]">
                Today&apos;s Tasks
              </h2>
              <p className="mt-0.5 text-xs text-[#737373]">
                Complete or undo scheduled study tasks directly from here.
              </p>
            </div>
            <Link
              href="/tasks"
              className="inline-flex items-center gap-1 text-xs text-[#A3A3A3] transition-colors hover:text-[#FFFFFF]"
            >
              <span>All tasks</span>
              <ArrowRight className="h-3 w-3" />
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
                  className="inline-flex h-8 items-center rounded-md border border-[#252525] bg-[#161616] px-3 text-xs font-medium text-[#F5F5F5] hover:border-[#363636]"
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

        {/* Flashcard Review Overview */}
        <section className="flex flex-col justify-between rounded-lg border border-[#252525] bg-[#101010] p-5 lg:col-span-5">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#F5F5F5]">
                  Flashcard Review Overview
                </h2>
                <p className="mt-0.5 text-xs text-[#737373]">
                  FSRS spaced repetition queue status.
                </p>
              </div>
              <Link
                href="/flashcards"
                className="inline-flex items-center gap-1 text-xs text-[#A3A3A3] transition-colors hover:text-[#FFFFFF]"
              >
                <span>Library</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-md border border-[#252525] bg-[#090909] p-3">
                <span className="block text-[11px] text-[#737373]">
                  New Cards
                </span>
                <span className="mt-1 block font-mono text-xl font-semibold tabular-nums text-[#3B82F6]">
                  {flashcards.newCards}
                </span>
              </div>
              <div className="rounded-md border border-[#252525] bg-[#090909] p-3">
                <span className="block text-[11px] text-[#737373]">
                  Learning Cards
                </span>
                <span className="mt-1 block font-mono text-xl font-semibold tabular-nums text-[#F59E0B]">
                  {flashcards.learningCards}
                </span>
              </div>
              <div className="rounded-md border border-[#252525] bg-[#090909] p-3">
                <span className="block text-[11px] text-[#737373]">
                  Review Cards
                </span>
                <span className="mt-1 block font-mono text-xl font-semibold tabular-nums text-[#22C55E]">
                  {flashcards.reviewCards}
                </span>
              </div>
              <div className="rounded-md border border-[#252525] bg-[#090909] p-3">
                <span className="block text-[11px] text-[#737373]">
                  Cards Due Today
                </span>
                <span className="mt-1 block font-mono text-xl font-semibold tabular-nums text-[#FFFFFF]">
                  {flashcards.dueToday}
                </span>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between rounded-md border border-[#252525] bg-[#090909] px-3 py-2 text-xs text-[#A3A3A3]">
              <span>Reviewed today</span>
              <span className="font-mono font-medium tabular-nums text-[#F5F5F5]">
                {flashcards.reviewedToday}
              </span>
            </div>
          </div>

          <div className="mt-5 border-t border-[#252525] pt-4">
            <Link
              href="/flashcards/review"
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-[#FFFFFF] bg-[#FFFFFF] px-4 text-sm font-medium text-[#090909] transition-colors hover:bg-[#E5E5E5]"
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
