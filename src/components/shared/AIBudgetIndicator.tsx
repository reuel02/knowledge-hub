import Link from "next/link";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { formatBudgetUsd } from "@/lib/ai/pricing/money";
import type { AIBudgetSnapshot } from "@/types/ai";
import { cn } from "@/utils/cn";

export interface AIBudgetIndicatorProps {
  snapshot: AIBudgetSnapshot;
  apiConfigured: boolean;
  compact?: boolean;
}

export function AIBudgetIndicator({
  snapshot,
  apiConfigured,
  compact = false,
}: AIBudgetIndicatorProps) {
  const pct = Math.min(100, Math.max(0, snapshot.monthlyUsagePct));
  const warningLevel =
    snapshot.monthlyBlocked || snapshot.dailyBlocked
      ? "danger"
      : pct >= 80 || snapshot.dailyUsagePct >= 85
        ? "warning"
        : "normal";

  if (!apiConfigured) {
    return (
      <Link
        href="/ai/settings"
        className="inline-flex items-center gap-2 rounded-md border border-[#242424] bg-[#121212] px-3 py-1.5 text-xs text-[#A1A1AA] transition-colors hover:border-[#2F2F2F] hover:text-[#F5F5F5]"
      >
        <AlertTriangle className="h-3.5 w-3.5 text-[#FBBF24]" />
        <span>Gemini API: Not Configured</span>
      </Link>
    );
  }

  return (
    <Link
      href="/ai/usage"
      className={cn(
        "flex items-center gap-3 rounded-md border bg-[#121212] px-3 py-1.5 text-xs transition-colors hover:border-[#2F2F2F]",
        warningLevel === "danger"
          ? "border-[#F87171]/40"
          : warningLevel === "warning"
            ? "border-[#FBBF24]/40"
            : "border-[#242424]",
      )}
      title="Local estimated AI budget and safety reserve"
    >
      <ShieldCheck
        className={cn(
          "h-3.5 w-3.5 shrink-0",
          warningLevel === "danger"
            ? "text-[#F87171]"
            : warningLevel === "warning"
              ? "text-[#FBBF24]"
              : "text-[#4ADE80]",
        )}
        aria-hidden="true"
      />
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono tabular-nums">
        <span className="text-[#F5F5F5]">
          Today {formatBudgetUsd(snapshot.dailyRemainingUsd)} /{" "}
          {formatBudgetUsd(snapshot.dailyBudgetUsd)}
        </span>
        {!compact ? (
          <>
            <span className="text-[#8A8A93]">·</span>
            <span className="text-[#A1A1AA]">
              Month {formatBudgetUsd(snapshot.monthlyUsedUsd)} /{" "}
              {formatBudgetUsd(snapshot.monthlyBudgetUsd)} ({pct.toFixed(0)}%)
            </span>
          </>
        ) : null}
      </div>
    </Link>
  );
}
