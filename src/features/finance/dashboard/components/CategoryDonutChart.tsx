"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/utils/cn";
import { formatCurrencyBRL } from "../../domain/money";
import type { CategoryBreakdownItem } from "../../domain/types";

const FALLBACK_PALETTE = [
  "#F5F5F5",
  "#A1A1AA",
  "#22C55E",
  "#3B82F6",
  "#F59E0B",
  "#EF4444",
  "#60A5FA",
  "#71717A",
];

export function CategoryDonutChart({
  monthKey,
  freeItems,
  restrictedItems,
}: {
  monthKey: string;
  freeItems: CategoryBreakdownItem[];
  restrictedItems: CategoryBreakdownItem[];
}) {
  const [scope, setScope] = useState<"free" | "restricted">("free");
  const items = scope === "free" ? freeItems : restrictedItems;
  const totalCents = items.reduce((sum, i) => sum + i.amountCents, 0);

  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  const segments = (() => {
    if (totalCents <= 0) return [];
    let offset = 0;
    return items.map((item, idx) => {
      const length = (item.amountCents / totalCents) * circumference;
      const strokeColor =
        item.color || FALLBACK_PALETTE[idx % FALLBACK_PALETTE.length];
      const seg = {
        item,
        strokeColor,
        dashArray: `${length} ${Math.max(circumference - length, 0)}`,
        dashOffset: -offset,
      };
      offset += length;
      return seg;
    });
  })();

  return (
    <section className="rounded-lg border border-[#242424] bg-[#121212] p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#242424] pb-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-[#F5F5F5]">
            Expenses by Category
          </h2>
          <p className="mt-0.5 text-xs text-[#8A8A93]">
            Click any category to inspect its entries. Restricted benefits stay isolated.
          </p>
        </div>

        <div className="inline-flex rounded-md border border-[#242424] bg-[#0E0E0E] p-0.5">
          <button
            type="button"
            onClick={() => setScope("free")}
            className={cn(
              "rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
              scope === "free"
                ? "bg-[#FFFFFF] text-[#090909]"
                : "text-[#A1A1AA] hover:text-[#F5F5F5]",
            )}
          >
            Free Funds
          </button>
          <button
            type="button"
            onClick={() => setScope("restricted")}
            className={cn(
              "rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
              scope === "restricted"
                ? "bg-[#FFFFFF] text-[#090909]"
                : "text-[#A1A1AA] hover:text-[#F5F5F5]",
            )}
          >
            Benefits
          </button>
        </div>
      </div>

      {items.length === 0 || totalCents === 0 ? (
        <div className="py-12 text-center text-xs text-[#8A8A93]">
          No {scope === "free" ? "free-fund" : "restricted benefit"} expenses recorded in {monthKey}.
        </div>
      ) : (
        <div className="grid items-center gap-6 sm:grid-cols-12">
          <div className="flex justify-center sm:col-span-5">
            <div className="relative h-40 w-40">
              <svg
                viewBox="0 0 140 140"
                className="h-full w-full -rotate-90"
                role="img"
                aria-label="Category expense distribution"
              >
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#1C1C1C"
                  strokeWidth="16"
                />
                {segments.map((seg) => (
                  <circle
                    key={seg.item.categoryId}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={seg.strokeColor}
                    strokeWidth="16"
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[11px] text-[#8A8A93]">Total</span>
                <span className="font-mono text-xs font-semibold tabular-nums text-[#F5F5F5]">
                  {formatCurrencyBRL(totalCents)}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5 sm:col-span-7">
            {segments.slice(0, 7).map(({ item, strokeColor }) => (
              <Link
                key={item.categoryId}
                href={`/finance/transactions?month=${encodeURIComponent(monthKey)}&categoryId=${encodeURIComponent(item.categoryId)}`}
                className="flex items-center justify-between gap-2 rounded-md border border-transparent px-2.5 py-1.5 text-xs transition-colors hover:border-[#242424] hover:bg-[#181818]"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: strokeColor }}
                    aria-hidden="true"
                  />
                  <span className="truncate font-medium text-[#F5F5F5]">
                    {item.categoryName}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2 font-mono tabular-nums">
                  <span className="text-[#F5F5F5]">
                    {formatCurrencyBRL(item.amountCents)}
                  </span>
                  <span className="w-9 text-right text-[#8A8A93]">
                    {item.percentage}%
                  </span>
                  <ArrowRight className="h-3 w-3 text-[#8A8A93]" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
