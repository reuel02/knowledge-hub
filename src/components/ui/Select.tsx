"use client";

import React, { useId } from "react";
import { cn } from "@/utils/cn";

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  function Select({ className, label, error, id, children, ...props }, ref) {
    const generatedId = useId();
    const selectId = id ?? generatedId;

    return (
      <div className="flex flex-col gap-1.5">
        {label ? (
          <label
            htmlFor={selectId}
            className="text-xs font-medium tracking-wide text-[#A3A3A3]"
          >
            {label}
          </label>
        ) : null}
        <select
          ref={ref}
          id={selectId}
          className={cn(
            "h-9 w-full rounded-md border bg-[#101010] px-3 text-sm text-[#F5F5F5] transition-colors focus:border-[#F5F5F5] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50",
            error ? "border-[#EF4444]" : "border-[#252525]",
            className,
          )}
          aria-invalid={error ? "true" : undefined}
          {...props}
        >
          {children}
        </select>
        {error ? <p className="text-xs text-[#EF4444]">{error}</p> : null}
      </div>
    );
  },
);
