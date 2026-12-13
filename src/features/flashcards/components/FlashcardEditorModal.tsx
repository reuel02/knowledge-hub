"use client";

import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/hooks/useToast";
import type { CardType, RichTextSegment } from "@/types/database";
import type {
  CategorySummary,
  DeckSummary,
  FlashcardItem,
} from "@/types/domain";
import { cn } from "@/utils/cn";
import { extractPlainText } from "../lib/rich-text";
import { HighlightableTextEditor } from "./HighlightableTextEditor";
import { MaskedRichTextRenderer, RichTextRenderer } from "./RichTextRenderer";

export interface FlashcardEditorModalProps {
  open: boolean;
  onClose: () => void;
  decks: DeckSummary[];
  categories: CategorySummary[];
  defaultDeckId?: string;
  editingCard: FlashcardItem | null;
  onSaved: () => Promise<void> | void;
}

const CARD_TYPE_OPTIONS: {
  id: CardType;
  label: string;
  hint: string;
}[] = [
  { id: "basic", label: "Basic Review", hint: "Front & Back recall" },
  { id: "qa", label: "Q & A", hint: "Question & typed answer check" },
  {
    id: "fill_in_blank",
    label: "Fill in the Blank",
    hint: "Sentence with hidden span",
  },
];

function getInitialBlankRange(editingCard: FlashcardItem | null) {
  if (
    editingCard &&
    editingCard.cardType === "fill_in_blank" &&
    typeof editingCard.typeData.blank_start === "number" &&
    typeof editingCard.typeData.blank_end === "number"
  ) {
    return {
      start: editingCard.typeData.blank_start,
      end: editingCard.typeData.blank_end,
      text:
        editingCard.typeData.blank_text ??
        editingCard.frontPlain.slice(
          editingCard.typeData.blank_start,
          editingCard.typeData.blank_end,
        ),
    };
  }
  return null;
}

function FlashcardEditorForm({
  decks,
  categories,
  defaultDeckId,
  editingCard,
  onClose,
  onSaved,
}: Omit<FlashcardEditorModalProps, "open">) {
  const { toast } = useToast();

  const [cardType, setCardType] = useState<CardType>(
    editingCard?.cardType ?? "basic",
  );
  const [deckId, setDeckId] = useState<string>(
    editingCard?.deckId ?? defaultDeckId ?? decks[0]?.id ?? "",
  );
  const [selectedCatIds, setSelectedCatIds] = useState<string[]>(
    editingCard ? editingCard.categories.map((c) => c.id) : [],
  );
  const [frontSegments, setFrontSegments] = useState<RichTextSegment[]>(
    editingCard?.frontContent ?? [],
  );
  const [backSegments, setBackSegments] = useState<RichTextSegment[]>(
    editingCard?.backContent ?? [],
  );
  const [blankRange, setBlankRange] = useState<{
    start: number;
    end: number;
    text: string;
  } | null>(() => getInitialBlankRange(editingCard));
  const [showPreview, setShowPreview] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const frontPlain = extractPlainText(frontSegments);
  const backPlain = extractPlainText(backSegments);

  const handleFrontChange = (next: RichTextSegment[]) => {
    setFrontSegments(next);
    if (cardType === "fill_in_blank" && blankRange) {
      const nextPlain = extractPlainText(next);
      if (
        nextPlain.slice(blankRange.start, blankRange.end) !== blankRange.text
      ) {
        const relocated = nextPlain.indexOf(blankRange.text);
        if (relocated !== -1) {
          setBlankRange({
            start: relocated,
            end: relocated + blankRange.text.length,
            text: blankRange.text,
          });
        } else {
          setBlankRange(null);
        }
      }
    }
  };

  const toggleCategory = (catId: string) => {
    setSelectedCatIds((prev) =>
      prev.includes(catId)
        ? prev.filter((id) => id !== catId)
        : [...prev, catId],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!deckId) {
      setError("Please select or create a deck first.");
      return;
    }

    if (!frontPlain.trim()) {
      setError("Front content cannot be empty.");
      return;
    }

    if (cardType !== "fill_in_blank" && !backPlain.trim()) {
      setError(
        cardType === "qa"
          ? "Expected answer cannot be empty."
          : "Back content cannot be empty.",
      );
      return;
    }

    if (
      cardType === "fill_in_blank" &&
      (!blankRange || blankRange.end <= blankRange.start)
    ) {
      setError(
        "Highlight a word or span in the sentence and click 'Set selection as blank'.",
      );
      return;
    }

    setSaving(true);
    try {
      const endpoint = editingCard
        ? `/api/flashcards/${editingCard.id}`
        : "/api/flashcards";
      const method = editingCard ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deckId,
          cardType,
          frontContent: frontSegments,
          backContent: backSegments,
          categoryIds: selectedCatIds,
          typeData:
            cardType === "fill_in_blank" && blankRange
              ? {
                  blank_start: blankRange.start,
                  blank_end: blankRange.end,
                  blank_text: blankRange.text,
                }
              : undefined,
        }),
      });

      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(payload.error || "Failed to save flashcard.");
      }

      toast({
        variant: "success",
        title: editingCard ? "Flashcard updated" : "Flashcard created",
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save flashcard.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error ? (
        <div
          role="alert"
          className="rounded-md border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#EF4444]"
        >
          {error}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <span className="text-xs font-medium tracking-wide text-[#A3A3A3]">
          Card type
        </span>
        <div className="grid gap-2 sm:grid-cols-3">
          {CARD_TYPE_OPTIONS.map((opt) => {
            const active = cardType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setCardType(opt.id);
                  if (opt.id !== "fill_in_blank") {
                    setBlankRange(null);
                  }
                }}
                className={cn(
                  "rounded-md border px-3 py-2 text-left transition-colors cursor-pointer",
                  active
                    ? "border-[#FFFFFF] bg-[#161616] text-[#FFFFFF]"
                    : "border-[#252525] bg-[#090909] text-[#A3A3A3] hover:border-[#363636] hover:text-[#F5F5F5]",
                )}
              >
                <span className="block text-xs font-medium">{opt.label}</span>
                <span className="mt-0.5 block text-[11px] text-[#737373]">
                  {opt.hint}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Deck"
          value={deckId}
          onChange={(e) => setDeckId(e.target.value)}
          required
        >
          <option value="" disabled>
            Select a deck...
          </option>
          {decks.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium tracking-wide text-[#A3A3A3]">
            Categories
          </span>
          {categories.length === 0 ? (
            <p className="rounded-md border border-[#252525] bg-[#090909] px-3 py-2 text-xs text-[#737373]">
              No categories created yet.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5 rounded-md border border-[#252525] bg-[#090909] p-2">
              {categories.map((cat) => {
                const selected = selectedCatIds.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    className={cn(
                      "rounded px-2 py-1 text-xs transition-colors cursor-pointer border",
                      selected
                        ? "border-[#FFFFFF] bg-[#FFFFFF] text-[#090909] font-medium"
                        : "border-[#252525] bg-[#161616] text-[#A3A3A3] hover:text-[#F5F5F5]",
                    )}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <HighlightableTextEditor
        label={
          cardType === "qa"
            ? "Question"
            : cardType === "fill_in_blank"
              ? "Complete sentence (select a word/span and click 'Set selection as blank')"
              : "Front"
        }
        placeholder={
          cardType === "qa"
            ? 'e.g., What is the difference between "say" and "tell"?'
            : cardType === "fill_in_blank"
              ? "e.g., I've been working here since 2024."
              : "e.g., I'd rather stay home tonight."
        }
        value={frontSegments}
        onChange={handleFrontChange}
        allowBlankSelection={cardType === "fill_in_blank"}
        blankRange={blankRange}
        onSetBlankRange={(range) => setBlankRange(range)}
      />

      <HighlightableTextEditor
        label={
          cardType === "qa"
            ? "Expected Answer"
            : cardType === "fill_in_blank"
              ? "Explanation / Note (optional — defaults to the blank word)"
              : "Back"
        }
        placeholder={
          cardType === "qa"
            ? "e.g., Tell usually specifies the person receiving the information."
            : cardType === "fill_in_blank"
              ? "Optional usage note (e.g., 'since' marks a specific starting point in time)."
              : "e.g., Used to express a preference."
        }
        value={backSegments}
        onChange={setBackSegments}
      />

      <div className="rounded-md border border-[#252525] bg-[#090909]">
        <div className="flex items-center justify-between border-b border-[#252525] px-3 py-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[#737373]">
            Review preview
          </span>
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            className="inline-flex items-center gap-1 text-xs text-[#A3A3A3] hover:text-[#F5F5F5] cursor-pointer"
          >
            {showPreview ? (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                Hide
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" />
                Show
              </>
            )}
          </button>
        </div>
        {showPreview ? (
          <div className="grid gap-3 p-3 sm:grid-cols-2">
            <div className="rounded border border-[#252525] bg-[#101010] p-3">
              <p className="mb-1.5 text-[10px] uppercase tracking-wider text-[#737373]">
                Prompt
              </p>
              <div className="text-sm text-[#F5F5F5]">
                {!frontPlain ? (
                  <span className="text-[#525252]">Empty</span>
                ) : cardType === "fill_in_blank" && blankRange ? (
                  <MaskedRichTextRenderer
                    segments={frontSegments}
                    blankStart={blankRange.start}
                    blankEnd={blankRange.end}
                  />
                ) : (
                  <RichTextRenderer segments={frontSegments} />
                )}
              </div>
            </div>
            <div className="rounded border border-[#252525] bg-[#101010] p-3">
              <p className="mb-1.5 text-[10px] uppercase tracking-wider text-[#737373]">
                Answer
              </p>
              <div className="text-sm text-[#A3A3A3]">
                {cardType === "fill_in_blank" ? (
                  <div>
                    <span className="font-mono text-[#FFFFFF]">
                      {blankRange?.text || "—"}
                    </span>
                    {backPlain ? (
                      <div className="mt-1.5 border-t border-[#252525] pt-1.5 text-xs">
                        <RichTextRenderer segments={backSegments} />
                      </div>
                    ) : null}
                  </div>
                ) : backPlain ? (
                  <RichTextRenderer segments={backSegments} />
                ) : (
                  <span className="text-[#525252]">Empty</span>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-[#252525] pt-4">
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          {editingCard ? "Save flashcard" : "Create flashcard"}
        </Button>
      </div>
    </form>
  );
}

export function FlashcardEditorModal({
  open,
  onClose,
  decks,
  categories,
  defaultDeckId,
  editingCard,
  onSaved,
}: FlashcardEditorModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingCard ? "Edit flashcard" : "Create flashcard"}
      description="Audio is synthesized automatically from the Front plain text (full sentence for Fill in the Blank). Highlight changes alone do not regenerate audio."
      maxWidthClass="max-w-2xl"
    >
      {open ? (
        <FlashcardEditorForm
          key={editingCard?.id ?? "new"}
          decks={decks}
          categories={categories}
          defaultDeckId={defaultDeckId}
          editingCard={editingCard}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </Modal>
  );
}
