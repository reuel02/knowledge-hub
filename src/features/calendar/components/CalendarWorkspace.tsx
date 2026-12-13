"use client";

import { useCallback, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/hooks/useToast";
import type { CalendarMonthData, ResolvedTaskOccurrence } from "@/types/domain";
import { formatMonthLabel, parseISODateParts } from "@/utils/dates";
import { DayDetailPanel } from "./DayDetailPanel";
import { MonthGrid } from "./MonthGrid";

export function CalendarWorkspace({
  initialData,
}: {
  initialData: CalendarMonthData;
}) {
  const { toast } = useToast();
  const [data, setData] = useState<CalendarMonthData>(initialData);
  const [selectedDate, setSelectedDate] = useState<string>(initialData.today);
  const [loadingMonth, setLoadingMonth] = useState(false);
  const [pendingToggleKey, setPendingToggleKey] = useState<string | null>(null);

  const fetchMonth = useCallback(
    async (year: number, month: number, nextSelectedDate?: string) => {
      setLoadingMonth(true);
      try {
        const res = await fetch(`/api/calendar?year=${year}&month=${month}`);
        if (!res.ok) throw new Error("Failed to load calendar month.");
        const nextData = (await res.json()) as CalendarMonthData;
        setData(nextData);
        if (nextSelectedDate) {
          setSelectedDate(nextSelectedDate);
        } else {
          const firstInMonth = nextData.days.find((d) => d.inCurrentMonth);
          setSelectedDate(
            nextData.days.some((d) => d.isoDate === nextData.today)
              ? nextData.today
              : firstInMonth?.isoDate ?? nextData.today,
          );
        }
      } catch (err) {
        toast({
          variant: "error",
          title: "Could not load month",
          description: err instanceof Error ? err.message : undefined,
        });
      } finally {
        setLoadingMonth(false);
      }
    },
    [toast],
  );

  const handleNavigateMonth = (delta: number) => {
    const total = data.year * 12 + (data.month - 1) + delta;
    const nextYear = Math.floor(total / 12);
    const nextMonth = ((total % 12) + 12) % 12 + 1;
    void fetchMonth(nextYear, nextMonth);
  };

  const handleGoToday = () => {
    const todayParts = parseISODateParts(data.today);
    void fetchMonth(todayParts.year, todayParts.month, data.today);
  };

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
      await fetchMonth(data.year, data.month, selectedDate);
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

  const selectedDay =
    data.days.find((d) => d.isoDate === selectedDate) ??
    data.days.find((d) => d.inCurrentMonth) ??
    null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar"
        description="Inspect monthly study consistency, scheduled tasks, and flashcard review history."
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={loadingMonth}
              onClick={() => handleNavigateMonth(-1)}
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={loadingMonth}
              onClick={handleGoToday}
            >
              Today
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={loadingMonth}
              onClick={() => handleNavigateMonth(1)}
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight text-[#F5F5F5]">
          {formatMonthLabel(data.year, data.month)}
        </h2>
        <div className="font-mono text-xs tabular-nums text-[#A1A1AA]">
          Studied this month:{" "}
          <strong className="text-[#F5F5F5]">{data.studiedDaysInMonth}</strong>
          {data.goalTargetDays !== null ? ` / ${data.goalTargetDays} days` : " days"}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <MonthGrid
            days={data.days}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
          />
        </div>
        <div className="lg:col-span-4">
          <DayDetailPanel
            day={selectedDay}
            pendingToggleKey={pendingToggleKey}
            onToggleTask={handleToggleTask}
          />
        </div>
      </div>
    </div>
  );
}
