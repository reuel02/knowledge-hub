import { NextRequest } from "next/server";
import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import {
  appendExplicitMemory,
  getOrCreateStudyPreferences,
  removeExplicitMemory,
  updateStudyPreferences,
} from "@/features/ai/settings/services/preferences.service";

const updatePrefsSchema = z.object({
  englishLevel: z.string().trim().max(60).nullable().optional(),
  correctionDetailLevel: z.enum(["minimal", "balanced", "detailed"]).optional(),
  dailyStudyMinutes: z.number().int().min(5).max(600).nullable().optional(),
  learningGoals: z.array(z.string().trim().min(1).max(160)).max(15).optional(),
  focusTopics: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
  preferredFormats: z.array(z.string().trim().min(1).max(80)).max(10).optional(),
});

const addMemorySchema = z.object({
  text: z.string().trim().min(2, "Memory cannot be empty").max(300),
});

export async function GET() {
  try {
    const { supabase, user } = await requireApiAuth();
    const preferences = await getOrCreateStudyPreferences(supabase, user.id);
    return jsonOk({ preferences });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await req.json();
    const parsed = updatePrefsSchema.parse(body);

    const preferences = await updateStudyPreferences(supabase, user.id, parsed);
    return jsonOk({ preferences });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await req.json();
    const parsed = addMemorySchema.parse(body);

    const preferences = await appendExplicitMemory(
      supabase,
      user.id,
      parsed.text,
    );
    return jsonOk({ preferences }, 201);
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { supabase, user } = await requireApiAuth();
    const memoryId = req.nextUrl.searchParams.get("id")?.trim();
    if (!memoryId) {
      return jsonError(new Error("Missing memory id query parameter"));
    }

    const preferences = await removeExplicitMemory(supabase, user.id, memoryId);
    return jsonOk({ preferences });
  } catch (err) {
    return jsonError(err);
  }
}
