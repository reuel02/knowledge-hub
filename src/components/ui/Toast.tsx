"use client";

import { CheckCircle2, Info, X, AlertCircle } from "lucide-react";
import { useToast } from "@/hooks/useToast";
import { cn } from "@/utils/cn";

export function ToastViewport() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {toasts.map((item) => {
        const Icon =
          item.variant === "success"
            ? CheckCircle2
            : item.variant === "error"
              ? AlertCircle
              : Info;

        return (
          <div
            key={item.id}
            role="status"
            className={cn(
              "flex items-start gap-3 rounded-lg border bg-[#121212] px-3.5 py-3 text-sm text-[#F5F5F5] transition-colors",
              item.variant === "error"
                ? "border-[#F87171]/40"
                : item.variant === "success"
                  ? "border-[#4ADE80]/40"
                  : "border-[#242424]",
            )}
          >
            <Icon
              className={cn(
                "mt-0.5 h-4 w-4 shrink-0",
                item.variant === "error"
                  ? "text-[#F87171]"
                  : item.variant === "success"
                    ? "text-[#4ADE80]"
                    : "text-[#A1A1AA]",
              )}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="font-medium leading-tight text-[#F5F5F5]">{item.title}</p>
              {item.description ? (
                <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                  {item.description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              className="rounded p-1 text-[#A1A1AA] transition-colors hover:bg-[#181818] hover:text-[#F5F5F5]"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
