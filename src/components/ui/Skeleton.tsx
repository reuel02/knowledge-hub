import React from "react";
import { cn } from "@/utils/cn";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-md border border-[#252525]/60 bg-[#161616]",
        className,
      )}
      aria-hidden="true"
    />
  );
}
