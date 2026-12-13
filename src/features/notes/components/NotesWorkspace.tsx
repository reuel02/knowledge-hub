"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  FilePlus2,
  FileText,
  FolderPlus,
  PanelLeft,
  Pencil,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/hooks/useToast";
import type { NotebookSummary, NoteItem } from "@/types/domain";
import { cn } from "@/utils/cn";
import { formatRelativeTimestamp } from "@/utils/dates";
import { NotebookModal } from "./NotebookModal";
import { NoteEditor } from "./NoteEditor";

export interface NotesWorkspaceProps {
  initialNotebooks: NotebookSummary[];
  initialNotes: NoteItem[];
}

export function NotesWorkspace({
  initialNotebooks,
  initialNotes,
}: NotesWorkspaceProps) {
  const { toast } = useToast();

  const [notebooks, setNotebooks] =
    useState<NotebookSummary[]>(initialNotebooks);
  const [notes, setNotes] = useState<NoteItem[]>(initialNotes);
  const [selectedNotebookId, setSelectedNotebookId] = useState<string>("all");
  const [activeNoteId, setActiveNoteId] = useState<string | null>(
    initialNotes[0]?.id ?? null,
  );
  const [search, setSearch] = useState("");
  const [creatingNote, setCreatingNote] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Modals
  const [notebookModalOpen, setNotebookModalOpen] = useState(false);
  const [editingNotebook, setEditingNotebook] =
    useState<NotebookSummary | null>(null);
  const [deletingNotebook, setDeletingNotebook] =
    useState<NotebookSummary | null>(null);
  const [deletingNotebookLoading, setDeletingNotebookLoading] = useState(false);

  const [deletingNote, setDeletingNote] = useState<NoteItem | null>(null);
  const [deletingNoteLoading, setDeletingNoteLoading] = useState(false);

  const refreshNotebooks = useCallback(async () => {
    const res = await fetch("/api/notebooks");
    if (res.ok) {
      const data = (await res.json()) as { notebooks: NotebookSummary[] };
      setNotebooks(data.notebooks);
    }
  }, []);

  const refreshNotes = useCallback(async () => {
    const params = new URLSearchParams();
    if (selectedNotebookId !== "all") {
      params.set("notebookId", selectedNotebookId);
    }
    if (search.trim()) {
      params.set("search", search.trim());
    }
    const res = await fetch(`/api/notes?${params.toString()}`);
    if (res.ok) {
      const data = (await res.json()) as { notes: NoteItem[] };
      setNotes(data.notes);
      setActiveNoteId((prev) => {
        if (prev && data.notes.some((n) => n.id === prev)) return prev;
        return data.notes[0]?.id ?? null;
      });
    }
  }, [selectedNotebookId, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshNotes();
    }, 200);
    return () => clearTimeout(timer);
  }, [refreshNotes]);

  const handleCreateNote = async () => {
    const targetNotebookId =
      selectedNotebookId !== "all" ? selectedNotebookId : notebooks[0]?.id;

    if (!targetNotebookId) {
      setEditingNotebook(null);
      setNotebookModalOpen(true);
      return;
    }

    setCreatingNote(true);
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notebookId: targetNotebookId,
          title: "Untitled",
        }),
      });
      const data = (await res.json()) as { note?: NoteItem; error?: string };
      if (!res.ok || !data.note) {
        throw new Error(data.error || "Failed to create note.");
      }

      await Promise.all([refreshNotebooks(), refreshNotes()]);
      setActiveNoteId(data.note.id);
      setMobileDrawerOpen(false);
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not create note",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setCreatingNote(false);
    }
  };

  const handleDeleteNotebook = async () => {
    if (!deletingNotebook) return;
    setDeletingNotebookLoading(true);
    try {
      const res = await fetch(`/api/notebooks/${deletingNotebook.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to delete notebook.");
      }
      if (selectedNotebookId === deletingNotebook.id) {
        setSelectedNotebookId("all");
      }
      setDeletingNotebook(null);
      toast({ variant: "success", title: "Notebook deleted" });
      await Promise.all([refreshNotebooks(), refreshNotes()]);
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not delete notebook",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeletingNotebookLoading(false);
    }
  };

  const handleDeleteNote = async () => {
    if (!deletingNote) return;
    setDeletingNoteLoading(true);
    try {
      const res = await fetch(`/api/notes/${deletingNote.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Failed to delete note.");
      }
      setDeletingNote(null);
      toast({ variant: "success", title: "Note deleted" });
      await Promise.all([refreshNotebooks(), refreshNotes()]);
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not delete note",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeletingNoteLoading(false);
    }
  };

  const handleNoteSaved = useCallback(
    (updated: NoteItem) => {
      setNotes((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      void refreshNotebooks();
    },
    [refreshNotebooks],
  );

  const activeNote = notes.find((n) => n.id === activeNoteId) ?? null;

  const sidebarList = (
    <div className="flex h-full flex-col overflow-hidden rounded-lg border border-[#252525] bg-[#101010]">
      {/* Search */}
      <div className="border-b border-[#252525] p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#525252]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes..."
            aria-label="Search notes by title or content"
            className="h-8 w-full rounded-md border border-[#252525] bg-[#090909] pl-8 pr-3 text-xs text-[#F5F5F5] placeholder:text-[#525252] focus:border-[#FFFFFF] focus:outline-none"
          />
        </div>
      </div>

      {/* Notebooks section */}
      <div className="border-b border-[#252525] p-2.5">
        <div className="mb-1.5 flex items-center justify-between px-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
            Notebooks
          </span>
          <button
            type="button"
            onClick={() => {
              setEditingNotebook(null);
              setNotebookModalOpen(true);
            }}
            className="rounded p-1 text-[#A3A3A3] transition-colors hover:bg-[#161616] hover:text-[#FFFFFF] cursor-pointer"
            title="New notebook"
            aria-label="New notebook"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="max-h-44 space-y-0.5 overflow-y-auto">
          <button
            type="button"
            onClick={() => setSelectedNotebookId("all")}
            className={cn(
              "flex w-full items-center justify-between rounded px-2 py-1.5 text-xs transition-colors cursor-pointer",
              selectedNotebookId === "all"
                ? "bg-[#1C1C1C] font-medium text-[#FFFFFF]"
                : "text-[#A3A3A3] hover:bg-[#161616] hover:text-[#F5F5F5]",
            )}
          >
            <span className="flex items-center gap-1.5 truncate">
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              All Notes
            </span>
          </button>

          {notebooks.map((nb) => {
            const active = selectedNotebookId === nb.id;
            return (
              <div
                key={nb.id}
                className={cn(
                  "group flex items-center justify-between rounded px-2 py-1 text-xs transition-colors",
                  active
                    ? "bg-[#1C1C1C] font-medium text-[#FFFFFF]"
                    : "text-[#A3A3A3] hover:bg-[#161616] hover:text-[#F5F5F5]",
                )}
              >
                <button
                  type="button"
                  onClick={() => setSelectedNotebookId(nb.id)}
                  className="min-w-0 flex-1 truncate py-0.5 text-left cursor-pointer"
                >
                  {nb.name}
                </button>
                <div className="flex shrink-0 items-center gap-0.5">
                  <span className="mr-1 font-mono text-[10px] text-[#737373]">
                    {nb.noteCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNotebook(nb);
                      setNotebookModalOpen(true);
                    }}
                    className="rounded p-1 text-[#737373] opacity-75 hover:text-[#FFFFFF] group-hover:opacity-100 cursor-pointer"
                    aria-label={`Edit notebook ${nb.name}`}
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingNotebook(nb)}
                    className="rounded p-1 text-[#737373] opacity-75 hover:text-[#EF4444] group-hover:opacity-100 cursor-pointer"
                    aria-label={`Delete notebook ${nb.name}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Notes list */}
      <div className="flex-1 overflow-y-auto p-2.5">
        <div className="mb-1.5 flex items-center justify-between px-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#737373]">
            Notes ({notes.length})
          </span>
        </div>

        {notes.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-[#737373]">
            {notebooks.length === 0
              ? "Create a notebook first to start organizing notes."
              : "No notes found."}
          </p>
        ) : (
          <div className="space-y-1">
            {notes.map((n) => {
              const selected = n.id === activeNoteId;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    setActiveNoteId(n.id);
                    setMobileDrawerOpen(false);
                  }}
                  className={cn(
                    "w-full rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer",
                    selected
                      ? "border-[#FFFFFF]/40 bg-[#161616]"
                      : "border-transparent bg-transparent hover:border-[#252525] hover:bg-[#161616]/60",
                  )}
                >
                  <p className="truncate text-xs font-medium text-[#F5F5F5]">
                    {n.title || "Untitled"}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[#737373]">
                    {n.plainText || "Empty note"}
                  </p>
                  <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[#525252]">
                    <span className="truncate">{n.notebookName}</span>
                    <span>{formatRelativeTimestamp(n.updatedAt)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notes"
        description="Build your personal knowledge base across notebooks with rich structured editing."
        actions={
          <>
            <Button
              variant="secondary"
              className="lg:hidden"
              onClick={() => setMobileDrawerOpen(true)}
            >
              <PanelLeft className="h-3.5 w-3.5" />
              Browse notes
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setEditingNotebook(null);
                setNotebookModalOpen(true);
              }}
            >
              <FolderPlus className="h-3.5 w-3.5" />
              New notebook
            </Button>
            <Button
              variant="primary"
              loading={creatingNote}
              onClick={handleCreateNote}
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              New note
            </Button>
          </>
        }
      />

      {/* Mobile Notes/Notebooks Drawer */}
      {mobileDrawerOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/75 p-4 lg:hidden"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="mx-auto flex h-full max-w-sm flex-col gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="rounded-md border border-[#252525] bg-[#101010] p-1.5 text-[#F5F5F5]"
                aria-label="Close notes drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1">{sidebarList}</div>
          </div>
        </div>
      ) : null}

      {/* Main Split Workspace */}
      <div className="grid min-h-[620px] gap-4 lg:grid-cols-12">
        <div className="hidden lg:col-span-4 lg:block xl:col-span-3">
          <div className="h-[calc(100dvh-13.5rem)] min-h-[560px]">
            {sidebarList}
          </div>
        </div>

        <div className="lg:col-span-8 xl:col-span-9">
          <div className="h-[calc(100dvh-13.5rem)] min-h-[560px]">
            {activeNote ? (
              <NoteEditor
                key={activeNote.id}
                note={activeNote}
                notebooks={notebooks}
                onNoteSaved={handleNoteSaved}
                onRequestDeleteNote={(target) => setDeletingNote(target)}
              />
            ) : (
              <EmptyState
                className="h-full"
                icon={<FileText className="h-5 w-5" />}
                title={
                  notebooks.length === 0
                    ? "Create your first notebook"
                    : "Select or create a note"
                }
                description={
                  notebooks.length === 0
                    ? "Organize notes inside notebooks such as English Grammar, Software Engineering, or Personal Studies."
                    : "Choose a note from the list or create a new structured note with headings, checklists, code blocks, and tables."
                }
                action={
                  notebooks.length === 0 ? (
                    <Button
                      variant="primary"
                      onClick={() => {
                        setEditingNotebook(null);
                        setNotebookModalOpen(true);
                      }}
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                      Create notebook
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      loading={creatingNote}
                      onClick={handleCreateNote}
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      Create note
                    </Button>
                  )
                }
              />
            )}
          </div>
        </div>
      </div>

      <NotebookModal
        open={notebookModalOpen}
        onClose={() => setNotebookModalOpen(false)}
        editingNotebook={editingNotebook}
        onSaved={async (savedId) => {
          await refreshNotebooks();
          if (savedId && !editingNotebook) {
            setSelectedNotebookId(savedId);
          }
          await refreshNotes();
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingNotebook)}
        onClose={() => setDeletingNotebook(null)}
        onConfirm={handleDeleteNotebook}
        loading={deletingNotebookLoading}
        title="Delete notebook"
        description={`Delete "${deletingNotebook?.name ?? ""}" and all notes inside it?`}
      />

      <ConfirmDialog
        open={Boolean(deletingNote)}
        onClose={() => setDeletingNote(null)}
        onConfirm={handleDeleteNote}
        loading={deletingNoteLoading}
        title="Delete note"
        description={`Permanently delete "${deletingNote?.title ?? "Untitled"}"?`}
      />
    </div>
  );
}
