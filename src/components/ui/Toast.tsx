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
              "flex items-start gap-3 rounded-lg border bg-[#161616] px-3.5 py-3 text-sm text-[#F5F5F5] transition-all",
              item.variant === "error"
                ? "border-[#EF4444]/40"
                : item.variant === "success"
                  ? "border-[#22C55E]/40"
                  : "border-[#252525]",
            )}
          >
            <Icon
              className={cn(
                "mt-0.5 h-4 w-4 shrink-0",
                item.variant === "error"
                  ? "text-[#EF4444]"
                  : item.variant === "success"
                    ? "text-[#22C55E]"
                    : "text-[#A3A3A3]",
              )}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="font-medium leading-tight text-[#F5F5F5]">{item.title}</p>
              {item.description ? (
                <p className="mt-1 text-xs leading-relaxed text-[#A3A3A3]">
                  {item.description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              className="rounded p-1 text-[#A3A3A3] transition-colors hover:bg-[#1C1C1C] hover:text-[#F5F5F5]"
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
