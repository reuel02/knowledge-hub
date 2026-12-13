"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/utils/cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-[#FFFFFF] text-[#090909] border border-[#FFFFFF] hover:bg-[#E4E4E7] active:bg-[#D4D4D8] font-medium",
  secondary:
    "bg-[#121212] text-[#F5F5F5] border border-[#242424] hover:bg-[#181818] hover:border-[#363636] active:bg-[#202020]",
  ghost:
    "bg-transparent text-[#A1A1AA] border border-transparent hover:bg-[#161616] hover:text-[#F5F5F5]",
  danger:
    "bg-[#121212] text-[#F87171] border border-[#EF4444]/35 hover:bg-[#EF4444]/12 hover:border-[#EF4444]/60",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5 rounded-md",
  md: "h-9 px-3.5 text-sm gap-2 rounded-md",
  lg: "h-10 px-4 text-sm gap-2 rounded-md",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      className,
      variant = "secondary",
      size = "md",
      loading = false,
      disabled,
      type = "button",
      children,
      ...props
    },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={cn(
          "inline-flex items-center justify-center whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer",
          variantClasses[variant],
          sizeClasses[size],
          className,
        )}
        {...props}
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : null}
        {children}
      </button>
    );
  },
);
