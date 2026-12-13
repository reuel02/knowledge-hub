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
          className="text-xs font-medium tracking-wide text-[#A3A3A3]"
        >
          {label}
        </label>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] text-[#737373]">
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
                  "h-4 w-4 rounded-sm border transition-transform cursor-pointer disabled:cursor-not-allowed disabled:opacity-30",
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
            className="rounded border border-[#252525] bg-[#161616] px-1.5 py-0.5 text-[11px] text-[#A3A3A3] transition-colors hover:text-[#F5F5F5] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
          >
            Unmark
          </button>

          {hasAnyHighlights ? (
            <button
              type="button"
              onClick={() => onChange(clearAllHighlights(value))}
              title="Clear all highlights"
              className="inline-flex items-center gap-1 rounded border border-[#252525] bg-[#161616] px-1.5 py-0.5 text-[11px] text-[#A3A3A3] transition-colors hover:text-[#F5F5F5] cursor-pointer"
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
              className="rounded border border-[#FFFFFF]/35 bg-[#FFFFFF]/10 px-2 py-0.5 text-[11px] font-medium text-[#FFFFFF] transition-colors hover:bg-[#FFFFFF]/20 disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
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
          "w-full rounded-md border bg-[#101010] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#525252] transition-colors focus:border-[#F5F5F5] focus:outline-none",
          error ? "border-[#EF4444]" : "border-[#252525]",
        )}
      />

      {plainText ? (
        <div className="rounded-md border border-[#252525] bg-[#090909] px-3 py-2 text-xs">
          <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-wider text-[#525252]">
            <span>Formatted preview</span>
            {allowBlankSelection && blankRange ? (
              <span className="font-mono text-[#A3A3A3]">
                Blank: &quot;{plainText.slice(blankRange.start, blankRange.end)}&quot;
              </span>
            ) : null}
          </div>
          <div className="text-sm text-[#F5F5F5]">
            <RichTextRenderer segments={value} />
          </div>
        </div>
      ) : null}

      {error ? <p className="text-xs text-[#EF4444]">{error}</p> : null}
    </div>
  );
}
