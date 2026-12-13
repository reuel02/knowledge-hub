"use client";

import { AlertTriangle, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import type { GeneratedFlashcardDraft } from "@/types/ai";
import { cn } from "@/utils/cn";

export function FlashcardPreviewList({
  drafts,
  selectedIds,
  onToggleSelect,
  onChangeDraft,
  onRemoveDraft,
}: {
  drafts: GeneratedFlashcardDraft[];
  selectedIds: string[];
  onToggleSelect: (id: string) => void;
  onChangeDraft: (id: string, patch: Partial<GeneratedFlashcardDraft>) => void;
  onRemoveDraft: (id: string) => void;
}) {
  return (
    <div className="divide-y divide-[#242424] rounded-lg border border-[#242424] bg-[#090909]">
      {drafts.map((card, index) => {
        const selected = selectedIds.includes(card.id);
        return (
          <div
            key={card.id}
            className={cn(
              "space-y-2.5 p-3.5 transition-colors",
              selected ? "bg-[#121212]" : "opacity-55",
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#F5F5F5]">
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => onToggleSelect(card.id)}
                  className="h-4 w-4 rounded border-[#2F2F2F] bg-[#090909] accent-white"
                />
                <span>Card {index + 1}</span>
                <Badge variant="neutral">{card.cardType}</Badge>
              </label>

              <div className="flex items-center gap-2">
                {card.isDuplicate && card.duplicateWarning ? (
                  <span className="inline-flex items-center gap-1 rounded border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-2 py-0.5 text-xs text-[#FBBF24]">
                    <AlertTriangle className="h-3 w-3" />
                    Possible duplicate
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => onRemoveDraft(card.id)}
                  className="cursor-pointer rounded p-1 text-[#8A8A93] hover:text-[#F87171]"
                  aria-label={`Remove card ${index + 1}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {card.isDuplicate && card.duplicateWarning ? (
              <p className="text-xs text-[#FBBF24]">{card.duplicateWarning}</p>
            ) : null}

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <span className="mb-1 block text-xs text-[#8A8A93]">
                  Front / Prompt
                </span>
                <textarea
                  rows={2}
                  value={card.frontText}
                  onChange={(e) =>
                    onChangeDraft(card.id, { frontText: e.target.value })
                  }
                  className="w-full rounded border border-[#242424] bg-[#090909] px-2.5 py-1.5 text-xs text-[#F5F5F5] focus:border-[#FFFFFF] focus:outline-none"
                />
              </div>
              <div>
                <span className="mb-1 block text-xs text-[#8A8A93]">
                  Back / Answer
                </span>
                <textarea
                  rows={2}
                  value={card.backText}
                  onChange={(e) =>
                    onChangeDraft(card.id, { backText: e.target.value })
                  }
                  className="w-full rounded border border-[#242424] bg-[#090909] px-2.5 py-1.5 text-xs text-[#F5F5F5] focus:border-[#FFFFFF] focus:outline-none"
                />
              </div>
            </div>

            {card.cardType === "fill_in_blank" ? (
              <div>
                <span className="mb-1 block text-xs text-[#8A8A93]">
                  Blank target word/span
                </span>
                <input
                  type="text"
                  value={card.blankText ?? ""}
                  onChange={(e) =>
                    onChangeDraft(card.id, { blankText: e.target.value })
                  }
                  className="h-8 w-full rounded border border-[#242424] bg-[#090909] px-2.5 font-mono text-xs text-[#F5F5F5] focus:border-[#FFFFFF] focus:outline-none"
                />
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
