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
