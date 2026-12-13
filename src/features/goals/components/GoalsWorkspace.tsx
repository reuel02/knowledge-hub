"use client";

import { useCallback, useState } from "react";
import { Flame, Pencil, Plus, Target, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/hooks/useToast";
import type { GoalsOverviewData } from "@/features/goals/services/goals.service";
import type { MonthlyGoalProgress } from "@/types/domain";
import { cn } from "@/utils/cn";
import { formatMonthLabel, parseISODateParts } from "@/utils/dates";
import { GoalFormModal } from "./GoalFormModal";

const STATUS_META: Record<
  MonthlyGoalProgress["status"],
  { label: string; variant: BadgeVariant }
> = {
  in_progress: { label: "In Progress", variant: "info" },
  completed: { label: "Completed", variant: "success" },
  not_completed: { label: "Not Completed", variant: "danger" },
  unset: { label: "Not Set", variant: "neutral" },
};

export function GoalsWorkspace({
  initialData,
}: {
  initialData: GoalsOverviewData;
}) {
  const { toast } = useToast();
  const [data, setData] = useState<GoalsOverviewData>(initialData);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<{
    id: string;
    year: number;
    month: number;
    targetDays: number;
  } | null>(null);
  const [deletingGoal, setDeletingGoal] = useState<MonthlyGoalProgress | null>(
    null,
  );
  const [deletingLoading, setDeletingLoading] = useState(false);

  const todayParts = parseISODateParts(data.today);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/goals");
    if (res.ok) {
      const next = (await res.json()) as GoalsOverviewData;
      setData(next);
    }
  }, []);

  const handleDeleteGoal = async () => {
    if (!deletingGoal?.id) return;
    setDeletingLoading(true);
    try {
      const res = await fetch(`/api/goals/${deletingGoal.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to delete goal.");
      }
      setDeletingGoal(null);
      toast({ variant: "success", title: "Monthly goal deleted" });
      await refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not delete goal",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeletingLoading(false);
    }
  };

  const currentGoal = data.currentMonthGoal;
  const currentStatus = STATUS_META[currentGoal.status];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Goals"
        description="Define monthly study-day consistency targets and review historical completion."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              if (currentGoal.id && currentGoal.targetDays !== null) {
                setEditingGoal({
                  id: currentGoal.id,
                  year: currentGoal.year,
                  month: currentGoal.month,
                  targetDays: currentGoal.targetDays,
                });
              } else {
                setEditingGoal(null);
              }
              setModalOpen(true);
            }}
          >
            {currentGoal.id ? (
              <>
                <Pencil className="h-3.5 w-3.5" />
                Edit this month&apos;s goal
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                Set monthly goal
              </>
            )}
          </Button>
        }
      />

      {/* Current Month Goal + Streak Summary */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-lg border border-[#252525] bg-[#101010] p-5 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[#737373]">
                {formatMonthLabel(currentGoal.year, currentGoal.month)}
              </p>
              <h2 className="mt-1 text-base font-semibold text-[#F5F5F5]">
                Monthly Goal
              </h2>
            </div>
            <Badge variant={currentStatus.variant}>{currentStatus.label}</Badge>
          </div>

          {currentGoal.targetDays === null ? (
            <div className="mt-5 rounded-md border border-dashed border-[#252525] bg-[#090909] p-5">
              <p className="text-sm text-[#A3A3A3]">
                You have studied{" "}
                <strong className="font-mono text-[#F5F5F5]">
                  {currentGoal.studiedDays}
                </strong>{" "}
                {currentGoal.studiedDays === 1 ? "day" : "days"} so far this
                month. Set a target between 1 and {currentGoal.daysInMonth} days
                to track progress.
              </p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-3"
                onClick={() => {
                  setEditingGoal(null);
                  setModalOpen(true);
                }}
              >
                <Target className="h-3.5 w-3.5" />
                Define {formatMonthLabel(currentGoal.year, currentGoal.month)}{" "}
                goal
              </Button>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-mono text-2xl font-semibold tabular-nums text-[#FFFFFF]">
                  {currentGoal.studiedDays} / {currentGoal.targetDays}{" "}
                  <span className="font-sans text-sm font-normal text-[#A3A3A3]">
                    study days
                  </span>
                </p>
                <span className="font-mono text-sm font-medium tabular-nums text-[#F5F5F5]">
                  {currentGoal.percentage}% completed
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[#161616]">
                <div
                  className={cn(
                    "h-full transition-all duration-300",
                    currentGoal.status === "completed"
                      ? "bg-[#22C55E]"
                      : "bg-[#FFFFFF]",
                  )}
                  style={{ width: `${currentGoal.percentage}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A3A3A3]">
                <span>
                  {currentGoal.remainingDays === 0
                    ? "Monthly target reached."
                    : `${currentGoal.remainingDays} ${currentGoal.remainingDays === 1 ? "day" : "days"} remaining to reach your goal.`}
                </span>
                <span className="font-mono text-[#737373]">
                  Month capacity: {currentGoal.daysInMonth} days
                </span>
              </div>
            </div>
          )}
        </section>

        <section className="rounded-lg border border-[#252525] bg-[#101010] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F5F5F5]">
              Consistency Streak
            </h2>
            <Flame
              className={cn(
                "h-4 w-4",
                data.streak.studiedToday ? "text-[#F59E0B]" : "text-[#525252]",
              )}
              aria-hidden="true"
            />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-md border border-[#252525] bg-[#090909] p-3">
              <span className="block text-[11px] text-[#737373]">
                Current Streak
              </span>
              <span className="mt-1 block font-mono text-2xl font-semibold tabular-nums text-[#FFFFFF]">
                {data.streak.currentStreak}d
              </span>
            </div>
            <div className="rounded-md border border-[#252525] bg-[#090909] p-3">
              <span className="block text-[11px] text-[#737373]">
                Longest Streak
              </span>
              <span className="mt-1 block font-mono text-2xl font-semibold tabular-nums text-[#F5F5F5]">
                {data.streak.longestStreak}d
              </span>
            </div>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-[#A3A3A3]">
            {data.streak.motivationMessage}
          </p>
        </section>
      </div>

      {/* History & Planning */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#A3A3A3]">
              Monthly Goals History
            </h2>
            <p className="mt-0.5 text-xs text-[#737373]">
              Every calendar date counts at most once when you complete a task or
              review flashcards.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setEditingGoal(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Plan another month
          </Button>
        </div>

        {data.history.length === 0 ? (
          <EmptyState
            icon={<Target className="h-5 w-5" />}
            title="No monthly goals recorded yet"
            description="Set a monthly target to begin tracking your consistency across months."
            action={
              <Button
                variant="primary"
                onClick={() => {
                  setEditingGoal(null);
                  setModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Create monthly goal
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-[#252525] rounded-lg border border-[#252525] bg-[#101010]">
            {data.history.map((goal) => {
              const meta = STATUS_META[goal.status];
              return (
                <div
                  key={`${goal.year}-${goal.month}`}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#F5F5F5]">
                        {formatMonthLabel(goal.year, goal.month)}
                      </span>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-[#A3A3A3]">
                      <span>
                        {goal.studiedDays} / {goal.targetDays} study days
                      </span>
                      <span>{goal.percentage}%</span>
                      <span>{goal.remainingDays} remaining</span>
                    </div>

                    <div className="h-1.5 w-full max-w-md overflow-hidden rounded-full bg-[#161616]">
                      <div
                        className={cn(
                          "h-full",
                          goal.status === "completed"
                            ? "bg-[#22C55E]"
                            : goal.status === "not_completed"
                              ? "bg-[#525252]"
                              : "bg-[#FFFFFF]",
                        )}
                        style={{ width: `${goal.percentage}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {goal.id && goal.targetDays !== null ? (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditingGoal({
                              id: goal.id!,
                              year: goal.year,
                              month: goal.month,
                              targetDays: goal.targetDays!,
                            });
                            setModalOpen(true);
                          }}
                          aria-label={`Edit goal for ${formatMonthLabel(goal.year, goal.month)}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDeletingGoal(goal)}
                          className="hover:text-[#EF4444]"
                          aria-label={`Delete goal for ${formatMonthLabel(goal.year, goal.month)}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <GoalFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        defaultYear={todayParts.year}
        defaultMonth={todayParts.month}
        editingGoal={editingGoal}
        onSaved={refresh}
      />

      <ConfirmDialog
        open={Boolean(deletingGoal)}
        onClose={() => setDeletingGoal(null)}
        onConfirm={handleDeleteGoal}
        loading={deletingLoading}
        title="Delete monthly goal"
        description={`Remove the monthly goal for ${
          deletingGoal
            ? formatMonthLabel(deletingGoal.year, deletingGoal.month)
            : ""
        }? Your logged study days will remain intact.`}
      />
    </div>
  );
}
