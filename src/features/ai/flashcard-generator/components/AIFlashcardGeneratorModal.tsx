"use client";

import React, { useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { ModelBadge } from "@/components/shared/ModelBadge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/hooks/useToast";
import { formatUsd } from "@/lib/ai/pricing/money";
import type { GeneratedFlashcardDraft } from "@/types/ai";
import type { DeckSummary } from "@/types/domain";
import { FlashcardPreviewList } from "./FlashcardPreviewList";

export interface AIFlashcardGeneratorModalProps {
  open: boolean;
  onClose: () => void;
  decks: DeckSummary[];
  defaultDeckId?: string;
  initialSourceText?: string;
  initialTopic?: string;
  onSaved: () => Promise<void> | void;
}

export function AIFlashcardGeneratorModal({
  open,
  onClose,
  decks,
  defaultDeckId,
  initialSourceText = "",
  initialTopic = "",
  onSaved,
}: AIFlashcardGeneratorModalProps) {
  const { toast } = useToast();

  const [sourceType, setSourceType] = useState<
    "topic" | "text" | "english_expressions"
  >(initialSourceText ? "text" : "topic");
  const [topic, setTopic] = useState(initialTopic);
  const [sourceText, setSourceText] = useState(initialSourceText);
  const [count, setCount] = useState("6");
  const [preferredType, setPreferredType] = useState<
    "mixed" | "basic" | "qa" | "fill_in_blank"
  >("mixed");

  const [generating, setGenerating] = useState(false);
  const [drafts, setDrafts] = useState<GeneratedFlashcardDraft[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [modelUsed, setModelUsed] = useState<string | null>(null);
  const [costUsd, setCostUsd] = useState<number | null>(null);

  const [targetDeckId, setTargetDeckId] = useState<string>(
    defaultDeckId || decks[0]?.id || "__new__",
  );
  const [newDeckName, setNewDeckName] = useState("");
  const [generateAudio, setGenerateAudio] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setGenerating(true);

    try {
      const res = await fetch("/api/ai/flashcards/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType,
          topic: topic.trim() || undefined,
          sourceText: sourceText.trim() || undefined,
          deckId: targetDeckId !== "__new__" ? targetDeckId : undefined,
          count: Math.min(15, Math.max(1, Number(count) || 6)),
          preferredType,
        }),
      });
      const payload = (await res.json()) as {
        drafts?: GeneratedFlashcardDraft[];
        suggestedDeckName?: string;
        model?: string;
        estimatedCostUsd?: number;
        error?: string;
      };
      if (!res.ok || !payload.drafts) {
        throw new Error(payload.error || "Failed to generate flashcards.");
      }

      setDrafts(payload.drafts);
      // Pre-select non-duplicates by default so duplicates require deliberate opt-in
      setSelectedIds(
        payload.drafts.filter((d) => !d.isDuplicate).map((d) => d.id),
      );
      setModelUsed(payload.model ?? null);
      setCostUsd(payload.estimatedCostUsd ?? null);
      if (targetDeckId === "__new__" && payload.suggestedDeckName && !newDeckName) {
        setNewDeckName(payload.suggestedDeckName);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not generate flashcards.",
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveSelected = async () => {
    const selectedCards = drafts.filter((d) => selectedIds.includes(d.id));
    if (selectedCards.length === 0) {
      setError("Select at least one flashcard to save.");
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/ai/flashcards/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deckId: targetDeckId !== "__new__" ? targetDeckId : undefined,
          newDeckName:
            targetDeckId === "__new__"
              ? newDeckName.trim() || "AI Generated Deck"
              : undefined,
          generateAudio,
          cards: selectedCards.map((c) => ({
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
        audioGeneratedCount?: number;
        audioPendingBudgetCount?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error || "Failed to save flashcards.");
      }

      toast({
        variant: "success",
        title: `Saved ${payload.createdCount ?? selectedCards.length} flashcard(s)`,
        description: payload.audioPendingBudgetCount
          ? `${payload.audioPendingBudgetCount} audio clip(s) paused by AI budget limit and can be retried later.`
          : undefined,
      });

      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save flashcards.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Generate Flashcards with AI"
      description="Preview, edit, check duplicate warnings, and explicitly approve cards before saving to FSRS."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-5">
        <form onSubmit={handleGenerate} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-3">
            <Select
              label="Source"
              value={sourceType}
              onChange={(e) =>
                setSourceType(
                  e.target.value as "topic" | "text" | "english_expressions",
                )
              }
            >
              <option value="topic">Topic / Concept</option>
              <option value="english_expressions">
                English Expressions / Idioms
              </option>
              <option value="text">Pasted Text / Excerpt</option>
            </Select>

            <Select
              label="Card types"
              value={preferredType}
              onChange={(e) =>
                setPreferredType(
                  e.target.value as "mixed" | "basic" | "qa" | "fill_in_blank",
                )
              }
            >
              <option value="mixed">Mixed (Basic, Q&amp;A, Blank)</option>
              <option value="basic">Basic Review</option>
              <option value="qa">Q &amp; A</option>
              <option value="fill_in_blank">Fill in the Blank</option>
            </Select>

            <Input
              label="Count (1–15)"
              type="number"
              min="1"
              max="15"
              value={count}
              onChange={(e) => setCount(e.target.value)}
            />
          </div>

          {sourceType === "topic" || sourceType === "english_expressions" ? (
            <Input
              label={
                sourceType === "english_expressions"
                  ? "English expression theme"
                  : "Study topic"
              }
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={
                sourceType === "english_expressions"
                  ? "e.g., Remote engineering standups and subtle disagreements"
                  : "e.g., PostgreSQL MVCC, transaction isolation levels"
              }
            />
          ) : (
            <Textarea
              label="Source excerpt"
              rows={4}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="Paste study material, dialogue, or notes to turn into atomic flashcards..."
            />
          )}

          {error ? <p className="text-xs text-[#F87171]">{error}</p> : null}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-[#8A8A93]">
              {modelUsed ? <ModelBadge model={modelUsed} /> : null}
              {costUsd !== null ? (
                <span className="font-mono tabular-nums">
                  ~{formatUsd(costUsd, 5)}
                </span>
              ) : null}
            </div>
            <Button type="submit" variant="primary" loading={generating}>
              <Sparkles className="h-3.5 w-3.5" />
              {drafts.length > 0 ? "Regenerate preview" : "Generate preview"}
            </Button>
          </div>
        </form>

        {drafts.length > 0 ? (
          <div className="space-y-4 border-t border-[#242424] pt-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label="Destination deck"
                value={targetDeckId}
                onChange={(e) => setTargetDeckId(e.target.value)}
              >
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
                <option value="__new__">+ Create new deck</option>
              </Select>

              {targetDeckId === "__new__" ? (
                <Input
                  label="New deck name"
                  value={newDeckName}
                  onChange={(e) => setNewDeckName(e.target.value)}
                  placeholder="AI Generated Deck"
                />
              ) : null}
            </div>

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

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#242424] pt-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#F5F5F5]">
                <input
                  type="checkbox"
                  checked={generateAudio}
                  onChange={(e) => setGenerateAudio(e.target.checked)}
                  className="h-4 w-4 rounded border-[#2F2F2F] bg-[#090909] accent-white"
                />
                <span>Generate Gemini TTS pronunciation audio</span>
              </label>

              <div className="flex items-center gap-2">
                <Button variant="ghost" onClick={onClose} disabled={saving}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  loading={saving}
                  disabled={selectedIds.length === 0}
                  onClick={handleSaveSelected}
                >
                  <Check className="h-3.5 w-3.5" />
                  Save selected ({selectedIds.length})
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
