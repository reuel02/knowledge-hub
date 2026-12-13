import React from "react";
import { cn } from "@/utils/cn";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-dashed border-[#242424] bg-[#121212] px-6 py-10 text-center",
        className,
      )}
    >
      {icon ? (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[#242424] bg-[#181818] text-[#A1A1AA]">
          {icon}
        </div>
      ) : null}
      <h3 className="text-sm font-medium text-[#F5F5F5]">{title}</h3>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#A1A1AA]">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
