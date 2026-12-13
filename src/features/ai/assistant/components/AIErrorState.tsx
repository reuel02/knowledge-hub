"use client";

import Link from "next/link";
import { AlertCircle, KeyRound } from "lucide-react";

export function AIErrorState({
  title,
  message,
  code,
}: {
  title?: string;
  message: string;
  code?: string | null;
}) {
  const isUnconfigured = code === "AI_UNCONFIGURED";

  return (
    <div className="rounded-lg border border-[#242424] bg-[#121212] p-4 text-xs">
      <div className="flex items-start gap-3">
        {isUnconfigured ? (
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[#FBBF24]" />
        ) : (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F87171]" />
        )}
        <div className="space-y-1.5">
          <p className="font-semibold text-[#F5F5F5]">
            {title ||
              (isUnconfigured
                ? "Gemini API is not configured on the server"
                : "Could not complete AI request")}
          </p>
          <p className="leading-relaxed text-[#A1A1AA]">{message}</p>
          <div className="flex flex-wrap gap-3 pt-1">
            {isUnconfigured ? (
              <Link
                href="/ai/settings"
                className="font-medium text-[#FFFFFF] underline underline-offset-4"
              >
                Open AI Settings
              </Link>
            ) : null}
            <Link
              href="/flashcards"
              className="text-[#A1A1AA] underline underline-offset-4 hover:text-[#F5F5F5]"
            >
              Continue studying in Stage 1
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
