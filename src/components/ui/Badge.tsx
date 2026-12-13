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
  neutral: "bg-[#181818] text-[#A1A1AA] border-[#242424]",
  outline: "bg-transparent text-[#F5F5F5] border-[#363636]",
  success: "bg-[#22C55E]/12 text-[#4ADE80] border-[#22C55E]/30",
  warning: "bg-[#F59E0B]/12 text-[#FBBF24] border-[#F59E0B]/30",
  danger: "bg-[#EF4444]/12 text-[#F87171] border-[#EF4444]/30",
  info: "bg-[#3B82F6]/12 text-[#60A5FA] border-[#3B82F6]/30",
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
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium leading-tight",
        badgeClasses[variant],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
