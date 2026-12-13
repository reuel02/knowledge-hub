import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/supabase/server";
import type {
  CorrectionDetailLevel,
  StudyMemoryItem,
  StudyPreferencesRecord,
} from "@/types/ai";

interface StudyPreferencesRow {
  user_id: string;
  english_level: string | null;
  correction_detail_level: string;
  daily_study_minutes: number | null;
  learning_goals: unknown;
  focus_topics: unknown;
  preferred_formats: unknown;
  explicit_memories: unknown;
  updated_at: string;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function asMemoryArray(value: unknown): StudyMemoryItem[] {
  if (!Array.isArray(value)) return [];
  const items: StudyMemoryItem[] = [];
  for (const entry of value) {
    if (
      entry &&
      typeof entry === "object" &&
      "id" in entry &&
      "text" in entry &&
      typeof (entry as { id: unknown }).id === "string" &&
      typeof (entry as { text: unknown }).text === "string"
    ) {
      const typed = entry as { id: string; text: string; createdAt?: string };
      items.push({
        id: typed.id,
        text: typed.text,
        createdAt:
          typeof typed.createdAt === "string"
            ? typed.createdAt
            : new Date().toISOString(),
      });
    }
  }
  return items;
}

function mapPreferencesRow(row: StudyPreferencesRow): StudyPreferencesRecord {
  const level =
    row.correction_detail_level === "minimal" ||
    row.correction_detail_level === "detailed"
      ? row.correction_detail_level
      : "balanced";

  return {
    userId: row.user_id,
    englishLevel: row.english_level,
    correctionDetailLevel: level as CorrectionDetailLevel,
    dailyStudyMinutes: row.daily_study_minutes,
    learningGoals: asStringArray(row.learning_goals),
    focusTopics: asStringArray(row.focus_topics),
    preferredFormats: asStringArray(row.preferred_formats),
    explicitMemories: asMemoryArray(row.explicit_memories),
    updatedAt: row.updated_at,
  };
}

export async function getOrCreateStudyPreferences(
  supabase: SupabaseClient,
  userId: string,
): Promise<StudyPreferencesRecord> {
  const { data: existing, error } = await supabase
    .from("study_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle<StudyPreferencesRow>();

  if (error) {
    throw new AppError(error.message, 500, "STUDY_PREFS_READ_FAILED");
  }

  if (existing) {
    return mapPreferencesRow(existing);
  }

  const { data: created, error: insertError } = await supabase
    .from("study_preferences")
    .upsert(
      {
        user_id: userId,
        correction_detail_level: "balanced",
      },
      { onConflict: "user_id" },
    )
    .select("*")
    .single<StudyPreferencesRow>();

  if (insertError || !created) {
    throw new AppError(
      insertError?.message || "Failed to initialize study preferences.",
      500,
      "STUDY_PREFS_INIT_FAILED",
    );
  }

  return mapPreferencesRow(created);
}

export interface UpdateStudyPreferencesInput {
  englishLevel?: string | null;
  correctionDetailLevel?: CorrectionDetailLevel;
  dailyStudyMinutes?: number | null;
  learningGoals?: string[];
  focusTopics?: string[];
  preferredFormats?: string[];
  explicitMemories?: StudyMemoryItem[];
}

export async function updateStudyPreferences(
  supabase: SupabaseClient,
  userId: string,
  input: UpdateStudyPreferencesInput,
): Promise<StudyPreferencesRecord> {
  const current = await getOrCreateStudyPreferences(supabase, userId);

  const patch = {
    english_level:
      input.englishLevel !== undefined
        ? input.englishLevel?.trim() || null
        : current.englishLevel,
    correction_detail_level:
      input.correctionDetailLevel ?? current.correctionDetailLevel,
    daily_study_minutes:
      input.dailyStudyMinutes !== undefined
        ? input.dailyStudyMinutes
        : current.dailyStudyMinutes,
    learning_goals:
      input.learningGoals !== undefined
        ? input.learningGoals.map((g) => g.trim()).filter(Boolean)
        : current.learningGoals,
    focus_topics:
      input.focusTopics !== undefined
        ? input.focusTopics.map((t) => t.trim()).filter(Boolean)
        : current.focusTopics,
    preferred_formats:
      input.preferredFormats !== undefined
        ? input.preferredFormats.map((f) => f.trim()).filter(Boolean)
        : current.preferredFormats,
    explicit_memories:
      input.explicitMemories !== undefined
        ? input.explicitMemories
        : current.explicitMemories,
  };

  const { data, error } = await supabase
    .from("study_preferences")
    .update(patch)
    .eq("user_id", userId)
    .select("*")
    .single<StudyPreferencesRow>();

  if (error || !data) {
    throw new AppError(
      error?.message || "Failed to update study preferences.",
      500,
      "STUDY_PREFS_UPDATE_FAILED",
    );
  }

  return mapPreferencesRow(data);
}

export async function appendExplicitMemory(
  supabase: SupabaseClient,
  userId: string,
  text: string,
): Promise<StudyPreferencesRecord> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new AppError("Memory text cannot be empty.", 400, "INVALID_MEMORY");
  }

  const current = await getOrCreateStudyPreferences(supabase, userId);
  const exists = current.explicitMemories.some(
    (m) => m.text.toLowerCase() === trimmed.toLowerCase(),
  );
  if (exists) {
    return current;
  }

  const nextMemories: StudyMemoryItem[] = [
    ...current.explicitMemories,
    {
      id: randomUUID(),
      text: trimmed.slice(0, 300),
      createdAt: new Date().toISOString(),
    },
  ].slice(-30);

  return updateStudyPreferences(supabase, userId, {
    explicitMemories: nextMemories,
  });
}

export async function removeExplicitMemory(
  supabase: SupabaseClient,
  userId: string,
  memoryId: string,
): Promise<StudyPreferencesRecord> {
  const current = await getOrCreateStudyPreferences(supabase, userId);
  const nextMemories = current.explicitMemories.filter(
    (item) => item.id !== memoryId,
  );
  return updateStudyPreferences(supabase, userId, {
    explicitMemories: nextMemories,
  });
}
