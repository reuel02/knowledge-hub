import { NextRequest } from "next/server";
import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import {
  createConversation,
  listConversations,
} from "@/services/ai/ai-conversations.service";

const createConversationSchema = z.object({
  title: z.string().trim().max(120).optional(),
  mode: z
    .enum([
      "general",
      "english_tutor",
      "flashcard_generator",
      "notes_assistant",
      "study_analyst",
      "study_planner",
    ])
    .default("general"),
  modelPreference: z
    .enum(["auto", "economy", "default", "advanced"])
    .default("auto"),
});

export async function GET() {
  try {
    const { supabase, user } = await requireApiAuth();
    const conversations = await listConversations(supabase, user.id);
    return jsonOk({ conversations });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await req.json().catch(() => ({}));
    const parsed = createConversationSchema.parse(body);

    const conversation = await createConversation(supabase, user.id, parsed);
    return jsonOk({ conversation }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
