"use client";

import { formatCurrencyBRL } from "../domain/money";
import type { InstallmentProjectionPoint } from "../domain/types";

export function InstallmentProjectionChart({
  points,
  title = "Committed Installments (Next 6 Months)",
}: {
  points: InstallmentProjectionPoint[];
  title?: string;
}) {
  const maxTotal = Math.max(...points.map((p) => p.totalCents), 0);
  const hasAny = maxTotal > 0;

  return (
    <section className="rounded-lg border border-[#242424] bg-[#121212] p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#242424] pb-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
            {title}
          </h2>
          <p className="mt-0.5 text-xs text-[#8A8A93]">
            Already-committed credit card installments only. Unknown future variable spending is not projected.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-[#A1A1AA]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#FFFFFF]" />
            Remaining
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#22C55E]" />
            Paid
          </span>
        </div>
      </div>

      {!hasAny ? (
        <div className="py-8 text-center text-xs text-[#8A8A93]">
          No committed credit card installments across this 6-month window.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-6 gap-2 sm:gap-3">
            {points.map((pt) => {
              const totalHeightPct =
                maxTotal > 0 ? Math.max((pt.totalCents / maxTotal) * 100, pt.totalCents > 0 ? 6 : 0) : 0;
              const paidSharePct =
                pt.totalCents > 0 ? (pt.paidCents / pt.totalCents) * 100 : 0;

              return (
                <div
                  key={pt.monthKey}
                  className="flex flex-col items-center gap-2"
                >
                  <span className="font-mono text-[11px] tabular-nums text-[#A1A1AA]">
                    {pt.totalCents > 0 ? formatCurrencyBRL(pt.totalCents) : "—"}
                  </span>

                  <div className="flex h-32 w-full max-w-[3rem] items-end rounded-sm border border-[#242424] bg-[#090909] p-1">
                    {pt.totalCents > 0 ? (
                      <div
                        className="flex w-full flex-col justify-end overflow-hidden rounded-[2px] bg-[#FFFFFF]"
                        style={{ height: `${totalHeightPct}%` }}
                        title={`${pt.label}: Total ${formatCurrencyBRL(pt.totalCents)} · Paid ${formatCurrencyBRL(pt.paidCents)} · Remaining ${formatCurrencyBRL(pt.remainingCents)}`}
                      >
                        {pt.paidCents > 0 ? (
                          <div
                            className="w-full bg-[#22C55E]"
                            style={{ height: `${paidSharePct}%` }}
                          />
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  <div className="text-center">
                    <span className="block font-mono text-xs text-[#F5F5F5]">
                      {pt.label}
                    </span>
                    <span className="block font-mono text-[11px] text-[#8A8A93]">
                      {pt.installmentCount} inst.
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
