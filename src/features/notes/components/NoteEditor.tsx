"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Highlight from "@tiptap/extension-highlight";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import Link from "@tiptap/extension-link";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import {
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from "@tiptap/extension-table";
import Placeholder from "@tiptap/extension-placeholder";
import { AlertCircle, Check, Loader2, RefreshCw, Trash2 } from "lucide-react";
import type { TipTapDocument } from "@/types/database";
import type { NotebookSummary, NoteItem } from "@/types/domain";
import { formatRelativeTimestamp } from "@/utils/dates";
import { EditorToolbar } from "./EditorToolbar";
import {
  SLASH_COMMANDS,
  SlashCommandMenu,
  type SlashCommandItem,
} from "./SlashCommandMenu";

type SaveStatus = "saved" | "saving" | "dirty" | "error";

export interface NoteEditorProps {
  note: NoteItem;
  notebooks: NotebookSummary[];
  onNoteSaved: (updated: NoteItem) => void;
  onRequestDeleteNote: (note: NoteItem) => void;
}

export function NoteEditor({
  note,
  notebooks,
  onNoteSaved,
  onRequestDeleteNote,
}: NoteEditorProps) {
  const [title, setTitle] = useState(note.title);
  const [notebookId, setNotebookId] = useState(note.notebookId);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);

  // Slash command menu state
  const [slashState, setSlashState] = useState<{
    open: boolean;
    query: string;
    from: number;
    to: number;
    selectedIndex: number;
  }>({ open: false, query: "", from: 0, to: 0, selectedIndex: 0 });

  const latestPayloadRef = useRef<{
    noteId: string;
    title: string;
    notebookId: string;
    content: TipTapDocument;
    plainText: string;
  }>({
    noteId: note.id,
    title: note.title,
    notebookId: note.notebookId,
    content: note.content,
    plainText: note.plainText,
  });

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);

  const performSave = useCallback(
    async (payload: {
      noteId: string;
      title: string;
      notebookId: string;
      content: TipTapDocument;
      plainText: string;
    }) => {
      setSaveStatus("saving");
      setSaveError(null);

      try {
        const res = await fetch(`/api/notes/${payload.noteId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: payload.title.trim() || "Untitled",
            notebookId: payload.notebookId,
            content: payload.content,
            plainText: payload.plainText,
          }),
        });

        const data = (await res.json()) as { note?: NoteItem; error?: string };
        if (!res.ok || !data.note) {
          throw new Error(data.error || "Failed to save note.");
        }

        dirtyRef.current = false;
        setSaveStatus("saved");
        onNoteSaved(data.note);
      } catch (err) {
        setSaveStatus("error");
        setSaveError(
          err instanceof Error ? err.message : "Network error while saving.",
        );
      }
    },
    [onNoteSaved],
  );

  const scheduleAutosave = useCallback(
    (nextPayload: {
      noteId: string;
      title: string;
      notebookId: string;
      content: TipTapDocument;
      plainText: string;
    }) => {
      latestPayloadRef.current = nextPayload;
      dirtyRef.current = true;
      setSaveStatus("dirty");

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(() => {
        void performSave(latestPayloadRef.current);
      }, 800);
    },
    [performSave],
  );

  const filteredSlashItems = SLASH_COMMANDS.filter(
    (item) =>
      !slashState.query ||
      item.label.toLowerCase().includes(slashState.query.toLowerCase()) ||
      item.description.toLowerCase().includes(slashState.query.toLowerCase()),
  );

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: false,
        underline: false,
      }),
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        protocols: ["http", "https", "mailto"],
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({
        placeholder: "Write your study notes, or type / to insert a block...",
      }),
    ],
    content: note.content,
    editorProps: {
      attributes: {
        class: "kh-prose min-h-[420px] px-5 py-5 sm:px-8 sm:py-6",
      },
      handleKeyDown: (_view, event) => {
        if (!slashState.open) return false;
        if (event.key === "ArrowDown") {
          event.preventDefault();
          setSlashState((prev) => ({
            ...prev,
            selectedIndex:
              filteredSlashItems.length > 0
                ? (prev.selectedIndex + 1) % filteredSlashItems.length
                : 0,
          }));
          return true;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          setSlashState((prev) => ({
            ...prev,
            selectedIndex:
              filteredSlashItems.length > 0
                ? (prev.selectedIndex - 1 + filteredSlashItems.length) %
                  filteredSlashItems.length
                : 0,
          }));
          return true;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          setSlashState((prev) => ({ ...prev, open: false }));
          return true;
        }
        if (event.key === "Enter" && filteredSlashItems.length > 0) {
          event.preventDefault();
          const chosen = filteredSlashItems[slashState.selectedIndex];
          if (chosen && editor) {
            editor
              .chain()
              .focus()
              .deleteRange({ from: slashState.from, to: slashState.to })
              .run();
            chosen.run(editor);
            setSlashState((prev) => ({ ...prev, open: false }));
          }
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: activeEditor }) => {
      const json = activeEditor.getJSON() as TipTapDocument;
      const plainText = activeEditor.getText();

      // Detect slash command at start of block or after space
      const { from } = activeEditor.state.selection;
      const textBefore = activeEditor.state.doc.textBetween(
        Math.max(0, from - 32),
        from,
        "\n",
      );
      const slashMatch = /(?:^|\s)\/([a-zA-Z0-9]*)$/.exec(textBefore);
      if (slashMatch) {
        const query = slashMatch[1] ?? "";
        const matchStart = from - query.length - 1;
        setSlashState({
          open: true,
          query,
          from: matchStart,
          to: from,
          selectedIndex: 0,
        });
      } else {
        setSlashState((prev) => (prev.open ? { ...prev, open: false } : prev));
      }

      scheduleAutosave({
        noteId: note.id,
        title: latestPayloadRef.current.title,
        notebookId: latestPayloadRef.current.notebookId,
        content: json,
        plainText,
      });
    },
  });

  // Warn user before leaving page with unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      // Flush pending dirty changes when switching away from this note
      if (dirtyRef.current) {
        void fetch(`/api/notes/${latestPayloadRef.current.noteId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({
            title: latestPayloadRef.current.title.trim() || "Untitled",
            notebookId: latestPayloadRef.current.notebookId,
            content: latestPayloadRef.current.content,
            plainText: latestPayloadRef.current.plainText,
          }),
        });
      }
    };
  }, []);

  const handleTitleChange = (nextTitle: string) => {
    setTitle(nextTitle);
    scheduleAutosave({
      ...latestPayloadRef.current,
      title: nextTitle,
    });
  };

  const handleNotebookMove = (nextNotebookId: string) => {
    setNotebookId(nextNotebookId);
    const nextPayload = {
      ...latestPayloadRef.current,
      notebookId: nextNotebookId,
    };
    latestPayloadRef.current = nextPayload;
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    void performSave(nextPayload);
  };

  const handleSelectSlashItem = (item: SlashCommandItem) => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .deleteRange({ from: slashState.from, to: slashState.to })
      .run();
    item.run(editor);
    setSlashState((prev) => ({ ...prev, open: false }));
  };

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-lg border border-[#252525] bg-[#090909]">
      {/* Note Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252525] bg-[#101010] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#737373]">
          <select
            aria-label="Move note to notebook"
            value={notebookId}
            onChange={(e) => handleNotebookMove(e.target.value)}
            className="h-7 rounded border border-[#252525] bg-[#090909] px-2 text-xs text-[#F5F5F5] focus:border-[#FFFFFF] focus:outline-none"
          >
            {notebooks.map((nb) => (
              <option key={nb.id} value={nb.id}>
                {nb.name}
              </option>
            ))}
          </select>

          <span className="hidden font-mono text-[11px] sm:inline">
            Created {formatRelativeTimestamp(note.createdAt)} · Updated{" "}
            {formatRelativeTimestamp(note.updatedAt)}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {/* Discrete autosave indicator */}
          <div aria-live="polite" className="flex items-center gap-1.5 text-xs">
            {saveStatus === "saving" ? (
              <span className="inline-flex items-center gap-1 text-[#A3A3A3]">
                <Loader2 className="h-3 w-3 animate-spin" />
                Saving...
              </span>
            ) : saveStatus === "error" ? (
              <button
                type="button"
                onClick={() => void performSave(latestPayloadRef.current)}
                title={saveError || "Retry saving note"}
                className="inline-flex items-center gap-1 rounded border border-[#EF4444]/40 bg-[#EF4444]/10 px-2 py-0.5 text-[#EF4444] cursor-pointer"
              >
                <AlertCircle className="h-3 w-3" />
                <span>Error saving</span>
                <RefreshCw className="ml-0.5 h-3 w-3" />
              </button>
            ) : saveStatus === "dirty" ? (
              <span className="text-[#737373]">Unsaved changes...</span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[#737373]">
                <Check className="h-3 w-3 text-[#22C55E]" />
                Saved
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onRequestDeleteNote(note)}
            className="rounded p-1.5 text-[#737373] transition-colors hover:bg-[#161616] hover:text-[#EF4444] cursor-pointer"
            aria-label="Delete note"
            title="Delete note"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Formatting Toolbar */}
      <EditorToolbar editor={editor} />

      {/* Title + Editor Canvas */}
      <div className="relative flex-1 overflow-y-auto">
        <div className="border-b border-[#252525]/60 px-5 pt-5 pb-3 sm:px-8 sm:pt-6">
          <input
            type="text"
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder="Untitled note"
            aria-label="Note title"
            className="w-full bg-transparent text-2xl font-semibold tracking-tight text-[#FFFFFF] placeholder:text-[#525252] focus:outline-none"
          />
        </div>

        <EditorContent editor={editor} />

        {slashState.open && filteredSlashItems.length > 0 ? (
          <div className="sticky bottom-4 left-5 z-40 ml-5 mb-4 sm:ml-8">
            <SlashCommandMenu
              items={filteredSlashItems}
              selectedIndex={slashState.selectedIndex}
              onSelect={handleSelectSlashItem}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
