"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { formatBudgetUsd } from "@/lib/ai/pricing/money";
import type { AIBudgetSnapshot } from "@/types/ai";

export function BudgetExceededState({
  snapshot,
}: {
  snapshot: AIBudgetSnapshot;
}) {
  const isMonthly = snapshot.monthlyBlocked;

  return (
    <div className="rounded-lg border border-[#FBBF24]/40 bg-[#FBBF24]/10 p-4 text-xs text-[#F5F5F5]">
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#FBBF24]" />
        <div className="space-y-1.5">
          <p className="font-semibold text-[#FBBF24]">
            {isMonthly
              ? "Monthly operational AI budget reached"
              : "Daily AI budget allowance reached"}
          </p>
          <p className="leading-relaxed text-[#F5F5F5]/90">
            {isMonthly
              ? `Operational budget (${formatBudgetUsd(snapshot.monthlyBudgetUsd)}) has been consumed while your ${formatBudgetUsd(snapshot.safetyReserveUsd)} safety reserve remains untouched.`
              : `Today's allowance (${formatBudgetUsd(snapshot.dailyBudgetUsd)}) is exhausted. Remaining monthly budget is ${formatBudgetUsd(snapshot.monthlyRemainingUsd)}.`}
            {" "}All Stage 1 features (Dashboard, Flashcards, FSRS, Tasks, Calendar, Notes, Goals) remain 100% functional.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/ai/usage"
              className="font-medium text-[#FFFFFF] underline underline-offset-4"
            >
              Inspect AI Usage &amp; Budget
            </Link>
            <Link
              href="/ai/settings"
              className="text-[#F5F5F5]/80 underline underline-offset-4 hover:text-[#FFFFFF]"
            >
              Adjust Budget Settings
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
