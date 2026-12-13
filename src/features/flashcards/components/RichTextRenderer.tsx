import React from "react";
import type { RichTextSegment } from "@/types/database";
import { cn } from "@/utils/cn";
import {
  HIGHLIGHT_COLOR_MAP,
  maskRichTextForBlank,
} from "../lib/rich-text";

export function RichTextRenderer({
  segments,
  className,
}: {
  segments: RichTextSegment[];
  className?: string;
}) {
  return (
    <span className={cn("whitespace-pre-wrap break-words", className)}>
      {segments.map((seg, index) => {
        const token = HIGHLIGHT_COLOR_MAP[seg.highlight ?? "none"];
        if (!seg.highlight || seg.highlight === "none") {
          return <React.Fragment key={index}>{seg.text}</React.Fragment>;
        }
        return (
          <span key={index} className={cn(token.bgClass, token.textClass)}>
            {seg.text}
          </span>
        );
      })}
    </span>
  );
}

export function MaskedRichTextRenderer({
  segments,
  blankStart,
  blankEnd,
  className,
}: {
  segments: RichTextSegment[];
  blankStart: number;
  blankEnd: number;
  className?: string;
}) {
  const masked = maskRichTextForBlank(segments, blankStart, blankEnd);

  return (
    <span className={cn("whitespace-pre-wrap break-words", className)}>
      <RichTextRenderer segments={masked.before} />
      <span className="mx-1 inline-flex min-w-[5rem] items-center justify-center rounded border border-dashed border-[#8A8A93] bg-[#181818] px-2 py-0.5 font-mono text-sm tracking-widest text-[#A1A1AA]">
        {masked.blankPlaceholder}
      </span>
      <RichTextRenderer segments={masked.after} />
    </span>
  );
}
