import React from "react";
import { cn } from "@/utils/cn";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-md border border-[#242424]/70 bg-[#181818]",
        className,
      )}
      aria-hidden="true"
    />
  );
}
