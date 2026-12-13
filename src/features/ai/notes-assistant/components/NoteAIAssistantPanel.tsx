"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { ModelBadge } from "@/components/shared/ModelBadge";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/hooks/useToast";
import { formatUsd } from "@/lib/ai/pricing/money";
import type {
  GeneratedFlashcardDraft,
  NoteAssistAction,
} from "@/types/ai";
import { FlashcardPreviewList } from "@/features/ai/flashcard-generator/components/FlashcardPreviewList";

export const NOTE_AI_ACTIONS: Array<{
  id: NoteAssistAction;
  label: string;
}> = [
  { id: "summarize", label: "Summarize" },
  { id: "expand", label: "Expand" },
  { id: "rewrite", label: "Rewrite clearly" },
  { id: "correct_grammar", label: "Correct grammar" },
  { id: "translate_pt_en", label: "Translate PT -> EN" },
  { id: "translate_en_pt", label: "Translate EN -> PT" },
  { id: "extract_topics", label: "Extract topics" },
  { id: "explain_simply", label: "Explain simply" },
  { id: "generate_examples", label: "Generate examples" },
  { id: "create_outline", label: "Create outline" },
  { id: "generate_flashcards", label: "Generate flashcards" },
];

export interface NoteAIAssistantMenuProps {
  menuOpen: boolean;
  onToggleMenu: () => void;
  loadingAction: NoteAssistAction | null;
  hasSelection: boolean;
  onRunAction: (action: NoteAssistAction, customPrompt?: string) => Promise<void>;
}

export function NoteAIAssistantMenu({
  menuOpen,
  onToggleMenu,
  loadingAction,
  hasSelection,
  onRunAction,
}: NoteAIAssistantMenuProps) {
  const [customPrompt, setCustomPrompt] = useState("");

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customPrompt.trim()) return;
    await onRunAction("custom", customPrompt.trim());
    setCustomPrompt("");
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggleMenu}
        className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded border border-[#242424] bg-[#181818] px-2.5 text-xs font-medium text-[#F5F5F5] transition-colors hover:border-[#2F2F2F] hover:bg-[#1D1D1D]"
      >
        {loadingAction ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Sparkles className="h-3.5 w-3.5" />
        )}
        <span>Ask AI</span>
      </button>

      {menuOpen ? (
        <div className="absolute right-0 top-9 z-40 w-72 rounded-lg border border-[#242424] bg-[#181818] p-2">
          <div className="border-b border-[#242424] px-2 pb-1.5 text-xs text-[#8A8A93]">
            Target:{" "}
            <strong className="text-[#F5F5F5]">
              {hasSelection ? "Selected excerpt" : "Entire note"}
            </strong>
          </div>

          <div className="mt-1.5 grid grid-cols-1 gap-0.5 max-h-64 overflow-y-auto">
            {NOTE_AI_ACTIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={loadingAction !== null}
                onClick={() => void onRunAction(item.id)}
                className="flex w-full cursor-pointer items-center justify-between rounded px-2 py-1.5 text-left text-xs text-[#A1A1AA] transition-colors hover:bg-[#242424] hover:text-[#F5F5F5] disabled:opacity-50"
              >
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <form
            onSubmit={handleCustomSubmit}
            className="mt-2 flex items-center gap-1.5 border-t border-[#242424] pt-2"
          >
            <input
              type="text"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Custom AI instruction..."
              className="h-7 flex-1 rounded border border-[#242424] bg-[#090909] px-2 text-xs text-[#F5F5F5] placeholder:text-[#8A8A93] focus:border-[#FFFFFF] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!customPrompt.trim() || loadingAction !== null}
              className="h-7 cursor-pointer rounded bg-[#FFFFFF] px-2 text-xs font-medium text-[#090909] disabled:opacity-40"
            >
              Run
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export interface NoteAISuggestionResult {
  action: NoteAssistAction;
  customPrompt?: string;
  usedSelection: boolean;
  suggestion?: string;
  drafts?: GeneratedFlashcardDraft[];
  suggestedDeckName?: string;
  model: string;
  wasDowngraded: boolean;
  estimatedCostUsd: number;
}

export function NoteAIPreviewBanner({
  result,
  loading,
  onReplaceTarget,
  onInsertBelow,
  onRegenerate,
  onDiscard,
}: {
  result: NoteAISuggestionResult;
  loading: boolean;
  onReplaceTarget: (text: string, usedSelection: boolean) => void;
  onInsertBelow: (text: string) => void;
  onRegenerate: () => void;
  onDiscard: () => void;
}) {
  const { toast } = useToast();
  const [drafts, setDrafts] = useState<GeneratedFlashcardDraft[]>(
    result.drafts ?? [],
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(
    (result.drafts ?? []).filter((d) => !d.isDuplicate).map((d) => d.id),
  );
  const [savingCards, setSavingCards] = useState(false);

  const handleCopy = async () => {
    if (!result.suggestion) return;
    await navigator.clipboard.writeText(result.suggestion);
    toast({ variant: "success", title: "Copied suggestion to clipboard" });
  };

  const handleSaveExtractedCards = async () => {
    const chosen = drafts.filter((d) => selectedIds.includes(d.id));
    if (chosen.length === 0) return;

    setSavingCards(true);
    try {
      const res = await fetch("/api/ai/flashcards/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newDeckName: result.suggestedDeckName || "Note Flashcards",
          generateAudio: true,
          cards: chosen.map((c) => ({
            cardType: c.cardType,
            frontText: c.frontText,
            backText: c.backText,
            blankText: c.blankText,
            categoryNames: c.categoryNames,
          })),
        }),
      });
      const payload = (await res.json()) as {
        createdCount?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error || "Failed to save flashcards.");
      }
      toast({
        variant: "success",
        title: `Saved ${payload.createdCount ?? chosen.length} flashcard(s)`,
      });
      onDiscard();
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not save cards",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingCards(false);
    }
  };

  return (
    <div className="border-b border-[#242424] bg-[#121212] px-4 py-3.5 text-xs">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-[#F5F5F5]" />
          <span className="font-semibold text-[#F5F5F5]">
            AI Suggestion ({result.action.replace(/_/g, " ")})
          </span>
          <ModelBadge
            model={result.model}
            wasDowngraded={result.wasDowngraded}
          />
          <span className="font-mono tabular-nums text-[#8A8A93]">
            ~{formatUsd(result.estimatedCostUsd, 5)}
          </span>
        </div>

        <button
          type="button"
          onClick={onDiscard}
          className="cursor-pointer rounded p-1 text-[#8A8A93] hover:text-[#F5F5F5]"
          aria-label="Discard suggestion"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {result.action === "generate_flashcards" && drafts.length > 0 ? (
        <div className="space-y-3">
          <div className="max-h-72 overflow-y-auto">
            <FlashcardPreviewList
              drafts={drafts}
              selectedIds={selectedIds}
              onToggleSelect={(id) =>
                setSelectedIds((prev) =>
                  prev.includes(id)
                    ? prev.filter((x) => x !== id)
                    : [...prev, id],
                )
              }
              onChangeDraft={(id, patch) =>
                setDrafts((prev) =>
                  prev.map((d) => (d.id === id ? { ...d, ...patch } : d)),
                )
              }
              onRemoveDraft={(id) => {
                setDrafts((prev) => prev.filter((d) => d.id !== id));
                setSelectedIds((prev) => prev.filter((x) => x !== id));
              }}
            />
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onDiscard}
            >
              Discard
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              loading={savingCards}
              disabled={selectedIds.length === 0}
              onClick={handleSaveExtractedCards}
            >
              <Check className="h-3.5 w-3.5" />
              Save {selectedIds.length} card(s) to Flashcards
            </Button>
          </div>
        </div>
      ) : result.suggestion ? (
        <div className="space-y-3">
          <div className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-md border border-[#242424] bg-[#090909] p-3 text-sm leading-relaxed text-[#F5F5F5]">
            {result.suggestion}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() =>
                  onReplaceTarget(result.suggestion!, result.usedSelection)
                }
              >
                {result.usedSelection ? "Replace Selection" : "Replace Note Body"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => onInsertBelow(result.suggestion!)}
              >
                Insert Below
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleCopy}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                loading={loading}
                onClick={onRegenerate}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Regenerate
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={onDiscard}
              >
                Discard
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
