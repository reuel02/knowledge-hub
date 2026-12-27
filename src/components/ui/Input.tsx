"use client";

import React, { useId } from "react";
import { cn } from "@/utils/cn";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  function Input({ className, label, hint, error, id, ...props }, ref) {
    const generatedId = useId();
    const inputId = id ?? generatedId;

    return (
      <div className="flex flex-col gap-1.5">
        {label ? (
          <label
            htmlFor={inputId}
            className="text-xs font-medium tracking-wide text-[#A1A1AA]"
          >
            {label}
          </label>
        ) : null}
        <input
          ref={ref}
          id={inputId}
          className={cn(
            "h-9 w-full rounded-md border bg-[#121212] px-3 text-sm text-[#F5F5F5] placeholder:text-[#8A8A93] transition-colors focus:border-[#F5F5F5] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50",
            error ? "border-[#F87171]" : "border-[#242424]",
            className,
          )}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error || hint ? `${inputId}-message` : undefined}
          {...props}
        />
        {error ? (
          <p id={`${inputId}-message`} className="text-xs text-[#F87171]">
            {error}
          </p>
        ) : hint ? (
          <p id={`${inputId}-message`} className="text-xs text-[#8A8A93]">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);
