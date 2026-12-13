import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/supabase/server";
import type { NotebookRow, NoteRow, TipTapDocument } from "@/types/database";
import type { NotebookSummary, NoteItem } from "@/types/domain";
import {
  EMPTY_TIPTAP_DOC,
  extractPlainTextFromTipTap,
  normalizeTipTapDoc,
} from "../lib/tiptap-utils";

export async function listNotebooks(
  supabase: SupabaseClient,
  userId: string,
): Promise<NotebookSummary[]> {
  const [notebooksRes, noteRowsRes] = await Promise.all([
    supabase
      .from("notebooks")
      .select("*")
      .eq("user_id", userId)
      .order("name", { ascending: true })
      .returns<NotebookRow[]>(),
    supabase
      .from("notes")
      .select("notebook_id")
      .eq("user_id", userId)
      .returns<{ notebook_id: string }[]>(),
  ]);

  if (notebooksRes.error) {
    throw new AppError(notebooksRes.error.message, 500, "NOTEBOOKS_FETCH_FAILED");
  }

  const notebooks = notebooksRes.data ?? [];
  if (notebooks.length === 0) {
    return [];
  }

  const counts = new Map<string, number>();
  for (const row of noteRowsRes.data ?? []) {
    counts.set(row.notebook_id, (counts.get(row.notebook_id) ?? 0) + 1);
  }

  return notebooks.map((nb) => ({
    id: nb.id,
    name: nb.name,
    description: nb.description,
    noteCount: counts.get(nb.id) ?? 0,
    createdAt: nb.created_at,
    updatedAt: nb.updated_at,
  }));
}

export async function getNotesWorkspaceData(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ notebooks: NotebookSummary[]; notes: NoteItem[] }> {
  const [notebooksRes, notesRes] = await Promise.all([
    supabase
      .from("notebooks")
      .select("*")
      .eq("user_id", userId)
      .order("name", { ascending: true })
      .returns<NotebookRow[]>(),
    supabase
      .from("notes")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .returns<NoteRow[]>(),
  ]);

  if (notebooksRes.error) {
    throw new AppError(notebooksRes.error.message, 500, "NOTEBOOKS_FETCH_FAILED");
  }
  if (notesRes.error) {
    throw new AppError(notesRes.error.message, 500, "NOTES_FETCH_FAILED");
  }

  const nbMap = new Map<string, string>();
  for (const nb of notebooksRes.data ?? []) {
    nbMap.set(nb.id, nb.name);
  }

  const counts = new Map<string, number>();
  const notes: NoteItem[] = (notesRes.data ?? []).map((row) => {
    counts.set(row.notebook_id, (counts.get(row.notebook_id) ?? 0) + 1);
    return {
      id: row.id,
      notebookId: row.notebook_id,
      notebookName: nbMap.get(row.notebook_id) ?? "Notebook",
      title: row.title,
      content: normalizeTipTapDoc(row.content),
      plainText: row.plain_text ?? "",
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });

  const notebooks: NotebookSummary[] = (notebooksRes.data ?? []).map((nb) => ({
    id: nb.id,
    name: nb.name,
    description: nb.description,
    noteCount: counts.get(nb.id) ?? 0,
    createdAt: nb.created_at,
    updatedAt: nb.updated_at,
  }));

  return { notebooks, notes };
}

export async function createNotebook(
  supabase: SupabaseClient,
  userId: string,
  input: { name: string; description?: string | null },
): Promise<NotebookRow> {
  const { data, error } = await supabase
    .from("notebooks")
    .insert({
      user_id: userId,
      name: input.name.trim(),
      description: input.description?.trim() || null,
    })
    .select("*")
    .single<NotebookRow>();

  if (error || !data) {
    if (error?.code === "23505") {
      throw new AppError(
        "A notebook with that name already exists.",
        409,
        "DUPLICATE_NOTEBOOK",
      );
    }
    throw new AppError(
      error?.message ?? "Failed to create notebook.",
      500,
      "NOTEBOOK_CREATE_FAILED",
    );
  }

  return data;
}

export async function updateNotebook(
  supabase: SupabaseClient,
  userId: string,
  notebookId: string,
  input: { name: string; description?: string | null },
): Promise<NotebookRow> {
  const { data, error } = await supabase
    .from("notebooks")
    .update({
      name: input.name.trim(),
      description: input.description?.trim() || null,
    })
    .eq("id", notebookId)
    .eq("user_id", userId)
    .select("*")
    .single<NotebookRow>();

  if (error || !data) {
    if (error?.code === "23505") {
      throw new AppError(
        "A notebook with that name already exists.",
        409,
        "DUPLICATE_NOTEBOOK",
      );
    }
    if (error?.code === "PGRST116") {
      throw new AppError("Notebook not found.", 404, "NOTEBOOK_NOT_FOUND");
    }
    throw new AppError(
      error?.message ?? "Failed to update notebook.",
      500,
      "NOTEBOOK_UPDATE_FAILED",
    );
  }

  return data;
}

export async function deleteNotebook(
  supabase: SupabaseClient,
  userId: string,
  notebookId: string,
): Promise<void> {
  const { error } = await supabase
    .from("notebooks")
    .delete()
    .eq("id", notebookId)
    .eq("user_id", userId);

  if (error) {
    throw new AppError(error.message, 500, "NOTEBOOK_DELETE_FAILED");
  }
}

export async function listNotes(
  supabase: SupabaseClient,
  userId: string,
  filters: { notebookId?: string; search?: string } = {},
): Promise<NoteItem[]> {
  let query = supabase
    .from("notes")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });

  if (filters.notebookId && filters.notebookId !== "all") {
    query = query.eq("notebook_id", filters.notebookId);
  }

  const [notesRes, notebooksRes] = await Promise.all([
    query.returns<NoteRow[]>(),
    supabase
      .from("notebooks")
      .select("id, name")
      .eq("user_id", userId)
      .returns<Pick<NotebookRow, "id" | "name">[]>(),
  ]);

  if (notesRes.error) {
    throw new AppError(notesRes.error.message, 500, "NOTES_FETCH_FAILED");
  }

  const nbMap = new Map<string, string>();
  for (const nb of notebooksRes.data ?? []) {
    nbMap.set(nb.id, nb.name);
  }

  let items: NoteItem[] = (notesRes.data ?? []).map((row) => ({
    id: row.id,
    notebookId: row.notebook_id,
    notebookName: nbMap.get(row.notebook_id) ?? "Notebook",
    title: row.title,
    content: normalizeTipTapDoc(row.content),
    plainText: row.plain_text ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim().toLowerCase();
    items = items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.plainText.toLowerCase().includes(q) ||
        item.notebookName.toLowerCase().includes(q),
    );
  }

  return items;
}

export async function getNoteById(
  supabase: SupabaseClient,
  userId: string,
  noteId: string,
): Promise<NoteItem> {
  const { data: row, error } = await supabase
    .from("notes")
    .select("*")
    .eq("id", noteId)
    .eq("user_id", userId)
    .single<NoteRow>();

  if (error || !row) {
    throw new AppError("Note not found.", 404, "NOTE_NOT_FOUND");
  }

  const { data: nb } = await supabase
    .from("notebooks")
    .select("name")
    .eq("id", row.notebook_id)
    .eq("user_id", userId)
    .maybeSingle<Pick<NotebookRow, "name">>();

  return {
    id: row.id,
    notebookId: row.notebook_id,
    notebookName: nb?.name ?? "Notebook",
    title: row.title,
    content: normalizeTipTapDoc(row.content),
    plainText: row.plain_text ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function createNote(
  supabase: SupabaseClient,
  userId: string,
  input: {
    notebookId: string;
    title?: string;
    content?: unknown;
    plainText?: string;
  },
): Promise<NoteItem> {
  const doc: TipTapDocument = input.content
    ? normalizeTipTapDoc(input.content)
    : EMPTY_TIPTAP_DOC;
  const plainText =
    typeof input.plainText === "string"
      ? input.plainText
      : extractPlainTextFromTipTap(doc);

  const { data, error } = await supabase
    .from("notes")
    .insert({
      user_id: userId,
      notebook_id: input.notebookId,
      title: input.title?.trim() || "Untitled",
      content: doc,
      plain_text: plainText,
    })
    .select("*")
    .single<NoteRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? "Failed to create note.",
      500,
      "NOTE_CREATE_FAILED",
    );
  }

  return getNoteById(supabase, userId, data.id);
}

export async function updateNote(
  supabase: SupabaseClient,
  userId: string,
  noteId: string,
  input: {
    notebookId?: string;
    title?: string;
    content?: unknown;
    plainText?: string;
  },
): Promise<NoteItem> {
  const updates: Record<string, unknown> = {};

  if (input.notebookId !== undefined) {
    updates.notebook_id = input.notebookId;
  }
  if (input.title !== undefined) {
    updates.title = input.title.trim() || "Untitled";
  }
  if (input.content !== undefined) {
    const normalized = normalizeTipTapDoc(input.content);
    updates.content = normalized;
    updates.plain_text =
      typeof input.plainText === "string"
        ? input.plainText
        : extractPlainTextFromTipTap(normalized);
  } else if (input.plainText !== undefined) {
    updates.plain_text = input.plainText;
  }

  const { error } = await supabase
    .from("notes")
    .update(updates)
    .eq("id", noteId)
    .eq("user_id", userId);

  if (error) {
    throw new AppError(error.message, 500, "NOTE_UPDATE_FAILED");
  }

  return getNoteById(supabase, userId, noteId);
}

export async function deleteNote(
  supabase: SupabaseClient,
  userId: string,
  noteId: string,
): Promise<void> {
  const { error } = await supabase
    .from("notes")
    .delete()
    .eq("id", noteId)
    .eq("user_id", userId);

  if (error) {
    throw new AppError(error.message, 500, "NOTE_DELETE_FAILED");
  }
}
