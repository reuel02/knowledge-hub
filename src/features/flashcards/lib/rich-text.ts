import type { HighlightColor, RichTextSegment } from "@/types/database";

export interface HighlightColorToken {
  id: HighlightColor;
  label: string;
  swatchClass: string;
  textClass: string;
  bgClass: string;
}

export const HIGHLIGHT_COLOR_MAP: Record<HighlightColor, HighlightColorToken> = {
  none: {
    id: "none",
    label: "None",
    swatchClass: "bg-[#161616] border-[#363636]",
    textClass: "text-[#F5F5F5]",
    bgClass: "",
  },
  amber: {
    id: "amber",
    label: "Amber",
    swatchClass: "bg-[#F59E0B]/80 border-[#F59E0B]",
    textClass: "text-[#FDE68A]",
    bgClass: "bg-[#F59E0B]/18 border-b border-[#F59E0B]/60 rounded-[2px] px-0.5",
  },
  emerald: {
    id: "emerald",
    label: "Emerald",
    swatchClass: "bg-[#22C55E]/80 border-[#22C55E]",
    textClass: "text-[#BBF7D0]",
    bgClass: "bg-[#22C55E]/18 border-b border-[#22C55E]/60 rounded-[2px] px-0.5",
  },
  sky: {
    id: "sky",
    label: "Sky",
    swatchClass: "bg-[#3B82F6]/80 border-[#3B82F6]",
    textClass: "text-[#BFDBFE]",
    bgClass: "bg-[#3B82F6]/20 border-b border-[#3B82F6]/60 rounded-[2px] px-0.5",
  },
  rose: {
    id: "rose",
    label: "Rose",
    swatchClass: "bg-[#EF4444]/80 border-[#EF4444]",
    textClass: "text-[#FECACA]",
    bgClass: "bg-[#EF4444]/18 border-b border-[#EF4444]/60 rounded-[2px] px-0.5",
  },
  violet: {
    id: "violet",
    label: "Slate",
    swatchClass: "bg-[#A3A3A3]/80 border-[#D4D4D4]",
    textClass: "text-[#FFFFFF]",
    bgClass: "bg-[#FFFFFF]/14 border-b border-[#A3A3A3]/70 rounded-[2px] px-0.5",
  },
  white: {
    id: "white",
    label: "Inverse",
    swatchClass: "bg-[#FFFFFF] border-[#FFFFFF]",
    textClass: "text-[#090909] font-medium",
    bgClass: "bg-[#FFFFFF] rounded-[2px] px-1",
  },
};

export const SELECTABLE_HIGHLIGHT_COLORS: HighlightColor[] = [
  "amber",
  "emerald",
  "sky",
  "rose",
  "white",
];

const ALLOWED_HIGHLIGHTS = new Set<HighlightColor>([
  "none",
  "amber",
  "emerald",
  "sky",
  "rose",
  "violet",
  "white",
]);

export function sanitizeRichTextSegments(
  input: unknown,
  fallbackPlainText = "",
): RichTextSegment[] {
  if (!Array.isArray(input) || input.length === 0) {
    return fallbackPlainText ? [{ text: fallbackPlainText }] : [];
  }

  const sanitized: RichTextSegment[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const candidate = raw as { text?: unknown; highlight?: unknown };
    if (typeof candidate.text !== "string" || candidate.text.length === 0) {
      continue;
    }

    const highlight =
      typeof candidate.highlight === "string" &&
      ALLOWED_HIGHLIGHTS.has(candidate.highlight as HighlightColor)
        ? (candidate.highlight as HighlightColor)
        : "none";

    sanitized.push(
      highlight === "none"
        ? { text: candidate.text }
        : { text: candidate.text, highlight },
    );
  }

  if (sanitized.length === 0 && fallbackPlainText) {
    return [{ text: fallbackPlainText }];
  }

  return normalizeSegments(sanitized);
}

export function normalizeSegments(segments: RichTextSegment[]): RichTextSegment[] {
  const merged: RichTextSegment[] = [];
  for (const seg of segments) {
    if (!seg.text) continue;
    const color: HighlightColor = seg.highlight ?? "none";
    const last = merged[merged.length - 1];
    const lastColor: HighlightColor = last?.highlight ?? "none";

    if (last && lastColor === color) {
      last.text += seg.text;
    } else {
      merged.push(
        color === "none" ? { text: seg.text } : { text: seg.text, highlight: color },
      );
    }
  }
  return merged;
}

export function extractPlainText(segments: RichTextSegment[]): string {
  return segments.map((seg) => seg.text).join("");
}

export function applyHighlightToRange(
  segments: RichTextSegment[],
  start: number,
  end: number,
  color: HighlightColor,
): RichTextSegment[] {
  const plain = extractPlainText(segments);
  const clampedStart = Math.max(0, Math.min(start, plain.length));
  const clampedEnd = Math.max(clampedStart, Math.min(end, plain.length));

  if (clampedStart === clampedEnd) {
    return normalizeSegments(segments);
  }

  // Expand to per-character color array for exact splitting without edge bugs
  const charColors: HighlightColor[] = new Array(plain.length).fill("none");
  let cursor = 0;
  for (const seg of segments) {
    const segColor: HighlightColor = seg.highlight ?? "none";
    for (let i = 0; i < seg.text.length; i++) {
      if (cursor < charColors.length) {
        charColors[cursor] = segColor;
      }
      cursor++;
    }
  }

  for (let i = clampedStart; i < clampedEnd; i++) {
    charColors[i] = color;
  }

  const rebuilt: RichTextSegment[] = [];
  let runStart = 0;
  for (let i = 1; i <= plain.length; i++) {
    if (i === plain.length || charColors[i] !== charColors[runStart]) {
      const slice = plain.slice(runStart, i);
      const runColor = charColors[runStart];
      rebuilt.push(
        runColor === "none" ? { text: slice } : { text: slice, highlight: runColor },
      );
      runStart = i;
    }
  }

  return normalizeSegments(rebuilt);
}

export function clearAllHighlights(segments: RichTextSegment[]): RichTextSegment[] {
  const plain = extractPlainText(segments);
  return plain ? [{ text: plain }] : [];
}

/**
 * Preserves existing character highlights cleanly across plain-text edits
 * by preserving prefix and suffix highlight runs around the modified span.
 */
export function reconcileSegmentsOnTextEdit(
  previousSegments: RichTextSegment[],
  nextText: string,
): RichTextSegment[] {
  const prevText = extractPlainText(previousSegments);
  if (prevText === nextText) {
    return normalizeSegments(previousSegments);
  }
  if (!nextText) {
    return [];
  }
  if (previousSegments.length === 0 || !prevText) {
    return [{ text: nextText }];
  }

  const prevColors: HighlightColor[] = [];
  for (const seg of previousSegments) {
    const c = seg.highlight ?? "none";
    for (let i = 0; i < seg.text.length; i++) {
      prevColors.push(c);
    }
  }

  let prefixLen = 0;
  while (
    prefixLen < prevText.length &&
    prefixLen < nextText.length &&
    prevText[prefixLen] === nextText[prefixLen]
  ) {
    prefixLen++;
  }

  let suffixLen = 0;
  while (
    suffixLen < prevText.length - prefixLen &&
    suffixLen < nextText.length - prefixLen &&
    prevText[prevText.length - 1 - suffixLen] ===
      nextText[nextText.length - 1 - suffixLen]
  ) {
    suffixLen++;
  }

  const nextColors: HighlightColor[] = new Array(nextText.length).fill("none");
  for (let i = 0; i < prefixLen; i++) {
    nextColors[i] = prevColors[i] ?? "none";
  }
  for (let i = 0; i < suffixLen; i++) {
    nextColors[nextText.length - 1 - i] =
      prevColors[prevText.length - 1 - i] ?? "none";
  }

  const rebuilt: RichTextSegment[] = [];
  let runStart = 0;
  for (let i = 1; i <= nextText.length; i++) {
    if (i === nextText.length || nextColors[i] !== nextColors[runStart]) {
      const slice = nextText.slice(runStart, i);
      const runColor = nextColors[runStart];
      rebuilt.push(
        runColor === "none" ? { text: slice } : { text: slice, highlight: runColor },
      );
      runStart = i;
    }
  }

  return normalizeSegments(rebuilt);
}

export interface MaskedSentenceParts {
  before: RichTextSegment[];
  blankPlaceholder: string;
  after: RichTextSegment[];
}

export function maskRichTextForBlank(
  segments: RichTextSegment[],
  blankStart: number,
  blankEnd: number,
): MaskedSentenceParts {
  const plain = extractPlainText(segments);
  const start = Math.max(0, Math.min(blankStart, plain.length));
  const end = Math.max(start, Math.min(blankEnd, plain.length));

  const before: RichTextSegment[] = [];
  const after: RichTextSegment[] = [];
  let cursor = 0;

  for (const seg of segments) {
    const segStart = cursor;
    const segEnd = cursor + seg.text.length;
    cursor = segEnd;

    if (segEnd <= start) {
      before.push(seg);
      continue;
    }

    if (segStart >= end) {
      after.push(seg);
      continue;
    }

    if (segStart < start) {
      const slice = seg.text.slice(0, start - segStart);
      if (slice) {
        before.push(
          seg.highlight && seg.highlight !== "none"
            ? { text: slice, highlight: seg.highlight }
            : { text: slice },
        );
      }
    }

    if (segEnd > end) {
      const slice = seg.text.slice(end - segStart);
      if (slice) {
        after.push(
          seg.highlight && seg.highlight !== "none"
            ? { text: slice, highlight: seg.highlight }
            : { text: slice },
        );
      }
    }
  }

  return {
    before: normalizeSegments(before),
    blankPlaceholder: "______",
    after: normalizeSegments(after),
  };
}
