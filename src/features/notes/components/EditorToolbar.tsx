"use client";

import React, { useState } from "react";
import type { Editor } from "@tiptap/react";
import {
  Bold,
  CheckSquare,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Palette,
  Pilcrow,
  Quote,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline,
  Unlink,
} from "lucide-react";
import { cn } from "@/utils/cn";

const TEXT_COLORS = [
  { label: "Default", value: "" },
  { label: "White", value: "#FFFFFF" },
  { label: "Muted", value: "#A3A3A3" },
  { label: "Amber", value: "#FBBF24" },
  { label: "Emerald", value: "#4ADE80" },
  { label: "Sky", value: "#60A5FA" },
  { label: "Rose", value: "#F87171" },
];

const HIGHLIGHT_COLORS = [
  { label: "None", value: "" },
  { label: "Amber", value: "rgba(245, 158, 11, 0.25)" },
  { label: "Emerald", value: "rgba(34, 197, 94, 0.25)" },
  { label: "Sky", value: "rgba(59, 130, 246, 0.25)" },
  { label: "Rose", value: "rgba(239, 68, 68, 0.25)" },
  { label: "Slate", value: "rgba(255, 255, 255, 0.16)" },
];

function ToolbarButton({
  active = false,
  disabled = false,
  onClick,
  title,
  children,
}: {
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      aria-pressed={active}
      className={cn(
        "inline-flex h-7 w-7 items-center justify-center rounded border text-xs transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-35",
        active
          ? "border-[#FFFFFF] bg-[#FFFFFF] text-[#090909]"
          : "border-transparent bg-transparent text-[#A3A3A3] hover:border-[#252525] hover:bg-[#161616] hover:text-[#F5F5F5]",
      )}
    >
      {children}
    </button>
  );
}

export function EditorToolbar({ editor }: { editor: Editor | null }) {
  const [showColorMenu, setShowColorMenu] = useState(false);
  const [showHighlightMenu, setShowHighlightMenu] = useState(false);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");

  if (!editor) return null;

  const isInTable = editor.isActive("table");

  const handleOpenLinkInput = () => {
    const existing = editor.getAttributes("link").href as string | undefined;
    setLinkUrl(existing ?? "https://");
    setShowLinkInput((prev) => !prev);
    setShowColorMenu(false);
    setShowHighlightMenu(false);
  };

  const handleApplyLink = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      setShowLinkInput(false);
      return;
    }

    if (
      !/^https?:\/\//i.test(trimmed) &&
      !/^mailto:/i.test(trimmed)
    ) {
      return;
    }

    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href: trimmed })
      .run();
    setShowLinkInput(false);
  };

  return (
    <div className="relative border-b border-[#252525] bg-[#101010] px-3 py-2">
      <div className="flex flex-wrap items-center gap-0.5">
        {/* Blocks */}
        <ToolbarButton
          title="Normal text"
          active={editor.isActive("paragraph")}
          onClick={() => editor.chain().focus().setParagraph().run()}
        >
          <Pilcrow className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          title="Heading 1"
          active={editor.isActive("heading", { level: 1 })}
          onClick={() =>
            editor.chain().focus().toggleHeading({ level: 1 }).run()
          }
        >
          <Heading1 className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          title="Heading 2"
          active={editor.isActive("heading", { level: 2 })}
          onClick={() =>
            editor.chain().focus().toggleHeading({ level: 2 }).run()
          }
        >
          <Heading2 className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          title="Heading 3"
          active={editor.isActive("heading", { level: 3 })}
          onClick={() =>
            editor.chain().focus().toggleHeading({ level: 3 }).run()
          }
        >
          <Heading3 className="h-3.5 w-3.5" />
        </ToolbarButton>

        <span className="mx-1 h-4 w-px bg-[#252525]" aria-hidden="true" />

        {/* Marks */}
        <ToolbarButton
          title="Bold"
          active={editor.isActive("bold")}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          title="Italic"
          active={editor.isActive("italic")}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          title="Underline"
          active={editor.isActive("underline")}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <Underline className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          title="Strikethrough"
          active={editor.isActive("strike")}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <Strikethrough className="h-3.5 w-3.5" />
        </ToolbarButton>

        {/* Text Color */}
        <div className="relative">
          <ToolbarButton
            title="Text color"
            active={showColorMenu}
            onClick={() => {
              setShowColorMenu((p) => !p);
              setShowHighlightMenu(false);
              setShowLinkInput(false);
            }}
          >
            <Palette className="h-3.5 w-3.5" />
          </ToolbarButton>
          {showColorMenu ? (
            <div className="absolute left-0 top-9 z-30 flex items-center gap-1 rounded-md border border-[#252525] bg-[#161616] p-1.5">
              {TEXT_COLORS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  title={`Text color: ${c.label}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (!c.value) {
                      editor.chain().focus().unsetColor().run();
                    } else {
                      editor.chain().focus().setColor(c.value).run();
                    }
                    setShowColorMenu(false);
                  }}
                  className="h-5 w-5 rounded border border-[#363636] text-[10px] font-mono cursor-pointer"
                  style={{
                    backgroundColor: c.value || "#090909",
                    color: c.value ? "#090909" : "#A3A3A3",
                  }}
                >
                  {!c.value ? "×" : ""}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Highlight Color */}
        <div className="relative">
          <ToolbarButton
            title="Highlight text"
            active={editor.isActive("highlight") || showHighlightMenu}
            onClick={() => {
              setShowHighlightMenu((p) => !p);
              setShowColorMenu(false);
              setShowLinkInput(false);
            }}
          >
            <Highlighter className="h-3.5 w-3.5" />
          </ToolbarButton>
          {showHighlightMenu ? (
            <div className="absolute left-0 top-9 z-30 flex items-center gap-1 rounded-md border border-[#252525] bg-[#161616] p-1.5">
              {HIGHLIGHT_COLORS.map((h) => (
                <button
                  key={h.label}
                  type="button"
                  title={`Highlight: ${h.label}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (!h.value) {
                      editor.chain().focus().unsetHighlight().run();
                    } else {
                      editor
                        .chain()
                        .focus()
                        .setHighlight({ color: h.value })
                        .run();
                    }
                    setShowHighlightMenu(false);
                  }}
                  className="h-5 w-5 rounded border border-[#363636] text-[10px] font-mono text-[#A3A3A3] cursor-pointer"
                  style={{ backgroundColor: h.value || "#090909" }}
                >
                  {!h.value ? "×" : ""}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <span className="mx-1 h-4 w-px bg-[#252525]" aria-hidden="true" />

        {/* Lists & Structure */}
        <ToolbarButton
          title="Bullet list"
          active={editor.isActive("bulletList")}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          title="Numbered list"
          active={editor.isActive("orderedList")}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          title="Checklist"
          active={editor.isActive("taskList")}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        >
          <CheckSquare className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          title="Blockquote"
          active={editor.isActive("blockquote")}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <Quote className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          title="Code block"
          active={editor.isActive("codeBlock")}
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        >
          <Code2 className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          title="Link"
          active={editor.isActive("link") || showLinkInput}
          onClick={handleOpenLinkInput}
        >
          <Link2 className="h-3.5 w-3.5" />
        </ToolbarButton>
        {editor.isActive("link") ? (
          <ToolbarButton
            title="Remove link"
            onClick={() => editor.chain().focus().unsetLink().run()}
          >
            <Unlink className="h-3.5 w-3.5" />
          </ToolbarButton>
        ) : null}
        <ToolbarButton
          title="Divider"
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
        >
          <Minus className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          title="Insert table"
          active={isInTable}
          onClick={() =>
            editor
              .chain()
              .focus()
              .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
              .run()
          }
        >
          <TableIcon className="h-3.5 w-3.5" />
        </ToolbarButton>
      </div>

      {/* Contextual Table Controls */}
      {isInTable ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#252525] pt-2 text-[11px]">
          <span className="font-mono text-[#737373]">Table:</span>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().addColumnAfter().run()}
            className="rounded border border-[#252525] bg-[#161616] px-2 py-0.5 text-[#A3A3A3] hover:text-[#F5F5F5] cursor-pointer"
          >
            + Col
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().deleteColumn().run()}
            className="rounded border border-[#252525] bg-[#161616] px-2 py-0.5 text-[#A3A3A3] hover:text-[#F5F5F5] cursor-pointer"
          >
            - Col
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().addRowAfter().run()}
            className="rounded border border-[#252525] bg-[#161616] px-2 py-0.5 text-[#A3A3A3] hover:text-[#F5F5F5] cursor-pointer"
          >
            + Row
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().deleteRow().run()}
            className="rounded border border-[#252525] bg-[#161616] px-2 py-0.5 text-[#A3A3A3] hover:text-[#F5F5F5] cursor-pointer"
          >
            - Row
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().deleteTable().run()}
            className="inline-flex items-center gap-1 rounded border border-[#EF4444]/30 bg-[#EF4444]/10 px-2 py-0.5 text-[#EF4444] cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
            Delete table
          </button>
        </div>
      ) : null}

      {/* Inline Link Popover */}
      {showLinkInput ? (
        <form
          onSubmit={handleApplyLink}
          className="mt-2 flex flex-wrap items-center gap-2 border-t border-[#252525] pt-2"
        >
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://example.com"
            className="h-7 min-w-[200px] flex-1 rounded border border-[#252525] bg-[#090909] px-2.5 text-xs text-[#F5F5F5] focus:border-[#FFFFFF] focus:outline-none"
          />
          <button
            type="submit"
            className="h-7 rounded border border-[#FFFFFF] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#090909] cursor-pointer"
          >
            Apply link
          </button>
          <button
            type="button"
            onClick={() => setShowLinkInput(false)}
            className="h-7 rounded border border-[#252525] px-2.5 text-xs text-[#A3A3A3] hover:text-[#F5F5F5] cursor-pointer"
          >
            Cancel
          </button>
        </form>
      ) : null}
    </div>
  );
}
