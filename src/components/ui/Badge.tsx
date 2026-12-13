import React from "react";
import { cn } from "@/utils/cn";

export type BadgeVariant =
  | "neutral"
  | "outline"
  | "success"
  | "warning"
  | "danger"
  | "info";

const badgeClasses: Record<BadgeVariant, string> = {
  neutral: "bg-[#161616] text-[#A3A3A3] border-[#252525]",
  outline: "bg-transparent text-[#F5F5F5] border-[#363636]",
  success: "bg-[#22C55E]/10 text-[#22C55E] border-[#22C55E]/25",
  warning: "bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/25",
  danger: "bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/25",
  info: "bg-[#3B82F6]/10 text-[#3B82F6] border-[#3B82F6]/25",
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export function Badge({
  className,
  variant = "neutral",
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium leading-tight tracking-wide",
        badgeClasses[variant],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
