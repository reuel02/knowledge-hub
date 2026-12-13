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
import {
  NoteAIAssistantMenu,
  NoteAIPreviewBanner,
  type NoteAISuggestionResult,
} from "@/features/ai/notes-assistant/components/NoteAIAssistantPanel";
import { useToast } from "@/hooks/useToast";
import type { GeneratedFlashcardDraft, NoteAssistAction } from "@/types/ai";
import type { TipTapDocument } from "@/types/database";
import type { NotebookSummary, NoteItem } from "@/types/domain";
import { formatRelativeTimestamp } from "@/utils/dates";
import { markdownToTiptapDoc } from "../lib/tiptap-utils";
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
  const { toast } = useToast();
  const [title, setTitle] = useState(note.title);
  const [notebookId, setNotebookId] = useState(note.notebookId);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);

  // Notes AI Assistant state
  const [aiMenuOpen, setAiMenuOpen] = useState(false);
  const [aiLoadingAction, setAiLoadingAction] =
    useState<NoteAssistAction | null>(null);
  const [hasSelection, setHasSelection] = useState(false);
  const [aiResult, setAiResult] = useState<NoteAISuggestionResult | null>(null);
  const aiSelectionRef = useRef<{ from: number; to: number }>({
    from: 0,
    to: 0,
  });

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
    onSelectionUpdate: ({ editor: activeEditor }) => {
      const { from, to } = activeEditor.state.selection;
      setHasSelection(to > from);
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

  const handleRunNoteAI = async (
    action: NoteAssistAction,
    customPrompt?: string,
  ) => {
    if (!editor) return;
    setAiMenuOpen(false);
    setAiLoadingAction(action);

    const { from, to } = editor.state.selection;
    const selectedText =
      to > from ? editor.state.doc.textBetween(from, to, "\n") : "";
    const noteText = editor.getText();
    aiSelectionRef.current = { from, to };

    try {
      const res = await fetch("/api/ai/notes/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          noteTitle: title.trim() || undefined,
          selectedText: selectedText.trim() || undefined,
          noteText: noteText.trim() || undefined,
          customPrompt,
        }),
      });
      const payload = (await res.json()) as {
        action?: NoteAssistAction;
        suggestion?: string;
        drafts?: GeneratedFlashcardDraft[];
        suggestedDeckName?: string;
        model?: string;
        wasDowngraded?: boolean;
        estimatedCostUsd?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error || "Failed to get AI assistance.");
      }

      setAiResult({
        action,
        customPrompt,
        usedSelection: Boolean(selectedText.trim()),
        suggestion: payload.suggestion,
        drafts: payload.drafts,
        suggestedDeckName: payload.suggestedDeckName,
        model: payload.model ?? "",
        wasDowngraded: Boolean(payload.wasDowngraded),
        estimatedCostUsd: payload.estimatedCostUsd ?? 0,
      });
    } catch (err) {
      toast({
        variant: "error",
        title: "Notes AI request failed",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setAiLoadingAction(null);
    }
  };

  const handleReplaceFromAI = (text: string, usedSelection: boolean) => {
    if (!editor) return;
    if (usedSelection && aiSelectionRef.current.to > aiSelectionRef.current.from) {
      editor
        .chain()
        .focus()
        .insertContentAt(aiSelectionRef.current, text)
        .run();
    } else {
      const doc = markdownToTiptapDoc(text);
      editor.commands.setContent(doc);
      const plainText = editor.getText();
      scheduleAutosave({
        noteId: note.id,
        title: latestPayloadRef.current.title,
        notebookId: latestPayloadRef.current.notebookId,
        content: editor.getJSON() as TipTapDocument,
        plainText,
      });
    }
    setAiResult(null);
  };

  const handleInsertBelowFromAI = (text: string) => {
    if (!editor) return;
    const doc = markdownToTiptapDoc(text);
    const insertPos =
      aiSelectionRef.current.to > aiSelectionRef.current.from
        ? aiSelectionRef.current.to
        : editor.state.doc.content.size;
    editor.chain().focus().insertContentAt(insertPos, doc.content).run();
    setAiResult(null);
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
    <div className="flex h-full flex-col rounded-lg border border-[#242424] bg-[#090909]">
      {/* Note Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-lg border-b border-[#242424] bg-[#121212] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#8A8A93]">
          <select
            aria-label="Move note to notebook"
            value={notebookId}
            onChange={(e) => handleNotebookMove(e.target.value)}
            className="h-7 rounded border border-[#242424] bg-[#090909] px-2 text-xs text-[#F5F5F5] focus:border-[#FFFFFF] focus:outline-none"
          >
            {notebooks.map((nb) => (
              <option key={nb.id} value={nb.id}>
                {nb.name}
              </option>
            ))}
          </select>

          <span className="hidden font-mono text-xs sm:inline">
            Created {formatRelativeTimestamp(note.createdAt)} · Updated{" "}
            {formatRelativeTimestamp(note.updatedAt)}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <NoteAIAssistantMenu
            menuOpen={aiMenuOpen}
            onToggleMenu={() => setAiMenuOpen((p) => !p)}
            loadingAction={aiLoadingAction}
            hasSelection={hasSelection}
            onRunAction={handleRunNoteAI}
          />

          {/* Discrete autosave indicator */}
          <div aria-live="polite" className="flex items-center gap-1.5 text-xs">
            {saveStatus === "saving" ? (
              <span className="inline-flex items-center gap-1 text-[#A1A1AA]">
                <Loader2 className="h-3 w-3 animate-spin" />
                Saving...
              </span>
            ) : saveStatus === "error" ? (
              <button
                type="button"
                onClick={() => void performSave(latestPayloadRef.current)}
                title={saveError || "Retry saving note"}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#F87171]/40 bg-[#F87171]/10 px-2 py-0.5 text-[#F87171]"
              >
                <AlertCircle className="h-3 w-3" />
                <span>Error saving</span>
                <RefreshCw className="ml-0.5 h-3 w-3" />
              </button>
            ) : saveStatus === "dirty" ? (
              <span className="text-[#8A8A93]">Unsaved changes...</span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[#8A8A93]">
                <Check className="h-3 w-3 text-[#4ADE80]" />
                Saved
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onRequestDeleteNote(note)}
            className="cursor-pointer rounded p-1.5 text-[#8A8A93] transition-colors hover:bg-[#181818] hover:text-[#F87171]"
            aria-label="Delete note"
            title="Delete note"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Formatting Toolbar */}
      <EditorToolbar editor={editor} />

      {/* Non-destructive AI Suggestion Preview */}
      {aiResult ? (
        <NoteAIPreviewBanner
          key={`${aiResult.action}-${aiResult.model}-${aiResult.suggestion?.slice(0, 20) ?? "cards"}`}
          result={aiResult}
          loading={aiLoadingAction !== null}
          onReplaceTarget={handleReplaceFromAI}
          onInsertBelow={handleInsertBelowFromAI}
          onRegenerate={() =>
            void handleRunNoteAI(aiResult.action, aiResult.customPrompt)
          }
          onDiscard={() => setAiResult(null)}
        />
      ) : null}

      {/* Title + Editor Canvas */}
      <div className="relative flex-1 overflow-y-auto">
        <div className="border-b border-[#242424]/70 px-5 pt-5 pb-3 sm:px-8 sm:pt-6">
          <input
            type="text"
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder="Untitled note"
            aria-label="Note title"
            className="w-full bg-transparent text-2xl font-semibold tracking-tight text-[#FFFFFF] placeholder:text-[#8A8A93] focus:outline-none"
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
