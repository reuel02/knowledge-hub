import type { Content } from "@google/genai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getDashboardData } from "@/features/dashboard/services/dashboard.service";
import type {
  AIConversationMode,
  AIMessageRecord,
  AISettingsRecord,
  StudyPreferencesRecord,
} from "@/types/ai";
import { getLocalToday } from "@/utils/dates";

/**
 * Builds concise, privacy-respecting study context instead of dumping entire database tables.
 */
export async function buildSelectiveStudyContext(
  supabase: SupabaseClient,
  userId: string,
  timeZone: string,
  settings: AISettingsRecord,
  preferences: StudyPreferencesRecord,
  mode: AIConversationMode,
): Promise<string> {
  const lines: string[] = [];
  const todayISO = getLocalToday(timeZone);
  lines.push(`Current user date (${timeZone}): ${todayISO}`);

  // 1. Learning Profile & Explicit Saved Memories
  const profileParts: string[] = [];
  if (preferences.englishLevel) {
    profileParts.push(`English level: ${preferences.englishLevel}`);
  }
  profileParts.push(
    `Correction style: ${preferences.correctionDetailLevel}`,
  );
  if (preferences.dailyStudyMinutes) {
    profileParts.push(`Daily time budget: ${preferences.dailyStudyMinutes} min`);
  }
  if (preferences.learningGoals.length > 0) {
    profileParts.push(`Goals: ${preferences.learningGoals.join("; ")}`);
  }
  if (preferences.focusTopics.length > 0) {
    profileParts.push(`Focus topics: ${preferences.focusTopics.join(", ")}`);
  }
  lines.push(`Learning Profile: ${profileParts.join(" | ")}`);

  if (preferences.explicitMemories.length > 0) {
    const memoriesList = preferences.explicitMemories
      .slice(-10)
      .map((m) => `- ${m.text}`)
      .join("\n");
    lines.push(`Saved User Preferences:\n${memoriesList}`);
  }

  // 2. Compact live workspace summary when study context toggle is active
  if (
    settings.useStudyContext &&
    (mode === "general" ||
      mode === "study_analyst" ||
      mode === "study_planner" ||
      mode === "english_tutor")
  ) {
    try {
      const dash = await getDashboardData(supabase, userId, timeZone);
      const pendingCount = dash.todayTasks.filter(
        (t) => t.status === "pending",
      ).length;
      const doneCount = dash.todayTasks.length - pendingCount;
      lines.push(
        `Today's Snapshot: Streak=${dash.streak.currentStreak}d (longest ${dash.streak.longestStreak}d), ` +
          `DueCards=${dash.flashcards.dueToday}, NewCards=${dash.flashcards.newCards}, ` +
          `TasksToday=${doneCount}/${dash.todayTasks.length} completed` +
          (dash.monthlyGoal.targetDays !== null
            ? `, MonthlyGoal=${dash.monthlyGoal.studiedDays}/${dash.monthlyGoal.targetDays} days`
            : ""),
      );
    } catch {
      // Do not fail chat if compact overview cannot be resolved
    }
  }

  lines.push(
    `Privacy Scope: study_metrics=${settings.useStudyContext}, notes_read=${settings.useNotesContext}, flashcards_read=${settings.useFlashcardsContext}`,
  );

  return lines.join("\n");
}

/**
 * Deterministic sliding window trimming older turns while capping total character footprint.
 */
export function trimConversationHistory(
  messages: Pick<AIMessageRecord, "role" | "content">[],
  maxMessages = 14,
  maxChars = 16_000,
): Content[] {
  const usable = messages.filter(
    (m) =>
      (m.role === "user" || m.role === "assistant") &&
      m.content.trim().length > 0,
  );

  const recent = usable.slice(-Math.max(1, maxMessages));
  const selected: Content[] = [];
  let charSum = 0;

  for (let i = recent.length - 1; i >= 0; i -= 1) {
    const msg = recent[i];
    const cost = msg.content.length;
    if (selected.length > 0 && charSum + cost > maxChars) {
      break;
    }
    charSum += cost;
    selected.unshift({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: msg.content }],
    });
  }

  return selected;
}
