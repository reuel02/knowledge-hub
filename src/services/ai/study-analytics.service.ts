import type { SupabaseClient } from "@supabase/supabase-js";
import { getDashboardData } from "@/features/dashboard/services/dashboard.service";
import { listDecks } from "@/features/flashcards/services/decks.service";
import {
  getTaskOccurrencesForRange,
  listTaskDefinitions,
} from "@/features/tasks/services/tasks.service";
import { AppError } from "@/lib/supabase/server";
import type { AISavedAnalysisRecord } from "@/types/ai";
import type { ReviewRating } from "@/types/database";
import { addDaysToISODate, getLocalToday } from "@/utils/dates";

export interface StudyAnalyticsSnapshot {
  periodDays: number;
  startDate: string;
  endDate: string;
  streak: {
    current: number;
    longest: number;
    studiedToday: boolean;
  };
  monthlyGoal: {
    hasGoal: boolean;
    studiedDaysInMonth: number;
    targetDays: number | null;
    remainingTargetDays: number | null;
  };
  reviews: {
    totalInPeriod: number;
    retentionGoodEasyRatePct: number | null;
    breakdown: Record<ReviewRating, number>;
    avgLapsesPerDeck: Array<{
      deckId: string;
      deckName: string;
      dueNow: number;
      totalCards: number;
      lapsesTotal: number;
    }>;
  };
  tasks: {
    activeDefinitionsCount: number;
    scheduledInPeriod: number;
    completedInPeriod: number;
    completionRatePct: number | null;
    todayPendingCount: number;
  };
}

interface ReviewLogAnalyticsRow {
  rating: ReviewRating;
  flashcard_id: string;
}

interface CardDeckLapseRow {
  id: string;
  deck_id: string;
}

interface SchedulingLapseRow {
  flashcard_id: string;
  lapses: number;
}

interface SavedAnalysisRow {
  id: string;
  conversation_id: string | null;
  title: string;
  period_days: number;
  metrics_snapshot: Record<string, unknown>;
  report_markdown: string;
  model: string;
  created_at: string;
}

export async function computeStudyAnalytics(
  supabase: SupabaseClient,
  userId: string,
  timeZone: string,
  periodDaysInput = 30,
): Promise<StudyAnalyticsSnapshot> {
  const periodDays = Math.min(365, Math.max(1, Math.round(periodDaysInput)));
  const endDate = getLocalToday(timeZone);
  const startDate = addDaysToISODate(endDate, -(periodDays - 1));

  const [dashboard, decks, taskDefs, occurrences, reviewsRes, cardsRes, schedRes] =
    await Promise.all([
      getDashboardData(supabase, userId, timeZone),
      listDecks(supabase, userId, timeZone),
      listTaskDefinitions(supabase, userId),
      getTaskOccurrencesForRange(supabase, userId, startDate, endDate),
      supabase
        .from("review_logs")
        .select("rating, flashcard_id")
        .eq("user_id", userId)
        .gte("review_date", startDate)
        .lte("review_date", endDate)
        .returns<ReviewLogAnalyticsRow[]>(),
      supabase
        .from("flashcards")
        .select("id, deck_id")
        .eq("user_id", userId)
        .returns<CardDeckLapseRow[]>(),
      supabase
        .from("flashcard_scheduling")
        .select("flashcard_id, lapses")
        .eq("user_id", userId)
        .returns<SchedulingLapseRow[]>(),
    ]);

  const reviewRows = reviewsRes.data ?? [];
  const breakdown: Record<ReviewRating, number> = {
    again: 0,
    hard: 0,
    good: 0,
    easy: 0,
  };
  for (const row of reviewRows) {
    if (row.rating in breakdown) {
      breakdown[row.rating] += 1;
    }
  }

  const totalReviews = reviewRows.length;
  const retentionGoodEasyRatePct =
    totalReviews > 0
      ? Math.round(((breakdown.good + breakdown.easy) / totalReviews) * 1000) /
        10
      : null;

  const cardDeckMap = new Map<string, string>();
  for (const c of cardsRes.data ?? []) {
    cardDeckMap.set(c.id, c.deck_id);
  }
  const deckLapsesMap = new Map<string, number>();
  for (const s of schedRes.data ?? []) {
    const deckId = cardDeckMap.get(s.flashcard_id);
    if (deckId) {
      deckLapsesMap.set(deckId, (deckLapsesMap.get(deckId) ?? 0) + (s.lapses || 0));
    }
  }

  const scheduledInPeriod = occurrences.length;
  const completedInPeriod = occurrences.filter(
    (o) => o.status === "completed",
  ).length;
  const completionRatePct =
    scheduledInPeriod > 0
      ? Math.round((completedInPeriod / scheduledInPeriod) * 1000) / 10
      : null;

  return {
    periodDays,
    startDate,
    endDate,
    streak: {
      current: dashboard.streak.currentStreak,
      longest: dashboard.streak.longestStreak,
      studiedToday: dashboard.streak.studiedToday,
    },
    monthlyGoal: {
      hasGoal: dashboard.monthlyGoal.targetDays !== null,
      studiedDaysInMonth: dashboard.monthlyGoal.studiedDays,
      targetDays: dashboard.monthlyGoal.targetDays,
      remainingTargetDays: dashboard.monthlyGoal.remainingDays,
    },
    reviews: {
      totalInPeriod: totalReviews,
      retentionGoodEasyRatePct,
      breakdown,
      avgLapsesPerDeck: decks.map((d) => ({
        deckId: d.id,
        deckName: d.name,
        dueNow: d.dueCards,
        totalCards: d.totalCards,
        lapsesTotal: deckLapsesMap.get(d.id) ?? 0,
      })),
    },
    tasks: {
      activeDefinitionsCount: taskDefs.filter((t) => t.is_active).length,
      scheduledInPeriod,
      completedInPeriod,
      completionRatePct,
      todayPendingCount: dashboard.todayTasks.filter(
        (t) => t.status === "pending",
      ).length,
    },
  };
}

function mapSavedAnalysisRow(row: SavedAnalysisRow): AISavedAnalysisRecord {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    title: row.title,
    periodDays: row.period_days,
    metricsSnapshot: row.metrics_snapshot,
    reportMarkdown: row.report_markdown,
    model: row.model,
    createdAt: row.created_at,
  };
}

export async function listSavedAnalyses(
  supabase: SupabaseClient,
  userId: string,
): Promise<AISavedAnalysisRecord[]> {
  const { data, error } = await supabase
    .from("ai_saved_analyses")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20)
    .returns<SavedAnalysisRow[]>();

  if (error) {
    throw new AppError(error.message, 500, "SAVED_ANALYSES_FETCH_FAILED");
  }

  return (data ?? []).map(mapSavedAnalysisRow);
}

export async function createSavedAnalysis(
  supabase: SupabaseClient,
  userId: string,
  input: {
    conversationId?: string | null;
    title: string;
    periodDays: number;
    metricsSnapshot: Record<string, unknown>;
    reportMarkdown: string;
    model: string;
  },
): Promise<AISavedAnalysisRecord> {
  const { data, error } = await supabase
    .from("ai_saved_analyses")
    .insert({
      user_id: userId,
      conversation_id: input.conversationId ?? null,
      title: input.title.trim(),
      period_days: input.periodDays,
      metrics_snapshot: input.metricsSnapshot,
      report_markdown: input.reportMarkdown,
      model: input.model,
    })
    .select("*")
    .single<SavedAnalysisRow>();

  if (error || !data) {
    throw new AppError(
      error?.message || "Failed to save study analysis.",
      500,
      "SAVED_ANALYSIS_CREATE_FAILED",
    );
  }

  return mapSavedAnalysisRow(data);
}
