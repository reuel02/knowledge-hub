import type {
  AudioStatus,
  CardSchedulingState,
  CardType,
  FlashcardSchedulingRow,
  FlashcardTypeData,
  RecurrenceConfig,
  RecurrenceType,
  ReviewRating,
  RichTextSegment,
  TaskOccurrenceStatus,
  TipTapDocument,
} from "./database";

export interface DeckSummary {
  id: string;
  name: string;
  description: string | null;
  totalCards: number;
  newCards: number;
  learningCards: number;
  dueCards: number;
  createdAt: string;
  updatedAt: string;
}

export interface CategorySummary {
  id: string;
  name: string;
  cardCount?: number;
  createdAt: string;
}

export interface FlashcardItem {
  id: string;
  deckId: string;
  deckName: string;
  cardType: CardType;
  frontContent: RichTextSegment[];
  frontPlain: string;
  backContent: RichTextSegment[];
  backPlain: string;
  typeData: FlashcardTypeData;
  audioStoragePath: string | null;
  audioTextHash: string | null;
  audioStatus: AudioStatus;
  audioError: string | null;
  audioProvider: string | null;
  audioGeneratedAt: string | null;
  categories: CategorySummary[];
  scheduling: FlashcardSchedulingRow;
  createdAt: string;
  updatedAt: string;
}

export interface IntervalPreview {
  rating: ReviewRating;
  label: string;
  nextDue: string;
  nextState: CardSchedulingState;
}

export interface ReviewCardItem extends FlashcardItem {
  intervalPreviews: Record<ReviewRating, IntervalPreview>;
}

export interface ResolvedTaskOccurrence {
  taskId: string;
  occurrenceId: string | null;
  title: string;
  notes: string | null;
  recurrenceType: RecurrenceType;
  recurrenceConfig: RecurrenceConfig;
  recurrenceSummary: string;
  occurrenceDate: string;
  status: TaskOccurrenceStatus;
  completedAt: string | null;
  isActive: boolean;
  startDate: string;
  endDate: string | null;
}

export type MonthlyGoalStatus = "in_progress" | "completed" | "not_completed";

export interface MonthlyGoalProgress {
  id: string | null;
  year: number;
  month: number;
  targetDays: number | null;
  studiedDays: number;
  remainingDays: number;
  percentage: number;
  daysInMonth: number;
  status: MonthlyGoalStatus | "unset";
}

export interface StreakSummary {
  currentStreak: number;
  longestStreak: number;
  studiedToday: boolean;
  motivationMessage: string;
  last7Days: {
    isoDate: string;
    label: string;
    studied: boolean;
    isToday: boolean;
  }[];
}

export interface CalendarDayReview {
  id: string;
  flashcardId: string | null;
  deckName: string | null;
  frontPlain: string | null;
  rating: ReviewRating;
  reviewedAt: string;
}

export interface CalendarDaySummary {
  isoDate: string;
  inCurrentMonth: boolean;
  isToday: boolean;
  isStudied: boolean;
  completedTasksCount: number;
  pendingTasksCount: number;
  scheduledTasksCount: number;
  reviewsCount: number;
  tasks: ResolvedTaskOccurrence[];
  reviews: CalendarDayReview[];
  ratingBreakdown: Record<ReviewRating, number>;
}

export interface CalendarMonthData {
  year: number;
  month: number;
  today: string;
  days: CalendarDaySummary[];
  studiedDaysInMonth: number;
  goalTargetDays: number | null;
}

export interface DashboardDueDeck {
  id: string;
  name: string;
  dueCards: number;
}

export interface DashboardFlashcardOverview {
  newCards: number;
  learningCards: number;
  reviewCards: number;
  dueToday: number;
  reviewedToday: number;
  totalReviewed: number;
  dueDecks: DashboardDueDeck[];
}

export interface DashboardData {
  today: string;
  timezone: string;
  monthlyGoal: MonthlyGoalProgress;
  streak: StreakSummary;
  todayTasks: ResolvedTaskOccurrence[];
  tasksCompletedToday: number;
  tasksPendingToday: number;
  flashcards: DashboardFlashcardOverview;
}

export interface NotebookSummary {
  id: string;
  name: string;
  description: string | null;
  noteCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface NoteItem {
  id: string;
  notebookId: string;
  notebookName: string;
  title: string;
  content: TipTapDocument;
  plainText: string;
  createdAt: string;
  updatedAt: string;
}
