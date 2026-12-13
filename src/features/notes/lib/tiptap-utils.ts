import type { TipTapDocument, TipTapNode } from "@/types/database";

export const EMPTY_TIPTAP_DOC: TipTapDocument = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export function normalizeTipTapDoc(input: unknown): TipTapDocument {
  if (
    input &&
    typeof input === "object" &&
    (input as { type?: unknown }).type === "doc" &&
    Array.isArray((input as { content?: unknown }).content)
  ) {
    const doc = input as TipTapDocument;
    if (doc.content.length === 0) {
      return EMPTY_TIPTAP_DOC;
    }
    return doc;
  }
  return EMPTY_TIPTAP_DOC;
}

export function extractPlainTextFromTipTap(node: TipTapNode | TipTapDocument): string {
  const parts: string[] = [];

  const walk = (current: TipTapNode | TipTapDocument) => {
    if ("text" in current && typeof current.text === "string") {
      parts.push(current.text);
    }
    if (Array.isArray(current.content)) {
      for (const child of current.content) {
        walk(child);
      }
      if (
        current.type === "paragraph" ||
        current.type === "heading" ||
        current.type === "listItem" ||
        current.type === "taskItem" ||
        current.type === "blockquote" ||
        current.type === "codeBlock" ||
        current.type === "tableRow"
      ) {
        parts.push("\n");
      }
    }
  };

  walk(node);
  return parts
    .join(" ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function markdownToTiptapDoc(markdown: string): TipTapDocument {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const content: TipTapNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      content.push({
        type: "codeBlock",
        content: codeLines.length > 0 ? [{ type: "text", text: codeLines.join("\n") }] : [],
      });
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      content.push({
        type: "heading",
        attrs: { level: headingMatch[1].length },
        content: [{ type: "text", text: headingMatch[2].trim() }],
      });
      i += 1;
      continue;
    }

    if (trimmed.startsWith("> ")) {
      content.push({
        type: "blockquote",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: trimmed.slice(2).trim() }],
          },
        ],
      });
      i += 1;
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: TipTapNode[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push({
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: lines[i].trim().replace(/^[-*]\s+/, "") }],
            },
          ],
        });
        i += 1;
      }
      content.push({ type: "bulletList", content: items });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: TipTapNode[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push({
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: lines[i].trim().replace(/^\d+\.\s+/, "") }],
            },
          ],
        });
        i += 1;
      }
      content.push({ type: "orderedList", content: items });
      continue;
    }

    content.push({
      type: "paragraph",
      content: [{ type: "text", text: line }],
    });
    i += 1;
  }

  return content.length > 0 ? { type: "doc", content } : EMPTY_TIPTAP_DOC;
}
