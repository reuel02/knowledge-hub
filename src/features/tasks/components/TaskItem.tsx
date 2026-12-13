"use client";

import { Check, Loader2, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import type { ResolvedTaskOccurrence } from "@/types/domain";
import { cn } from "@/utils/cn";

export interface TaskItemProps {
  occurrence: ResolvedTaskOccurrence;
  pendingToggle?: boolean;
  onToggle: (occurrence: ResolvedTaskOccurrence) => Promise<void> | void;
  onEdit?: (taskId: string) => void;
  onDelete?: (taskId: string, title: string) => void;
  showDateLabel?: boolean;
}

export function TaskItem({
  occurrence,
  pendingToggle = false,
  onToggle,
  onEdit,
  onDelete,
  showDateLabel = false,
}: TaskItemProps) {
  const isCompleted = occurrence.status === "completed";

  return (
    <div
      className={cn(
        "flex items-start justify-between gap-3 rounded-md border px-3.5 py-3 transition-colors",
        isCompleted
          ? "border-[#252525]/70 bg-[#090909]"
          : "border-[#252525] bg-[#101010] hover:border-[#363636]",
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <button
          type="button"
          role="checkbox"
          aria-checked={isCompleted}
          aria-label={
            isCompleted
              ? `Undo completion for "${occurrence.title}"`
              : `Mark "${occurrence.title}" as completed`
          }
          disabled={pendingToggle}
          onClick={() => void onToggle(occurrence)}
          className={cn(
            "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer disabled:opacity-50",
            isCompleted
              ? "border-[#22C55E] bg-[#22C55E] text-[#090909]"
              : "border-[#363636] bg-[#161616] text-transparent hover:border-[#FFFFFF]",
          )}
        >
          {pendingToggle ? (
            <Loader2 className="h-3 w-3 animate-spin text-[#F5F5F5]" />
          ) : (
            <Check className="h-3.5 w-3.5 stroke-[2.5]" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "text-sm font-medium leading-snug",
                isCompleted
                  ? "text-[#737373] line-through"
                  : "text-[#F5F5F5]",
              )}
            >
              {occurrence.title}
            </span>
            <Badge variant="neutral">{occurrence.recurrenceSummary}</Badge>
            {showDateLabel ? (
              <span className="font-mono text-[11px] text-[#737373]">
                {occurrence.occurrenceDate}
              </span>
            ) : null}
          </div>

          {occurrence.notes ? (
            <p
              className={cn(
                "mt-1 text-xs leading-relaxed whitespace-pre-wrap",
                isCompleted ? "text-[#525252]" : "text-[#A3A3A3]",
              )}
            >
              {occurrence.notes}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {isCompleted ? (
          <button
            type="button"
            disabled={pendingToggle}
            onClick={() => void onToggle(occurrence)}
            title="Undo completion"
            aria-label={`Undo completion for ${occurrence.title}`}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#A3A3A3] transition-colors hover:bg-[#161616] hover:text-[#F5F5F5] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden sm:inline">Undo</span>
          </button>
        ) : null}

        {onEdit ? (
          <button
            type="button"
            onClick={() => onEdit(occurrence.taskId)}
            className="rounded p-1.5 text-[#737373] transition-colors hover:bg-[#161616] hover:text-[#F5F5F5] cursor-pointer"
            aria-label={`Edit task ${occurrence.title}`}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        ) : null}

        {onDelete ? (
          <button
            type="button"
            onClick={() => onDelete(occurrence.taskId, occurrence.title)}
            className="rounded p-1.5 text-[#737373] transition-colors hover:bg-[#161616] hover:text-[#EF4444] cursor-pointer"
            aria-label={`Delete task ${occurrence.title}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
