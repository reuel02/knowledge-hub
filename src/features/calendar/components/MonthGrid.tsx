"use client";

import type { CalendarDaySummary } from "@/types/domain";
import { cn } from "@/utils/cn";
import { parseISODateParts } from "@/utils/dates";

const WEEKDAY_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface MonthGridProps {
  days: CalendarDaySummary[];
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
}

export function MonthGrid({
  days,
  selectedDate,
  onSelectDate,
}: MonthGridProps) {
  return (
    <div className="rounded-lg border border-[#252525] bg-[#101010] p-3 sm:p-4">
      <div className="mb-2 grid grid-cols-7 gap-1.5 text-center">
        {WEEKDAY_HEADERS.map((wd) => (
          <div
            key={wd}
            className="py-1 text-[11px] font-medium uppercase tracking-wider text-[#737373]"
          >
            {wd}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {days.map((day) => {
          const { day: dayNum } = parseISODateParts(day.isoDate);
          const isSelected = day.isoDate === selectedDate;
          const hasPending = day.pendingTasksCount > 0;
          const hasActivity = day.scheduledTasksCount > 0 || day.reviewsCount > 0;

          return (
            <button
              key={day.isoDate}
              type="button"
              onClick={() => onSelectDate(day.isoDate)}
              aria-label={`${day.isoDate}${day.isToday ? " (Today)" : ""}${day.isStudied ? ", studied" : ""}${hasPending ? `, ${day.pendingTasksCount} pending tasks` : ""}`}
              aria-pressed={isSelected}
              className={cn(
                "flex min-h-[66px] flex-col justify-between rounded-md border p-2 text-left transition-colors cursor-pointer sm:min-h-[82px]",
                !day.inCurrentMonth
                  ? "border-transparent bg-[#090909]/40 opacity-45 hover:opacity-75"
                  : isSelected
                    ? "border-[#FFFFFF] bg-[#1C1C1C]"
                    : day.isToday
                      ? "border-[#FFFFFF]/60 bg-[#161616] hover:border-[#FFFFFF]"
                      : "border-[#252525] bg-[#090909] hover:border-[#363636] hover:bg-[#161616]",
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className={cn(
                    "font-mono text-xs tabular-nums",
                    day.isToday
                      ? "font-semibold text-[#FFFFFF]"
                      : day.inCurrentMonth
                        ? "text-[#F5F5F5]"
                        : "text-[#737373]",
                  )}
                >
                  {dayNum}
                </span>

                {/* Studied dot */}
                {day.isStudied ? (
                  <span
                    className="h-2 w-2 rounded-full bg-[#22C55E]"
                    title="Studied day"
                  />
                ) : hasPending ? (
                  <span
                    className="h-2 w-2 rounded-full bg-[#F59E0B]"
                    title="Pending tasks"
                  />
                ) : hasActivity ? (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#525252]"
                    title="Scheduled activity"
                  />
                ) : null}
              </div>

              {/* Compact counters */}
              <div className="mt-1 space-y-0.5 text-[10px] leading-tight">
                {day.scheduledTasksCount > 0 ? (
                  <div className="truncate font-mono text-[#A3A3A3]">
                    {day.completedTasksCount}/{day.scheduledTasksCount} tasks
                  </div>
                ) : null}
                {day.reviewsCount > 0 ? (
                  <div className="truncate font-mono text-[#737373]">
                    {day.reviewsCount} rev
                  </div>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#252525] pt-3 text-[11px] text-[#A3A3A3]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-[#FFFFFF]/70 bg-[#161616]" />
          Today
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
          Studied day
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
          Pending tasks
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#525252]" />
          Scheduled
        </span>
      </div>
    </div>
  );
}
