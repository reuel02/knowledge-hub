"use client";

import React from "react";
import type { Editor } from "@tiptap/react";
import {
  CheckSquare,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Minus,
  Quote,
  Table as TableIcon,
} from "lucide-react";
import { cn } from "@/utils/cn";

export interface SlashCommandItem {
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  run: (editor: Editor) => void;
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: "h1",
    label: "Heading 1",
    description: "Large section heading",
    icon: <Heading1 className="h-3.5 w-3.5" />,
    run: (editor) => editor.chain().focus().setHeading({ level: 1 }).run(),
  },
  {
    id: "h2",
    label: "Heading 2",
    description: "Medium subsection heading",
    icon: <Heading2 className="h-3.5 w-3.5" />,
    run: (editor) => editor.chain().focus().setHeading({ level: 2 }).run(),
  },
  {
    id: "h3",
    label: "Heading 3",
    description: "Small heading",
    icon: <Heading3 className="h-3.5 w-3.5" />,
    run: (editor) => editor.chain().focus().setHeading({ level: 3 }).run(),
  },
  {
    id: "bullet",
    label: "Bullet list",
    description: "Unordered list of points",
    icon: <List className="h-3.5 w-3.5" />,
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    id: "ordered",
    label: "Numbered list",
    description: "Ordered sequential list",
    icon: <ListOrdered className="h-3.5 w-3.5" />,
    run: (editor) => editor.chain().focus().toggleOrderedList().run(),
  },
  {
    id: "checklist",
    label: "Checklist",
    description: "Interactive task checkboxes",
    icon: <CheckSquare className="h-3.5 w-3.5" />,
    run: (editor) => editor.chain().focus().toggleTaskList().run(),
  },
  {
    id: "quote",
    label: "Quote",
    description: "Highlighted citation block",
    icon: <Quote className="h-3.5 w-3.5" />,
    run: (editor) => editor.chain().focus().toggleBlockquote().run(),
  },
  {
    id: "code",
    label: "Code block",
    description: "Monospace code snippet",
    icon: <Code2 className="h-3.5 w-3.5" />,
    run: (editor) => editor.chain().focus().toggleCodeBlock().run(),
  },
  {
    id: "divider",
    label: "Divider",
    description: "Horizontal visual separator",
    icon: <Minus className="h-3.5 w-3.5" />,
    run: (editor) => editor.chain().focus().setHorizontalRule().run(),
  },
  {
    id: "table",
    label: "Table",
    description: "3×3 table with header row",
    icon: <TableIcon className="h-3.5 w-3.5" />,
    run: (editor) =>
      editor
        .chain()
        .focus()
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run(),
  },
];

export function SlashCommandMenu({
  items,
  selectedIndex,
  onSelect,
}: {
  items: SlashCommandItem[];
  selectedIndex: number;
  onSelect: (item: SlashCommandItem) => void;
}) {
  if (items.length === 0) return null;

  return (
    <div
      role="listbox"
      aria-label="Insert block"
      className="z-40 w-64 rounded-lg border border-[#252525] bg-[#161616] p-1.5"
    >
      <p className="px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-[#737373]">
        Insert block
      </p>
      <div className="max-h-60 overflow-y-auto">
        {items.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={idx === selectedIndex}
            onMouseDown={(e) => {
              e.preventDefault();
              onSelect(item);
            }}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer",
              idx === selectedIndex
                ? "bg-[#252525] text-[#FFFFFF]"
                : "text-[#A3A3A3] hover:bg-[#1C1C1C] hover:text-[#F5F5F5]",
            )}
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#252525] bg-[#101010] text-[#F5F5F5]">
              {item.icon}
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-medium text-[#F5F5F5]">
                {item.label}
              </span>
              <span className="block truncate text-[10px] text-[#737373]">
                {item.description}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
