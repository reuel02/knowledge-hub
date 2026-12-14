"use client";

import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  addMonthsToMonthKey,
  formatMonthKeyLabel,
  isValidMonthKey,
} from "../domain/dates";

export interface MonthSelectorBarProps {
  monthKey: string;
  currentMonthKey: string;
  onChangeMonth: (nextMonthKey: string) => void;
  disabled?: boolean;
}

export function MonthSelectorBar({
  monthKey,
  currentMonthKey,
  onChangeMonth,
  disabled = false,
}: MonthSelectorBarProps) {
  const prevMonth = addMonthsToMonthKey(monthKey, -1);
  const nextMonth = addMonthsToMonthKey(monthKey, 1);
  const isCurrent = monthKey === currentMonthKey;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center rounded-md border border-[#242424] bg-[#121212]">
        <button
          type="button"
          onClick={() => onChangeMonth(prevMonth)}
          disabled={disabled}
          aria-label="Previous month"
          className="flex h-9 w-9 items-center justify-center border-r border-[#242424] text-[#A1A1AA] transition-colors hover:bg-[#181818] hover:text-[#F5F5F5] disabled:opacity-45 cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="relative flex items-center px-3">
          <span className="min-w-[8.75rem] text-center text-sm font-medium text-[#F5F5F5]">
            {formatMonthKeyLabel(monthKey)}
          </span>
          <input
            type="month"
            value={monthKey}
            disabled={disabled}
            aria-label="Select month"
            onChange={(e) => {
              if (isValidMonthKey(e.target.value)) {
                onChangeMonth(e.target.value);
              }
            }}
            className="ml-2 h-6 w-6 cursor-pointer rounded border border-[#242424] bg-[#181818] text-transparent opacity-80 hover:opacity-100"
            title="Jump to month"
          />
        </div>

        <button
          type="button"
          onClick={() => onChangeMonth(nextMonth)}
          disabled={disabled}
          aria-label="Next month"
          className="flex h-9 w-9 items-center justify-center border-l border-[#242424] text-[#A1A1AA] transition-colors hover:bg-[#181818] hover:text-[#F5F5F5] disabled:opacity-45 cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {!isCurrent ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onChangeMonth(currentMonthKey)}
          disabled={disabled}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Current month</span>
        </Button>
      ) : null}
    </div>
  );
}
