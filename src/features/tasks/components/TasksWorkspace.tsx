"use client";

import { useCallback, useState } from "react";
import { CheckSquare, Pencil, Plus, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/hooks/useToast";
import { formatRecurrenceSummary } from "@/lib/recurrence/engine";
import type { TaskRow } from "@/types/database";
import type { ResolvedTaskOccurrence } from "@/types/domain";
import { cn } from "@/utils/cn";
import { addDaysToISODate, formatShortDate } from "@/utils/dates";
import { TaskFormModal } from "./TaskFormModal";
import { TaskItem } from "./TaskItem";

type TaskViewTab = "today" | "upcoming" | "definitions" | "history";

export interface TasksWorkspaceProps {
  today: string;
  initialTodayOccurrences: ResolvedTaskOccurrence[];
  initialUpcomingOccurrences: ResolvedTaskOccurrence[];
  initialHistoryOccurrences: ResolvedTaskOccurrence[];
  initialDefinitions: TaskRow[];
}

export function TasksWorkspace({
  today,
  initialTodayOccurrences,
  initialUpcomingOccurrences,
  initialHistoryOccurrences,
  initialDefinitions,
}: TasksWorkspaceProps) {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<TaskViewTab>("today");

  const [todayOccurrences, setTodayOccurrences] = useState<
    ResolvedTaskOccurrence[]
  >(initialTodayOccurrences);
  const [upcomingOccurrences, setUpcomingOccurrences] = useState<
    ResolvedTaskOccurrence[]
  >(initialUpcomingOccurrences);
  const [historyOccurrences, setHistoryOccurrences] = useState<
    ResolvedTaskOccurrence[]
  >(initialHistoryOccurrences);
  const [definitions, setDefinitions] = useState<TaskRow[]>(initialDefinitions);

  const [pendingToggleKey, setPendingToggleKey] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskRow | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [deletingLoading, setDeletingLoading] = useState(false);

  const refreshAll = useCallback(async () => {
    const upcomingEnd = addDaysToISODate(today, 6);
    const historyStart = addDaysToISODate(today, -30);

    const [todayRes, upcomingRes, historyRes, defsRes] = await Promise.all([
      fetch(`/api/tasks?start=${today}&end=${today}`),
      fetch(`/api/tasks?start=${today}&end=${upcomingEnd}`),
      fetch(`/api/tasks?start=${historyStart}&end=${today}`),
      fetch("/api/tasks?view=definitions"),
    ]);

    if (todayRes.ok) {
      const data = (await todayRes.json()) as {
        occurrences: ResolvedTaskOccurrence[];
      };
      setTodayOccurrences(data.occurrences);
    }
    if (upcomingRes.ok) {
      const data = (await upcomingRes.json()) as {
        occurrences: ResolvedTaskOccurrence[];
      };
      setUpcomingOccurrences(data.occurrences);
    }
    if (historyRes.ok) {
      const data = (await historyRes.json()) as {
        occurrences: ResolvedTaskOccurrence[];
      };
      setHistoryOccurrences(data.occurrences);
    }
    if (defsRes.ok) {
      const data = (await defsRes.json()) as { tasks: TaskRow[] };
      setDefinitions(data.tasks);
    }
  }, [today]);

  const handleToggleOccurrence = async (occ: ResolvedTaskOccurrence) => {
    const key = `${occ.taskId}:${occ.occurrenceDate}`;
    const nextCompleted = occ.status !== "completed";
    setPendingToggleKey(key);
    try {
      const res = await fetch("/api/tasks/occurrences/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: occ.taskId,
          occurrenceDate: occ.occurrenceDate,
          completed: nextCompleted,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to update task.");
      }
      await refreshAll();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not update task status",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setPendingToggleKey(null);
    }
  };

  const handleEditById = (taskId: string) => {
    const found = definitions.find((t) => t.id === taskId) ?? null;
    if (!found) return;
    setEditingTask(found);
    setModalOpen(true);
  };

  const handleToggleActive = async (task: TaskRow) => {
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !task.is_active }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to update task state.");
      }
      toast({
        variant: "success",
        title: task.is_active ? "Task paused" : "Task reactivated",
      });
      await refreshAll();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not update task",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    setDeletingLoading(true);
    try {
      const res = await fetch(`/api/tasks/${deletingTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to delete task.");
      }
      setDeletingTarget(null);
      toast({ variant: "success", title: "Task deleted" });
      await refreshAll();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not delete task",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeletingLoading(false);
    }
  };

  const completedTodayCount = todayOccurrences.filter(
    (o) => o.status === "completed",
  ).length;
  const pendingTodayCount = todayOccurrences.length - completedTodayCount;

  // Group upcoming occurrences by date
  const upcomingGrouped = upcomingOccurrences.reduce<
    Record<string, ResolvedTaskOccurrence[]>
  >((acc, occ) => {
    acc[occ.occurrenceDate] = acc[occ.occurrenceDate] ?? [];
    acc[occ.occurrenceDate].push(occ);
    return acc;
  }, {});

  const historyCompleted = historyOccurrences
    .filter((o) => o.status === "completed")
    .sort((a, b) => b.occurrenceDate.localeCompare(a.occurrenceDate));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tasks"
        description="Plan one-off study tasks and recurring study routines with per-occurrence history."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setEditingTask(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            New task
          </Button>
        }
      />

      {/* Tabs + today summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242424] pb-3">
        <div className="flex flex-wrap gap-1.5" role="tablist">
          {(
            [
              { id: "today", label: `Today (${todayOccurrences.length})` },
              { id: "upcoming", label: "Upcoming (7d)" },
              { id: "definitions", label: `All Tasks (${definitions.length})` },
              { id: "history", label: `History (${historyCompleted.length})` },
            ] as { id: TaskViewTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
                activeTab === tab.id
                  ? "border-[#FFFFFF] bg-[#FFFFFF] text-[#090909]"
                  : "border-[#242424] bg-[#121212] text-[#A1A1AA] hover:text-[#F5F5F5]",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-[#A1A1AA]">
          <span>
            Done: <strong className="text-[#4ADE80]">{completedTodayCount}</strong>
          </span>
          <span>
            Pending: <strong className="text-[#F5F5F5]">{pendingTodayCount}</strong>
          </span>
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === "today" ? (
        todayOccurrences.length === 0 ? (
          <EmptyState
            icon={<CheckSquare className="h-5 w-5" />}
            title="No tasks scheduled for today"
            description="Create a one-off task or recurring study habit to structure your day."
            action={
              <Button
                variant="primary"
                onClick={() => {
                  setEditingTask(null);
                  setModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Create task
              </Button>
            }
          />
        ) : (
          <div className="space-y-2">
            {todayOccurrences.map((occ) => (
              <TaskItem
                key={`${occ.taskId}:${occ.occurrenceDate}`}
                occurrence={occ}
                pendingToggle={
                  pendingToggleKey === `${occ.taskId}:${occ.occurrenceDate}`
                }
                onToggle={handleToggleOccurrence}
                onEdit={handleEditById}
                onDelete={(id, title) => setDeletingTarget({ id, title })}
              />
            ))}
          </div>
        )
      ) : null}

      {activeTab === "upcoming" ? (
        Object.keys(upcomingGrouped).length === 0 ? (
          <EmptyState
            title="No upcoming occurrences in the next 7 days"
            description="Active one-off and recurring tasks within the next week appear here."
          />
        ) : (
          <div className="space-y-6">
            {Object.entries(upcomingGrouped)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([dateISO, items]) => (
                <section key={dateISO} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                      {dateISO === today
                        ? `Today · ${formatShortDate(dateISO)}`
                        : formatShortDate(dateISO)}
                    </h2>
                    <span className="font-mono text-xs tabular-nums text-[#8A8A93]">
                      {dateISO}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {items.map((occ) => (
                      <TaskItem
                        key={`${occ.taskId}:${occ.occurrenceDate}`}
                        occurrence={occ}
                        pendingToggle={
                          pendingToggleKey ===
                          `${occ.taskId}:${occ.occurrenceDate}`
                        }
                        onToggle={handleToggleOccurrence}
                        onEdit={handleEditById}
                        onDelete={(id, title) =>
                          setDeletingTarget({ id, title })
                        }
                      />
                    ))}
                  </div>
                </section>
              ))}
          </div>
        )
      ) : null}

      {activeTab === "definitions" ? (
        definitions.length === 0 ? (
          <EmptyState
            title="No task definitions yet"
            description="Create your first study task to manage one-off deadlines and recurring habits."
            action={
              <Button
                variant="primary"
                onClick={() => {
                  setEditingTask(null);
                  setModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Create task
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-[#242424] rounded-lg border border-[#242424] bg-[#121212]">
            {definitions.map((task) => (
              <div
                key={task.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-[#F5F5F5]">
                      {task.title}
                    </span>
                    <Badge variant={task.is_active ? "success" : "neutral"}>
                      {task.is_active ? "Active" : "Paused"}
                    </Badge>
                    <Badge variant="outline">
                      {formatRecurrenceSummary(
                        task.recurrence_type,
                        task.recurrence_config,
                      )}
                    </Badge>
                  </div>
                  {task.notes ? (
                    <p className="text-xs text-[#A1A1AA]">{task.notes}</p>
                  ) : null}
                  <p className="font-mono text-xs tabular-nums text-[#8A8A93]">
                    Start: {task.start_date}
                    {task.end_date ? ` · End: ${task.end_date}` : ""}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleToggleActive(task)}
                  >
                    {task.is_active ? "Pause" : "Activate"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditingTask(task);
                      setModalOpen(true);
                    }}
                    aria-label={`Edit ${task.title}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setDeletingTarget({ id: task.id, title: task.title })
                    }
                    className="hover:text-[#F87171]"
                    aria-label={`Delete ${task.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : null}

      {activeTab === "history" ? (
        historyCompleted.length === 0 ? (
          <EmptyState
            title="No completed occurrences in the last 30 days"
            description="Completed tasks across your routine appear here, preserving per-date execution history."
          />
        ) : (
          <div className="space-y-2">
            {historyCompleted.map((occ) => (
              <TaskItem
                key={`${occ.taskId}:${occ.occurrenceDate}`}
                occurrence={occ}
                showDateLabel
                pendingToggle={
                  pendingToggleKey === `${occ.taskId}:${occ.occurrenceDate}`
                }
                onToggle={handleToggleOccurrence}
              />
            ))}
          </div>
        )
      ) : null}

      <TaskFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        defaultStartDate={today}
        editingTask={editingTask}
        onSaved={refreshAll}
      />

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        onClose={() => setDeletingTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deletingLoading}
        title="Delete task"
        description={`Delete "${deletingTarget?.title ?? ""}" and its occurrence history?`}
      />
    </div>
  );
}
