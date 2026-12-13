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
    <div className="overflow-hidden rounded-lg border border-[#242424] bg-[#121212]">
      <div className="grid grid-cols-7 border-b border-[#242424] bg-[#0E0E0E] text-center">
        {WEEKDAY_HEADERS.map((wd) => (
          <div
            key={wd}
            className="py-2.5 text-xs font-medium uppercase tracking-wider text-[#8A8A93]"
          >
            {wd}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 divide-x divide-y divide-[#242424] border-b border-[#242424]">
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
                "relative flex min-h-[72px] cursor-pointer flex-col justify-between p-2 text-left transition-colors sm:min-h-[86px]",
                !day.inCurrentMonth
                  ? "bg-[#090909]/60 opacity-45 hover:opacity-75"
                  : isSelected
                    ? "bg-[#1D1D1D] ring-1 ring-inset ring-[#FFFFFF]"
                    : day.isToday
                      ? "bg-[#181818] ring-1 ring-inset ring-[#FFFFFF]/45 hover:bg-[#1D1D1D]"
                      : "bg-[#121212] hover:bg-[#181818]",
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
                        : "text-[#8A8A93]",
                  )}
                >
                  {dayNum}
                </span>

                {day.isStudied ? (
                  <span
                    className="h-2 w-2 rounded-full bg-[#4ADE80]"
                    title="Studied day"
                  />
                ) : hasPending ? (
                  <span
                    className="h-2 w-2 rounded-full bg-[#FBBF24]"
                    title="Pending tasks"
                  />
                ) : hasActivity ? (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#8A8A93]"
                    title="Scheduled activity"
                  />
                ) : null}
              </div>

              <div className="mt-1 space-y-0.5 text-xs leading-tight">
                {day.scheduledTasksCount > 0 ? (
                  <div className="truncate font-mono tabular-nums text-[#A1A1AA]">
                    {day.completedTasksCount}/{day.scheduledTasksCount}
                  </div>
                ) : null}
                {day.reviewsCount > 0 ? (
                  <div className="truncate font-mono tabular-nums text-[#8A8A93]">
                    {day.reviewsCount} rev
                  </div>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-xs text-[#A1A1AA]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-[#FFFFFF]/70 bg-[#181818]" />
          Today
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#4ADE80]" />
          Studied day
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#FBBF24]" />
          Pending tasks
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#8A8A93]" />
          Scheduled
        </span>
      </div>
    </div>
  );
}
