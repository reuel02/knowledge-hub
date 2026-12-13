import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { notebookInputSchema } from "@/features/notes/lib/validation";
import {
  createNotebook,
  listNotebooks,
} from "@/features/notes/services/notes.service";

export async function GET() {
  try {
    const { supabase, user } = await requireApiAuth();
    const notebooks = await listNotebooks(supabase, user.id);
    return jsonOk({ notebooks });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = notebookInputSchema.parse(body);
    const notebook = await createNotebook(supabase, user.id, parsed);
    return jsonOk({ notebook }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
