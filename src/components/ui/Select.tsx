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
            className="text-xs font-medium tracking-wide text-[#A1A1AA]"
          >
            {label}
          </label>
        ) : null}
        <select
          ref={ref}
          id={selectId}
          className={cn(
            "h-9 w-full rounded-md border bg-[#121212] px-3 text-sm text-[#F5F5F5] transition-colors focus:border-[#F5F5F5] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50",
            error ? "border-[#F87171]" : "border-[#242424]",
            className,
          )}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? `${selectId}-message` : undefined}
          {...props}
        >
          {children}
        </select>
        {error ? (
          <p id={`${selectId}-message`} className="text-xs text-[#F87171]">
            {error}
          </p>
        ) : null}
      </div>
    );
  },
);
