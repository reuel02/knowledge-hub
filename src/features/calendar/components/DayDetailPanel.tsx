"use client";

import { CheckCircle2, Layers } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { TaskItem } from "@/features/tasks/components/TaskItem";
import type { CalendarDaySummary, ResolvedTaskOccurrence } from "@/types/domain";
import { formatDisplayDate } from "@/utils/dates";

export interface DayDetailPanelProps {
  day: CalendarDaySummary | null;
  pendingToggleKey: string | null;
  onToggleTask: (occurrence: ResolvedTaskOccurrence) => Promise<void>;
}

export function DayDetailPanel({
  day,
  pendingToggleKey,
  onToggleTask,
}: DayDetailPanelProps) {
  if (!day) {
    return null;
  }

  return (
    <aside className="rounded-lg border border-[#252525] bg-[#101010] p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#252525] pb-4">
        <div>
          <p className="font-mono text-xs text-[#737373]">{day.isoDate}</p>
          <h2 className="mt-0.5 text-base font-semibold text-[#F5F5F5]">
            {formatDisplayDate(day.isoDate)}
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          {day.isToday ? <Badge variant="outline">Today</Badge> : null}
          {day.isStudied ? (
            <Badge variant="success">
              <CheckCircle2 className="h-3 w-3" />
              Studied
            </Badge>
          ) : (
            <Badge variant="neutral">No study logged</Badge>
          )}
        </div>
      </div>

      {/* Tasks for selected date */}
      <div className="mt-5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A3A3A3]">
            Tasks
          </h3>
          <span className="font-mono text-xs text-[#737373]">
            {day.completedTasksCount}/{day.scheduledTasksCount}
          </span>
        </div>

        {day.tasks.length === 0 ? (
          <p className="rounded-md border border-dashed border-[#252525] bg-[#090909] px-3 py-4 text-center text-xs text-[#737373]">
            No tasks scheduled for this date.
          </p>
        ) : (
          <div className="space-y-2">
            {day.tasks.map((occ) => (
              <TaskItem
                key={`${occ.taskId}:${occ.occurrenceDate}`}
                occurrence={occ}
                pendingToggle={
                  pendingToggleKey === `${occ.taskId}:${occ.occurrenceDate}`
                }
                onToggle={onToggleTask}
              />
            ))}
          </div>
        )}
      </div>

      {/* Flashcard Reviews for selected date */}
      <div className="mt-6 space-y-2.5 border-t border-[#252525] pt-5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A3A3A3]">
            Flashcard Reviews
          </h3>
          <span className="inline-flex items-center gap-1 font-mono text-xs text-[#737373]">
            <Layers className="h-3 w-3" />
            {day.reviewsCount}
          </span>
        </div>

        {day.reviewsCount === 0 ? (
          <p className="rounded-md border border-dashed border-[#252525] bg-[#090909] px-3 py-4 text-center text-xs text-[#737373]">
            No flashcards reviewed on this date.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-4 gap-1.5 rounded-md border border-[#252525] bg-[#090909] p-2.5 text-center font-mono text-[11px]">
              <div>
                <span className="block font-semibold text-[#EF4444]">
                  {day.ratingBreakdown.again}
                </span>
                <span className="text-[#737373]">Again</span>
              </div>
              <div>
                <span className="block font-semibold text-[#F59E0B]">
                  {day.ratingBreakdown.hard}
                </span>
                <span className="text-[#737373]">Hard</span>
              </div>
              <div>
                <span className="block font-semibold text-[#22C55E]">
                  {day.ratingBreakdown.good}
                </span>
                <span className="text-[#737373]">Good</span>
              </div>
              <div>
                <span className="block font-semibold text-[#3B82F6]">
                  {day.ratingBreakdown.easy}
                </span>
                <span className="text-[#737373]">Easy</span>
              </div>
            </div>

            <div className="max-h-60 divide-y divide-[#252525] overflow-y-auto rounded-md border border-[#252525] bg-[#090909]">
              {day.reviews.map((rev) => (
                <div key={rev.id} className="px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-[#F5F5F5]">
                      {rev.frontPlain || "Deleted flashcard"}
                    </span>
                    <span className="shrink-0 font-mono uppercase text-[10px] text-[#A3A3A3]">
                      {rev.rating}
                    </span>
                  </div>
                  {rev.deckName ? (
                    <span className="mt-0.5 block text-[11px] text-[#737373]">
                      {rev.deckName}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
