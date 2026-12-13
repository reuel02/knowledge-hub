import { NextRequest } from "next/server";
import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import {
  deleteConversation,
  getConversationWithMessages,
  updateConversation,
} from "@/services/ai/ai-conversations.service";

const updateConversationSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  mode: z
    .enum([
      "general",
      "english_tutor",
      "flashcard_generator",
      "notes_assistant",
      "study_analyst",
      "study_planner",
    ])
    .optional(),
  modelPreference: z
    .enum(["auto", "economy", "default", "advanced"])
    .optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    const data = await getConversationWithMessages(supabase, user.id, id);
    return jsonOk(data);
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    const body: unknown = await req.json();
    const parsed = updateConversationSchema.parse(body);
    const conversation = await updateConversation(supabase, user.id, id, parsed);
    return jsonOk({ conversation });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, user } = await requireApiAuth();
    const { id } = await context.params;
    await deleteConversation(supabase, user.id, id);
    return jsonOk({ deleted: true });
  } catch (err) {
    return jsonError(err);
  }
}
