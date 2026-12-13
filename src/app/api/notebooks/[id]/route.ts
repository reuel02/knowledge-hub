import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { notebookInputSchema } from "@/features/notes/lib/validation";
import {
  deleteNotebook,
  updateNotebook,
} from "@/features/notes/services/notes.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    const body: unknown = await request.json();
    const parsed = notebookInputSchema.parse(body);
    const notebook = await updateNotebook(supabase, user.id, id, parsed);
    return jsonOk({ notebook });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    await deleteNotebook(supabase, user.id, id);
    return jsonOk({ deleted: true });
  } catch (error) {
    return jsonError(error);
  }
}
