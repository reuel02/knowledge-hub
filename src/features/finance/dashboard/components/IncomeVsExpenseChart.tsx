"use client";

import { useState } from "react";
import { formatCurrencyBRL } from "../../domain/money";
import type { MonthlyCashVsAccrualPoint } from "../../domain/types";

export function IncomeVsExpenseChart({
  series,
}: {
  series: MonthlyCashVsAccrualPoint[];
}) {
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const maxVal = Math.max(
    ...series.flatMap((p) => [
      p.plannedIncomeCents,
      p.receivedIncomeCents,
      p.committedExpensesCents,
      p.paidExpensesCents,
    ]),
    0,
  );

  const activePoint =
    series.find((p) => p.monthKey === hoveredMonth) ??
    series[series.length - 1] ??
    null;

  return (
    <section className="rounded-lg border border-[#242424] bg-[#121212] p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-[#242424] pb-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
            Free Income vs. Expenses (6 Months)
          </h2>
          <p className="mt-0.5 text-xs text-[#8A8A93]">
            Distinguishes Planned/Committed (Accrual) from Received/Paid (Cash).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#A1A1AA]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-[#4ADE80] bg-[#4ADE80]/20" />
            Planned In
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#22C55E]" />
            Received In
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-[#F87171] bg-[#F87171]/20" />
            Committed Out
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#EF4444]" />
            Paid Out
          </span>
        </div>
      </div>

      {maxVal === 0 ? (
        <div className="py-12 text-center text-xs text-[#8A8A93]">
          No free-fund income or expenses recorded across this 6-month period yet.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-6 gap-2 sm:gap-3">
            {series.map((pt) => {
              const hPlannedIn = Math.max(
                (pt.plannedIncomeCents / maxVal) * 100,
                pt.plannedIncomeCents > 0 ? 4 : 0,
              );
              const hReceivedIn = Math.max(
                (pt.receivedIncomeCents / maxVal) * 100,
                pt.receivedIncomeCents > 0 ? 4 : 0,
              );
              const hCommittedOut = Math.max(
                (pt.committedExpensesCents / maxVal) * 100,
                pt.committedExpensesCents > 0 ? 4 : 0,
              );
              const hPaidOut = Math.max(
                (pt.paidExpensesCents / maxVal) * 100,
                pt.paidExpensesCents > 0 ? 4 : 0,
              );

              const isFocused = activePoint?.monthKey === pt.monthKey;

              return (
                <button
                  key={pt.monthKey}
                  type="button"
                  onMouseEnter={() => setHoveredMonth(pt.monthKey)}
                  onFocus={() => setHoveredMonth(pt.monthKey)}
                  onClick={() => setHoveredMonth(pt.monthKey)}
                  className={`flex flex-col items-center gap-2 rounded-md border p-2 transition-colors cursor-pointer ${
                    isFocused
                      ? "border-[#363636] bg-[#181818]"
                      : "border-transparent hover:bg-[#161616]"
                  }`}
                >
                  <div className="flex h-36 w-full items-end justify-center gap-1 rounded bg-[#090909] p-1.5">
                    <div
                      className="w-1/4 rounded-t-[2px] border border-[#4ADE80]/80 bg-[#4ADE80]/25"
                      style={{ height: `${hPlannedIn}%` }}
                      title={`Planned income: ${formatCurrencyBRL(pt.plannedIncomeCents)}`}
                    />
                    <div
                      className="w-1/4 rounded-t-[2px] bg-[#22C55E]"
                      style={{ height: `${hReceivedIn}%` }}
                      title={`Received income: ${formatCurrencyBRL(pt.receivedIncomeCents)}`}
                    />
                    <div
                      className="w-1/4 rounded-t-[2px] border border-[#F87171]/80 bg-[#F87171]/25"
                      style={{ height: `${hCommittedOut}%` }}
                      title={`Committed expenses: ${formatCurrencyBRL(pt.committedExpensesCents)}`}
                    />
                    <div
                      className="w-1/4 rounded-t-[2px] bg-[#EF4444]"
                      style={{ height: `${hPaidOut}%` }}
                      title={`Paid expenses: ${formatCurrencyBRL(pt.paidExpensesCents)}`}
                    />
                  </div>
                  <span className="font-mono text-xs text-[#A1A1AA]">
                    {pt.label}
                  </span>
                </button>
              );
            })}
          </div>

          {activePoint ? (
            <div className="grid grid-cols-2 gap-3 rounded-md border border-[#242424] bg-[#0E0E0E] p-3 text-xs sm:grid-cols-4">
              <div>
                <span className="block text-[#8A8A93]">
                  {activePoint.label} · Planned In
                </span>
                <span className="font-mono font-medium text-[#4ADE80]">
                  {formatCurrencyBRL(activePoint.plannedIncomeCents)}
                </span>
              </div>
              <div>
                <span className="block text-[#8A8A93]">
                  {activePoint.label} · Received In
                </span>
                <span className="font-mono font-medium text-[#22C55E]">
                  {formatCurrencyBRL(activePoint.receivedIncomeCents)}
                </span>
              </div>
              <div>
                <span className="block text-[#8A8A93]">
                  {activePoint.label} · Committed Out
                </span>
                <span className="font-mono font-medium text-[#F87171]">
                  {formatCurrencyBRL(activePoint.committedExpensesCents)}
                </span>
              </div>
              <div>
                <span className="block text-[#8A8A93]">
                  {activePoint.label} · Paid Out
                </span>
                <span className="font-mono font-medium text-[#EF4444]">
                  {formatCurrencyBRL(activePoint.paidExpensesCents)}
                </span>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
