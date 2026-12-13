"use client";

import React, { useId, useRef, useState } from "react";
import { Eraser, Highlighter } from "lucide-react";
import type { HighlightColor, RichTextSegment } from "@/types/database";
import { cn } from "@/utils/cn";
import {
  applyHighlightToRange,
  clearAllHighlights,
  extractPlainText,
  HIGHLIGHT_COLOR_MAP,
  reconcileSegmentsOnTextEdit,
  SELECTABLE_HIGHLIGHT_COLORS,
} from "../lib/rich-text";
import { RichTextRenderer } from "./RichTextRenderer";

export interface HighlightableTextEditorProps {
  label: string;
  placeholder?: string;
  value: RichTextSegment[];
  onChange: (next: RichTextSegment[]) => void;
  allowBlankSelection?: boolean;
  blankRange?: { start: number; end: number } | null;
  onSetBlankRange?: (range: { start: number; end: number; text: string }) => void;
  error?: string;
}

export function HighlightableTextEditor({
  label,
  placeholder,
  value,
  onChange,
  allowBlankSelection = false,
  blankRange,
  onSetBlankRange,
  error,
}: HighlightableTextEditorProps) {
  const textareaId = useId();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [selection, setSelection] = useState<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });

  const plainText = extractPlainText(value);
  const hasSelection = selection.end > selection.start;
  const hasAnyHighlights = value.some(
    (seg) => seg.highlight && seg.highlight !== "none",
  );

  const syncSelection = () => {
    const el = textareaRef.current;
    if (!el) return;
    setSelection({
      start: el.selectionStart ?? 0,
      end: el.selectionEnd ?? 0,
    });
  };

  const handleApplyHighlight = (color: HighlightColor) => {
    if (!hasSelection) return;
    const updated = applyHighlightToRange(
      value,
      selection.start,
      selection.end,
      color,
    );
    onChange(updated);
  };

  const handleSetBlank = () => {
    if (!hasSelection || !onSetBlankRange) return;
    const textSlice = plainText.slice(selection.start, selection.end);
    if (!textSlice.trim()) return;
    onSetBlankRange({
      start: selection.start,
      end: selection.end,
      text: textSlice,
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={textareaId}
          className="text-xs font-medium tracking-wide text-[#A1A1AA]"
        >
          {label}
        </label>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-xs text-[#8A8A93]">
            <Highlighter className="h-3 w-3" aria-hidden="true" />
            Highlight:
          </span>
          {SELECTABLE_HIGHLIGHT_COLORS.map((colorKey) => {
            const token = HIGHLIGHT_COLOR_MAP[colorKey];
            return (
              <button
                key={colorKey}
                type="button"
                disabled={!hasSelection}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleApplyHighlight(colorKey)}
                title={
                  hasSelection
                    ? `Highlight selection (${token.label})`
                    : "Select text below first"
                }
                aria-label={`Highlight selection ${token.label}`}
                className={cn(
                  "h-4 w-4 cursor-pointer rounded-sm border transition-transform disabled:cursor-not-allowed disabled:opacity-30",
                  token.swatchClass,
                  hasSelection ? "hover:scale-110" : "",
                )}
              />
            );
          })}

          <button
            type="button"
            disabled={!hasSelection}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleApplyHighlight("none")}
            title="Remove highlight from selection"
            className="cursor-pointer rounded border border-[#242424] bg-[#181818] px-2 py-0.5 text-xs text-[#A1A1AA] transition-colors hover:text-[#F5F5F5] disabled:cursor-not-allowed disabled:opacity-35"
          >
            Unmark
          </button>

          {hasAnyHighlights ? (
            <button
              type="button"
              onClick={() => onChange(clearAllHighlights(value))}
              title="Clear all highlights"
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#242424] bg-[#181818] px-2 py-0.5 text-xs text-[#A1A1AA] transition-colors hover:text-[#F5F5F5]"
            >
              <Eraser className="h-3 w-3" aria-hidden="true" />
              Clear
            </button>
          ) : null}

          {allowBlankSelection ? (
            <button
              type="button"
              disabled={!hasSelection}
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleSetBlank}
              className="cursor-pointer rounded border border-[#FFFFFF]/35 bg-[#FFFFFF]/10 px-2 py-0.5 text-xs font-medium text-[#FFFFFF] transition-colors hover:bg-[#FFFFFF]/20 disabled:cursor-not-allowed disabled:opacity-35"
            >
              Set selection as blank
            </button>
          ) : null}
        </div>
      </div>

      <textarea
        ref={textareaRef}
        id={textareaId}
        rows={3}
        value={plainText}
        placeholder={placeholder}
        onSelect={syncSelection}
        onKeyUp={syncSelection}
        onMouseUp={syncSelection}
        onChange={(e) => {
          onChange(reconcileSegmentsOnTextEdit(value, e.target.value));
        }}
        className={cn(
          "w-full rounded-md border bg-[#121212] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#8A8A93] transition-colors focus:border-[#F5F5F5] focus:outline-none",
          error ? "border-[#F87171]" : "border-[#242424]",
        )}
      />

      {plainText ? (
        <div className="rounded-md border border-[#242424] bg-[#090909] px-3 py-2 text-xs">
          <div className="mb-1 flex items-center justify-between text-xs uppercase tracking-wider text-[#8A8A93]">
            <span>Formatted preview</span>
            {allowBlankSelection && blankRange ? (
              <span className="font-mono text-[#A1A1AA]">
                Blank: &quot;{plainText.slice(blankRange.start, blankRange.end)}&quot;
              </span>
            ) : null}
          </div>
          <div className="text-sm text-[#F5F5F5]">
            <RichTextRenderer segments={value} />
          </div>
        </div>
      ) : null}

      {error ? <p className="text-xs text-[#F87171]">{error}</p> : null}
    </div>
  );
}
