"use client";

import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { cn } from "@/utils/cn";
import { formatCurrencyBRL } from "../domain/money";

export interface MoneyDisplayProps {
  cents: number;
  tone?: "neutral" | "income" | "expense" | "auto";
  showSign?: boolean;
  showIcon?: boolean;
  className?: string;
}

export function MoneyDisplay({
  cents,
  tone = "neutral",
  showSign = false,
  showIcon = false,
  className,
}: MoneyDisplayProps) {
  const effectiveTone =
    tone === "auto"
      ? cents > 0
        ? "income"
        : cents < 0
          ? "expense"
          : "neutral"
      : tone;

  const toneClass =
    effectiveTone === "income"
      ? "text-[#4ADE80]"
      : effectiveTone === "expense"
        ? "text-[#F87171]"
        : "text-[#F5F5F5]";

  const formatted = formatCurrencyBRL(cents, { showSign });

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-mono tabular-nums",
        toneClass,
        className,
      )}
    >
      {showIcon && effectiveTone === "income" ? (
        <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : null}
      {showIcon && effectiveTone === "expense" ? (
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : null}
      <span>{formatted}</span>
    </span>
  );
}
