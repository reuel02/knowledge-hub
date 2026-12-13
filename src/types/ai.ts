export type AIProviderId = "google_gemini";

export type AIModelTier = "economy" | "default" | "advanced" | "tts";

export type AIModelPreference = "auto" | "economy" | "default" | "advanced";

export type BudgetMode = "fixed" | "adaptive";

export type AIFeatureKey =
  | "chat_general"
  | "english_tutor"
  | "flashcard_generation"
  | "notes_assist"
  | "study_analysis"
  | "study_planning"
  | "tts_audio";

export type AIConversationMode =
  | "general"
  | "english_tutor"
  | "flashcard_generator"
  | "notes_assistant"
  | "study_analyst"
  | "study_planner";

export type NoteAssistAction =
  | "summarize"
  | "expand"
  | "rewrite"
  | "correct_grammar"
  | "translate_pt_en"
  | "translate_en_pt"
  | "extract_topics"
  | "explain_simply"
  | "generate_examples"
  | "create_outline"
  | "generate_flashcards"
  | "custom";

export type CorrectionDetailLevel = "minimal" | "balanced" | "detailed";

export type BudgetThresholdPercent = 50 | 80 | 90 | 100;

export interface AIModelPricingEntry {
  provider: AIProviderId;
  modelId: string;
  tier: AIModelTier;
  displayName: string;
  inputPricePerMillionUsd: number;
  cachedInputPricePerMillionUsd: number;
  outputPricePerMillionUsd: number;
  audioOutputPricePerMillionUsd: number | null;
  audioTokensPerSecond: number | null;
  effectiveFrom: string; // YYYY-MM-DD
  effectiveUntil: string | null; // YYYY-MM-DD | null
  isActive: boolean;
  sourceUrl?: string | null;
  notes?: string | null;
}

export interface AISettingsRecord {
  userId: string;
  aiEnabled: boolean;
  economyModel: string;
  defaultModel: string;
  advancedModel: string;
  ttsModel: string;
  ttsVoice: string;
  advancedModelEnabled: boolean;
  ttsEnabled: boolean;
  monthlyCreditsUsd: number;
  monthlyBudgetUsd: number;
  safetyReserveUsd: number;
  budgetMode: BudgetMode;
  dailyBudgetOverrideUsd: number | null;
  defaultMaxOutputTokens: number;
  maxAgentIterations: number;
  autoGenerateAudio: boolean;
  useStudyContext: boolean;
  useNotesContext: boolean;
  useFlashcardsContext: boolean;
  updatedAt: string;
}

export interface StudyMemoryItem {
  id: string;
  text: string;
  createdAt: string;
}

export interface StudyPreferencesRecord {
  userId: string;
  englishLevel: string | null;
  correctionDetailLevel: CorrectionDetailLevel;
  dailyStudyMinutes: number | null;
  learningGoals: string[];
  focusTopics: string[];
  preferredFormats: string[];
  explicitMemories: StudyMemoryItem[];
  updatedAt: string;
}

export interface TokenUsageBreakdown {
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  audioOutputTokens: number;
  totalTokens: number;
  usageKnown: boolean;
}

export interface AIBudgetAlertState {
  threshold50SentAt: string | null;
  threshold80SentAt: string | null;
  threshold90SentAt: string | null;
  threshold100SentAt: string | null;
  newlyTriggered: BudgetThresholdPercent[];
}

export interface AIBudgetSnapshot {
  periodKey: string; // YYYY-MM
  usageDate: string; // YYYY-MM-DD
  daysInMonth: number;
  dayOfMonth: number;
  remainingDaysInMonth: number;
  budgetMode: BudgetMode;
  creditsUsd: number;
  monthlyBudgetUsd: number;
  safetyReserveUsd: number;
  monthlyUsedUsd: number;
  monthlyReservedUsd: number;
  monthlyRemainingUsd: number;
  monthlyUsagePct: number;
  dailyBudgetUsd: number;
  dailyUsedUsd: number;
  dailyReservedUsd: number;
  dailyRemainingUsd: number;
  dailyUsagePct: number;
  adjustmentsTotalUsd: number;
  unknownUsageCount: number;
  monthlyBlocked: boolean;
  dailyBlocked: boolean;
  alerts: AIBudgetAlertState;
}

export interface FeatureUsageSummary {
  feature: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  audioOutputTokens: number;
  estimatedCostUsd: number;
}

export interface ModelUsageSummary {
  model: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
}

export interface DailyUsagePoint {
  date: string;
  calls: number;
  estimatedCostUsd: number;
}

export interface AIUsageLogItem {
  id: string;
  usageDate: string;
  feature: string;
  model: string;
  conversationId: string | null;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  audioOutputTokens: number;
  estimatedCostUsd: number;
  usageKnown: boolean;
  status: "completed" | "aborted" | "failed";
  createdAt: string;
}

export interface AIUsageAdjustmentItem {
  id: string;
  periodKey: string;
  usageDate: string;
  amountUsd: number;
  reason: string;
  createdAt: string;
}

export interface AIUsageDashboardData {
  apiConfigured: boolean;
  settings: AISettingsRecord;
  snapshot: AIBudgetSnapshot;
  projectionEndOfMonthUsd: number;
  byFeature: FeatureUsageSummary[];
  byModel: ModelUsageSummary[];
  dailySeries: DailyUsagePoint[];
  recentLogs: AIUsageLogItem[];
  adjustments: AIUsageAdjustmentItem[];
  pricingCatalog: AIModelPricingEntry[];
}

export interface AIConversationSummary {
  id: string;
  title: string;
  mode: AIConversationMode;
  modelPreference: AIModelPreference;
  lastModelUsed: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AIToolCallTrace {
  name: string;
  args: Record<string, unknown>;
  status: "executed" | "proposed" | "rejected" | "failed";
  summary: string;
  proposalId?: string;
}

export interface AIMessageRecord {
  id: string;
  conversationId: string;
  role: "user" | "assistant" | "tool";
  content: string;
  model: string | null;
  status: "complete" | "partial" | "error";
  toolCalls: AIToolCallTrace[] | null;
  usage: (TokenUsageBreakdown & { estimatedCostUsd?: number }) | null;
  createdAt: string;
}

export type AIActionType =
  | "create_flashcards_proposal"
  | "create_study_plan_proposal"
  | "create_task_proposal"
  | "update_task_proposal"
  | "create_note_proposal"
  | "update_note_proposal";

export type AIActionProposalStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "executed"
  | "failed";

export interface AIActionProposalRecord {
  id: string;
  conversationId: string | null;
  messageId: string | null;
  actionType: AIActionType;
  summary: string;
  payload: Record<string, unknown>;
  status: AIActionProposalStatus;
  result: Record<string, unknown> | null;
  errorMessage: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AISavedAnalysisRecord {
  id: string;
  conversationId: string | null;
  title: string;
  periodDays: number;
  metricsSnapshot: Record<string, unknown>;
  reportMarkdown: string;
  model: string;
  createdAt: string;
}

export interface GeneratedFlashcardDraft {
  id: string;
  cardType: "basic" | "qa" | "fill_in_blank";
  frontText: string;
  backText: string;
  blankText?: string;
  categoryNames: string[];
  duplicateWarning: string | null;
  isDuplicate: boolean;
}
