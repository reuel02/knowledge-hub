import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { createNoteInputSchema } from "@/features/notes/lib/validation";
import { createNote, listNotes } from "@/features/notes/services/notes.service";

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const url = new URL(request.url);
    const notebookId = url.searchParams.get("notebookId") ?? undefined;
    const search = url.searchParams.get("search") ?? undefined;

    const notes = await listNotes(supabase, user.id, { notebookId, search });
    return jsonOk({ notes });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = createNoteInputSchema.parse(body);
    const note = await createNote(supabase, user.id, parsed);
    return jsonOk({ note }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
