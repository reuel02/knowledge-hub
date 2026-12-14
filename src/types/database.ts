export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export type CardType = "basic" | "qa" | "fill_in_blank";
export type CardSchedulingState = "new" | "learning" | "review" | "relearning";
export type ReviewRating = "again" | "hard" | "good" | "easy";
export type AudioStatus =
  | "idle"
  | "generating"
  | "ready"
  | "failed"
  | "unconfigured"
  | "pending_budget";

export type RecurrenceType =
  | "none"
  | "daily"
  | "weekly"
  | "monthly"
  | "yearly"
  | "custom";

export type TaskOccurrenceStatus = "pending" | "completed";

export type HighlightColor =
  | "none"
  | "amber"
  | "emerald"
  | "sky"
  | "rose"
  | "violet"
  | "white";

export interface RichTextSegment {
  text: string;
  highlight?: HighlightColor;
}

export interface FlashcardTypeData {
  blank_start?: number;
  blank_end?: number;
  blank_text?: string;
}

export interface RecurrenceConfig {
  interval?: number; // >= 1
  unit?: "day" | "week" | "month" | "year";
  daysOfWeek?: number[]; // 0 (Sun) - 6 (Sat)
}

export interface ProfileRow {
  id: string;
  full_name: string | null;
  timezone: string;
  last_active_module?: string;
  created_at: string;
  updated_at: string;
}

export interface DeckRow {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface CategoryRow {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface FlashcardRow {
  id: string;
  user_id: string;
  deck_id: string;
  card_type: CardType;
  front_content: RichTextSegment[];
  front_plain: string;
  back_content: RichTextSegment[];
  back_plain: string;
  type_data: FlashcardTypeData;
  audio_storage_path: string | null;
  audio_text_hash: string | null;
  audio_status: AudioStatus;
  audio_error: string | null;
  audio_provider: string | null;
  audio_generated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FlashcardSchedulingRow {
  flashcard_id: string;
  user_id: string;
  state: CardSchedulingState;
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  last_review: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReviewLogRow {
  id: string;
  user_id: string;
  flashcard_id: string | null;
  deck_id: string | null;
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
  created_at: string;
}

export interface TaskRow {
  id: string;
  user_id: string;
  title: string;
  notes: string | null;
  recurrence_type: RecurrenceType;
  recurrence_config: RecurrenceConfig;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface TaskOccurrenceRow {
  id: string;
  user_id: string;
  task_id: string;
  occurrence_date: string;
  status: TaskOccurrenceStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MonthlyGoalRow {
  id: string;
  user_id: string;
  year: number;
  month: number;
  target_days: number;
  created_at: string;
  updated_at: string;
}

export interface NotebookRow {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface TipTapMark {
  type: string;
  attrs?: Record<string, JsonValue>;
}

export interface TipTapNode {
  type: string;
  attrs?: Record<string, JsonValue>;
  content?: TipTapNode[];
  marks?: TipTapMark[];
  text?: string;
}

export interface TipTapDocument {
  type: "doc";
  content: TipTapNode[];
}

export interface NoteRow {
  id: string;
  user_id: string;
  notebook_id: string;
  title: string;
  content: TipTapDocument;
  plain_text: string;
  created_at: string;
  updated_at: string;
}
