import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  State,
  type Card,
  type Grade,
  type RecordLogItem,
} from "ts-fsrs";
import type {
  CardSchedulingState,
  FlashcardSchedulingRow,
  ReviewRating,
} from "@/types/database";
import type { IntervalPreview } from "@/types/domain";
import { formatLocalDate } from "@/utils/dates";

const fsrsParams = generatorParameters({
  enable_fuzz: false,
  enable_short_term: true,
});

const scheduler = fsrs(fsrsParams);

const STATE_TO_FSRS: Record<CardSchedulingState, State> = {
  new: State.New,
  learning: State.Learning,
  review: State.Review,
  relearning: State.Relearning,
};

const FSRS_TO_STATE: Record<State, CardSchedulingState> = {
  [State.New]: "new",
  [State.Learning]: "learning",
  [State.Review]: "review",
  [State.Relearning]: "relearning",
};

const RATING_TO_GRADE: Record<ReviewRating, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

export const REVIEW_RATINGS: readonly ReviewRating[] = [
  "again",
  "hard",
  "good",
  "easy",
];

export function toFsrsCard(
  row: Pick<
    FlashcardSchedulingRow,
    | "state"
    | "due"
    | "stability"
    | "difficulty"
    | "elapsed_days"
    | "scheduled_days"
    | "learning_steps"
    | "reps"
    | "lapses"
    | "last_review"
  >,
  now: Date = new Date(),
): Card {
  if (row.state === "new" && row.reps === 0 && !row.last_review) {
    return createEmptyCard(now);
  }

  return {
    state: STATE_TO_FSRS[row.state],
    due: new Date(row.due),
    stability: row.stability,
    difficulty: row.difficulty,
    elapsed_days: row.elapsed_days,
    scheduled_days: row.scheduled_days,
    learning_steps: row.learning_steps,
    reps: row.reps,
    lapses: row.lapses,
    last_review: row.last_review ? new Date(row.last_review) : undefined,
  };
}

export function formatIntervalDiff(due: Date, now: Date): string {
  const diffMs = Math.max(0, due.getTime() - now.getTime());
  const diffMinutes = Math.round(diffMs / 60_000);

  if (diffMinutes < 1) {
    return "< 1m";
  }
  if (diffMinutes < 60) {
    return `${diffMinutes}m`;
  }

  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h`;
  }

  const diffDays = Math.round(diffMs / 86_400_000);
  if (diffDays < 30) {
    return `${diffDays}d`;
  }

  const diffMonths = Math.round((diffDays / 30) * 10) / 10;
  if (diffDays < 365) {
    return `${Number.isInteger(diffMonths) ? diffMonths.toFixed(0) : diffMonths}mo`;
  }

  const diffYears = Math.round((diffDays / 365) * 10) / 10;
  return `${Number.isInteger(diffYears) ? diffYears.toFixed(0) : diffYears}y`;
}

export function previewReviewIntervals(
  row: FlashcardSchedulingRow,
  now: Date = new Date(),
): Record<ReviewRating, IntervalPreview> {
  const card = toFsrsCard(row, now);
  const preview = scheduler.repeat(card, now);

  const result = {} as Record<ReviewRating, IntervalPreview>;
  for (const rating of REVIEW_RATINGS) {
    const grade = RATING_TO_GRADE[rating];
    const item: RecordLogItem = preview[grade];
    result[rating] = {
      rating,
      label: formatIntervalDiff(item.card.due, now),
      nextDue: item.card.due.toISOString(),
      nextState: FSRS_TO_STATE[item.card.state],
    };
  }
  return result;
}

export interface ScheduledReviewResult {
  nextScheduling: {
    state: CardSchedulingState;
    due: string;
    stability: number;
    difficulty: number;
    elapsed_days: number;
    scheduled_days: number;
    learning_steps: number;
    reps: number;
    lapses: number;
    last_review: string;
  };
  reviewLog: {
    rating: ReviewRating;
    state_before: CardSchedulingState;
    state_after: CardSchedulingState;
    stability_before: number;
    stability_after: number;
    difficulty_before: number;
    difficulty_after: number;
    elapsed_days: number;
    scheduled_days: number;
    due_before: string;
    due_after: string;
    reviewed_at: string;
    study_date: string;
  };
}

export function scheduleCardReview(
  currentRow: FlashcardSchedulingRow,
  rating: ReviewRating,
  timeZone: string,
  now: Date = new Date(),
): ScheduledReviewResult {
  const card = toFsrsCard(currentRow, now);
  const grade = RATING_TO_GRADE[rating];
  const outcome = scheduler.next(card, now, grade);
  const nextCard = outcome.card;
  const log = outcome.log;

  const stateBefore = currentRow.state;
  const stateAfter = FSRS_TO_STATE[nextCard.state];
  const reviewedAtIso = now.toISOString();

  return {
    nextScheduling: {
      state: stateAfter,
      due: nextCard.due.toISOString(),
      stability: nextCard.stability,
      difficulty: nextCard.difficulty,
      elapsed_days: Math.max(0, Math.round(nextCard.elapsed_days)),
      scheduled_days: Math.max(0, Math.round(nextCard.scheduled_days)),
      learning_steps: Math.max(0, Math.round(nextCard.learning_steps)),
      reps: nextCard.reps,
      lapses: nextCard.lapses,
      last_review: reviewedAtIso,
    },
    reviewLog: {
      rating,
      state_before: stateBefore,
      state_after: stateAfter,
      stability_before: currentRow.stability,
      stability_after: nextCard.stability,
      difficulty_before: currentRow.difficulty,
      difficulty_after: nextCard.difficulty,
      elapsed_days: Math.max(0, Math.round(log.elapsed_days)),
      scheduled_days: Math.max(0, Math.round(log.scheduled_days)),
      due_before: currentRow.due,
      due_after: nextCard.due.toISOString(),
      reviewed_at: reviewedAtIso,
      study_date: formatLocalDate(now, timeZone),
    },
  };
}
