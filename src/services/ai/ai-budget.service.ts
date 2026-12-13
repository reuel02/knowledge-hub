import type { SupabaseClient } from "@supabase/supabase-js";
import { computeBudgetSnapshot } from "@/lib/ai/budget/calculator";
import { DEFAULT_MODEL_IDS } from "@/lib/ai/pricing/catalog";
import { microsToUsd, usdToMicros } from "@/lib/ai/pricing/money";
import { isGeminiConfigured } from "@/lib/ai/providers/gemini/client";
import { AppError } from "@/lib/supabase/server";
import type {
  AIBudgetSnapshot,
  AISettingsRecord,
  AIUsageAdjustmentItem,
  AIUsageDashboardData,
  AIUsageLogItem,
  BudgetMode,
  DailyUsagePoint,
  FeatureUsageSummary,
  ModelUsageSummary,
  TokenUsageBreakdown,
} from "@/types/ai";
import { getLocalToday, parseISODateParts } from "@/utils/dates";
import { listModelPricingCatalog } from "./ai-pricing.service";

interface AISettingsRow {
  user_id: string;
  ai_enabled: boolean;
  economy_model: string;
  default_model: string;
  advanced_model: string;
  tts_model: string;
  tts_voice: string;
  advanced_model_enabled: boolean;
  tts_enabled: boolean;
  monthly_credits_usd: string | number;
  monthly_budget_usd: string | number;
  safety_reserve_usd: string | number;
  budget_mode: string;
  daily_budget_override_usd: string | number | null;
  default_max_output_tokens: number;
  max_agent_iterations: number;
  auto_generate_audio: boolean;
  use_study_context: boolean;
  use_notes_context: boolean;
  use_flashcards_context: boolean;
  updated_at: string;
}

interface BudgetPeriodRow {
  id: string;
  user_id: string;
  period_key: string;
  credits_usd: string | number;
  budget_usd: string | number;
  safety_reserve_usd: string | number;
  alert_50_sent_at: string | null;
  alert_80_sent_at: string | null;
  alert_90_sent_at: string | null;
  alert_100_sent_at: string | null;
}

interface ReservationRpcRow {
  allowed: boolean;
  reservation_id: string | null;
  reason: string | null;
  monthly_used_usd: string | number;
  daily_used_usd: string | number;
  reserved_cost_usd: string | number;
}

interface UsageLogRow {
  id: string;
  period_key: string;
  usage_date: string;
  feature: string;
  model: string;
  conversation_id: string | null;
  input_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
  thinking_tokens: number;
  audio_output_tokens: number;
  estimated_cost_usd: string | number;
  usage_known: boolean;
  status: string;
  created_at: string;
}

interface AdjustmentRow {
  id: string;
  period_key: string;
  usage_date: string;
  amount_usd: string | number;
  reason: string;
  created_at: string;
}

function parseEnvNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function parseEnvBoolean(name: string, fallback: boolean): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  if (raw === "true") return true;
  if (raw === "false") return false;
  return fallback;
}

function getEnvSettingsDefaults(): Omit<AISettingsRecord, "userId" | "updatedAt"> {
  return {
    aiEnabled: true,
    economyModel: DEFAULT_MODEL_IDS.economy,
    defaultModel: DEFAULT_MODEL_IDS.default,
    advancedModel: DEFAULT_MODEL_IDS.advanced,
    ttsModel: DEFAULT_MODEL_IDS.tts,
    ttsVoice: process.env.GEMINI_TTS_VOICE?.trim() || "Kore",
    advancedModelEnabled: parseEnvBoolean("AI_ADVANCED_MODEL_ENABLED", false),
    ttsEnabled: true,
    monthlyCreditsUsd: parseEnvNumber("AI_MONTHLY_CREDITS_USD", 10),
    monthlyBudgetUsd: parseEnvNumber("AI_MONTHLY_BUDGET_USD", 9),
    safetyReserveUsd: parseEnvNumber("AI_SAFETY_RESERVE_USD", 1),
    budgetMode: "adaptive",
    dailyBudgetOverrideUsd: null,
    defaultMaxOutputTokens: Math.min(
      8192,
      Math.max(128, Math.floor(parseEnvNumber("AI_DEFAULT_MAX_OUTPUT_TOKENS", 1024))),
    ),
    maxAgentIterations: Math.min(
      12,
      Math.max(1, Math.floor(parseEnvNumber("AI_MAX_AGENT_ITERATIONS", 5))),
    ),
    autoGenerateAudio: true,
    useStudyContext: true,
    useNotesContext: true,
    useFlashcardsContext: true,
  };
}

function mapSettingsRow(row: AISettingsRow): AISettingsRecord {
  return {
    userId: row.user_id,
    aiEnabled: row.ai_enabled,
    economyModel: row.economy_model,
    defaultModel: row.default_model,
    advancedModel: row.advanced_model,
    ttsModel: row.tts_model,
    ttsVoice: row.tts_voice,
    advancedModelEnabled: row.advanced_model_enabled,
    ttsEnabled: row.tts_enabled,
    monthlyCreditsUsd: Number(row.monthly_credits_usd) || 0,
    monthlyBudgetUsd: Number(row.monthly_budget_usd) || 0,
    safetyReserveUsd: Number(row.safety_reserve_usd) || 0,
    budgetMode: (row.budget_mode === "fixed" ? "fixed" : "adaptive") as BudgetMode,
    dailyBudgetOverrideUsd:
      row.daily_budget_override_usd !== null
        ? Number(row.daily_budget_override_usd)
        : null,
    defaultMaxOutputTokens: row.default_max_output_tokens,
    maxAgentIterations: row.max_agent_iterations,
    autoGenerateAudio: row.auto_generate_audio,
    useStudyContext: row.use_study_context,
    useNotesContext: row.use_notes_context,
    useFlashcardsContext: row.use_flashcards_context,
    updatedAt: row.updated_at,
  };
}

export async function getOrCreateAISettings(
  supabase: SupabaseClient,
  userId: string,
): Promise<AISettingsRecord> {
  const { data: existing, error } = await supabase
    .from("ai_settings")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle<AISettingsRow>();

  if (error) {
    throw new AppError(error.message, 500, "AI_SETTINGS_READ_FAILED");
  }

  if (existing) {
    return mapSettingsRow(existing);
  }

  const defaults = getEnvSettingsDefaults();
  const { data: created, error: insertError } = await supabase
    .from("ai_settings")
    .upsert(
      {
        user_id: userId,
        ai_enabled: defaults.aiEnabled,
        economy_model: defaults.economyModel,
        default_model: defaults.defaultModel,
        advanced_model: defaults.advancedModel,
        tts_model: defaults.ttsModel,
        tts_voice: defaults.ttsVoice,
        advanced_model_enabled: defaults.advancedModelEnabled,
        tts_enabled: defaults.ttsEnabled,
        monthly_credits_usd: defaults.monthlyCreditsUsd,
        monthly_budget_usd: defaults.monthlyBudgetUsd,
        safety_reserve_usd: defaults.safetyReserveUsd,
        budget_mode: defaults.budgetMode,
        daily_budget_override_usd: defaults.dailyBudgetOverrideUsd,
        default_max_output_tokens: defaults.defaultMaxOutputTokens,
        max_agent_iterations: defaults.maxAgentIterations,
        auto_generate_audio: defaults.autoGenerateAudio,
        use_study_context: defaults.useStudyContext,
        use_notes_context: defaults.useNotesContext,
        use_flashcards_context: defaults.useFlashcardsContext,
      },
      { onConflict: "user_id" },
    )
    .select("*")
    .single<AISettingsRow>();

  if (insertError || !created) {
    throw new AppError(
      insertError?.message || "Failed to initialize AI settings.",
      500,
      "AI_SETTINGS_INIT_FAILED",
    );
  }

  return mapSettingsRow(created);
}

export interface UpdateAISettingsInput {
  aiEnabled?: boolean;
  economyModel?: string;
  defaultModel?: string;
  advancedModel?: string;
  ttsModel?: string;
  ttsVoice?: string;
  advancedModelEnabled?: boolean;
  ttsEnabled?: boolean;
  monthlyCreditsUsd?: number;
  monthlyBudgetUsd?: number;
  safetyReserveUsd?: number;
  budgetMode?: BudgetMode;
  dailyBudgetOverrideUsd?: number | null;
  defaultMaxOutputTokens?: number;
  maxAgentIterations?: number;
  autoGenerateAudio?: boolean;
  useStudyContext?: boolean;
  useNotesContext?: boolean;
  useFlashcardsContext?: boolean;
}

export async function updateAISettings(
  supabase: SupabaseClient,
  userId: string,
  input: UpdateAISettingsInput,
): Promise<AISettingsRecord> {
  const current = await getOrCreateAISettings(supabase, userId);

  const nextCredits = input.monthlyCreditsUsd ?? current.monthlyCreditsUsd;
  const nextReserve = input.safetyReserveUsd ?? current.safetyReserveUsd;
  const maxOperational = Math.max(0, nextCredits - nextReserve);
  const requestedBudget = input.monthlyBudgetUsd ?? current.monthlyBudgetUsd;
  const nextBudget = Math.min(Math.max(0, requestedBudget), maxOperational);

  const patch = {
    ai_enabled: input.aiEnabled ?? current.aiEnabled,
    economy_model: input.economyModel?.trim() || current.economyModel,
    default_model: input.defaultModel?.trim() || current.defaultModel,
    advanced_model: input.advancedModel?.trim() || current.advancedModel,
    tts_model: input.ttsModel?.trim() || current.ttsModel,
    tts_voice: input.ttsVoice?.trim() || current.ttsVoice,
    advanced_model_enabled:
      input.advancedModelEnabled ?? current.advancedModelEnabled,
    tts_enabled: input.ttsEnabled ?? current.ttsEnabled,
    monthly_credits_usd: nextCredits,
    monthly_budget_usd: nextBudget,
    safety_reserve_usd: nextReserve,
    budget_mode: input.budgetMode ?? current.budgetMode,
    daily_budget_override_usd:
      input.dailyBudgetOverrideUsd !== undefined
        ? input.dailyBudgetOverrideUsd
        : current.dailyBudgetOverrideUsd,
    default_max_output_tokens:
      input.defaultMaxOutputTokens ?? current.defaultMaxOutputTokens,
    max_agent_iterations: input.maxAgentIterations ?? current.maxAgentIterations,
    auto_generate_audio: input.autoGenerateAudio ?? current.autoGenerateAudio,
    use_study_context: input.useStudyContext ?? current.useStudyContext,
    use_notes_context: input.useNotesContext ?? current.useNotesContext,
    use_flashcards_context:
      input.useFlashcardsContext ?? current.useFlashcardsContext,
  };

  const { data, error } = await supabase
    .from("ai_settings")
    .update(patch)
    .eq("user_id", userId)
    .select("*")
    .single<AISettingsRow>();

  if (error || !data) {
    throw new AppError(
      error?.message || "Failed to update AI settings.",
      500,
      "AI_SETTINGS_UPDATE_FAILED",
    );
  }

  return mapSettingsRow(data);
}

async function getOrCreateBudgetPeriod(
  supabase: SupabaseClient,
  userId: string,
  periodKey: string,
  settings: AISettingsRecord,
): Promise<BudgetPeriodRow> {
  const { data: existing } = await supabase
    .from("ai_budget_periods")
    .select("*")
    .eq("user_id", userId)
    .eq("period_key", periodKey)
    .maybeSingle<BudgetPeriodRow>();

  if (existing) {
    return existing;
  }

  const { data: created, error } = await supabase
    .from("ai_budget_periods")
    .upsert(
      {
        user_id: userId,
        period_key: periodKey,
        credits_usd: settings.monthlyCreditsUsd,
        budget_usd: settings.monthlyBudgetUsd,
        safety_reserve_usd: settings.safetyReserveUsd,
      },
      { onConflict: "user_id,period_key" },
    )
    .select("*")
    .single<BudgetPeriodRow>();

  if (error || !created) {
    throw new AppError(
      error?.message || "Failed to initialize monthly budget period.",
      500,
      "AI_BUDGET_PERIOD_FAILED",
    );
  }

  return created;
}

async function persistAlertTimestamps(
  supabase: SupabaseClient,
  periodId: string,
  snapshot: AIBudgetSnapshot,
): Promise<void> {
  if (snapshot.alerts.newlyTriggered.length === 0) {
    return;
  }

  const nowISO = new Date().toISOString();
  const patch: Record<string, string> = {};
  for (const pct of snapshot.alerts.newlyTriggered) {
    if (pct === 50) patch.alert_50_sent_at = nowISO;
    if (pct === 80) patch.alert_80_sent_at = nowISO;
    if (pct === 90) patch.alert_90_sent_at = nowISO;
    if (pct === 100) patch.alert_100_sent_at = nowISO;
  }

  await supabase.from("ai_budget_periods").update(patch).eq("id", periodId);
}

interface UsageLogMetricRow {
  usage_date: string;
  estimated_cost_usd: string | number;
  usage_known: boolean;
  status: string;
}

interface AdjustmentMetricRow {
  usage_date: string;
  amount_usd: string | number;
}

interface ReservationMetricRow {
  usage_date: string;
  reserved_cost_usd: string | number;
}

function buildBudgetSnapshotFromRows(params: {
  settings: AISettingsRecord;
  period: BudgetPeriodRow;
  usageDate: string;
  logs: UsageLogMetricRow[];
  adjustments: AdjustmentMetricRow[];
  reservations: ReservationMetricRow[];
}): AIBudgetSnapshot {
  let monthlyLogsMicros = 0;
  let dailyLogsMicros = 0;
  let unknownUsageCount = 0;

  for (const row of params.logs) {
    if (row.status !== "completed" && row.status !== "aborted") continue;
    const micros = usdToMicros(Number(row.estimated_cost_usd) || 0);
    monthlyLogsMicros += micros;
    if (row.usage_date === params.usageDate) {
      dailyLogsMicros += micros;
    }
    if (!row.usage_known) {
      unknownUsageCount += 1;
    }
  }

  let monthlyAdjustmentsMicros = 0;
  let dailyAdjustmentsMicros = 0;
  for (const row of params.adjustments) {
    const micros = usdToMicros(Number(row.amount_usd) || 0);
    monthlyAdjustmentsMicros += micros;
    if (row.usage_date === params.usageDate) {
      dailyAdjustmentsMicros += micros;
    }
  }

  let monthlyReservedMicros = 0;
  let dailyReservedMicros = 0;
  for (const row of params.reservations) {
    const micros = usdToMicros(Number(row.reserved_cost_usd) || 0);
    monthlyReservedMicros += micros;
    if (row.usage_date === params.usageDate) {
      dailyReservedMicros += micros;
    }
  }

  return computeBudgetSnapshot({
    usageDate: params.usageDate,
    creditsUsd: params.settings.monthlyCreditsUsd,
    monthlyBudgetUsd: params.settings.monthlyBudgetUsd,
    safetyReserveUsd: params.settings.safetyReserveUsd,
    budgetMode: params.settings.budgetMode,
    dailyBudgetOverrideUsd: params.settings.dailyBudgetOverrideUsd,
    monthlyLogsUsd: microsToUsd(monthlyLogsMicros),
    monthlyAdjustmentsUsd: microsToUsd(monthlyAdjustmentsMicros),
    monthlyActiveReservedUsd: microsToUsd(monthlyReservedMicros),
    dailyLogsUsd: microsToUsd(dailyLogsMicros),
    dailyAdjustmentsUsd: microsToUsd(dailyAdjustmentsMicros),
    dailyActiveReservedUsd: microsToUsd(dailyReservedMicros),
    unknownUsageCount,
    alertSentTimestamps: {
      threshold50: params.period.alert_50_sent_at,
      threshold80: params.period.alert_80_sent_at,
      threshold90: params.period.alert_90_sent_at,
      threshold100: params.period.alert_100_sent_at,
    },
  });
}

export async function getBudgetSnapshot(
  supabase: SupabaseClient,
  userId: string,
  timeZone: string,
  settingsInput?: AISettingsRecord,
): Promise<{ settings: AISettingsRecord; snapshot: AIBudgetSnapshot }> {
  const settings = settingsInput ?? (await getOrCreateAISettings(supabase, userId));
  const usageDate = getLocalToday(timeZone);
  const { year, month } = parseISODateParts(usageDate);
  const periodKey = `${year}-${String(month).padStart(2, "0")}`;

  const [period, logsRes, adjRes, resvRes] = await Promise.all([
    getOrCreateBudgetPeriod(supabase, userId, periodKey, settings),
    supabase
      .from("ai_usage_logs")
      .select("usage_date, estimated_cost_usd, usage_known, status")
      .eq("user_id", userId)
      .eq("period_key", periodKey)
      .in("status", ["completed", "aborted"]),
    supabase
      .from("ai_usage_adjustments")
      .select("usage_date, amount_usd")
      .eq("user_id", userId)
      .eq("period_key", periodKey),
    supabase
      .from("ai_budget_reservations")
      .select("usage_date, reserved_cost_usd, expires_at")
      .eq("user_id", userId)
      .eq("period_key", periodKey)
      .eq("status", "reserved")
      .gt("expires_at", new Date().toISOString()),
  ]);

  const snapshot = buildBudgetSnapshotFromRows({
    settings,
    period,
    usageDate,
    logs: (logsRes.data ?? []) as UsageLogMetricRow[],
    adjustments: (adjRes.data ?? []) as AdjustmentMetricRow[],
    reservations: (resvRes.data ?? []) as ReservationMetricRow[],
  });

  if (snapshot.alerts.newlyTriggered.length > 0) {
    await persistAlertTimestamps(supabase, period.id, snapshot);
  }

  return { settings, snapshot };
}

export interface AtomicBudgetReservationResult {
  allowed: boolean;
  reservationId: string | null;
  reason: "monthly_limit" | "daily_limit" | null;
  snapshot: AIBudgetSnapshot;
}

export async function reserveBudgetAtomically(
  supabase: SupabaseClient,
  params: {
    userId: string;
    timeZone: string;
    feature: string;
    model: string;
    estimatedCostUsd: number;
    settings?: AISettingsRecord;
  },
): Promise<AtomicBudgetReservationResult> {
  const { snapshot } = await getBudgetSnapshot(
    supabase,
    params.userId,
    params.timeZone,
    params.settings,
  );

  if (snapshot.monthlyBlocked) {
    return {
      allowed: false,
      reservationId: null,
      reason: "monthly_limit",
      snapshot,
    };
  }

  if (snapshot.dailyBlocked) {
    return {
      allowed: false,
      reservationId: null,
      reason: "daily_limit",
      snapshot,
    };
  }

  const { data, error } = await supabase.rpc("reserve_ai_budget", {
    p_period_key: snapshot.periodKey,
    p_usage_date: snapshot.usageDate,
    p_feature: params.feature,
    p_model: params.model,
    p_estimated_cost_usd: params.estimatedCostUsd,
    p_daily_limit_usd: snapshot.dailyBudgetUsd,
    p_monthly_limit_usd: snapshot.monthlyBudgetUsd,
  });

  const rows = Array.isArray(data) ? (data as ReservationRpcRow[]) : [];

  if (error || rows.length === 0) {
    throw new AppError(
      error?.message || "Failed to acquire atomic AI budget reservation.",
      500,
      "AI_BUDGET_RESERVATION_FAILED",
    );
  }

  const row = rows[0];
  return {
    allowed: row.allowed,
    reservationId: row.reservation_id,
    reason:
      row.reason === "monthly_limit" || row.reason === "daily_limit"
        ? row.reason
        : null,
    snapshot,
  };
}

export async function finalizeBudgetReservation(
  supabase: SupabaseClient,
  params: {
    reservationId: string | null;
    actualCostUsd: number;
    status: "committed" | "released";
  },
): Promise<void> {
  if (!params.reservationId) return;

  await supabase.rpc("finalize_ai_budget_reservation", {
    p_reservation_id: params.reservationId,
    p_actual_cost_usd: Math.max(0, params.actualCostUsd),
    p_status: params.status,
  });
}

export async function logAIUsage(
  supabase: SupabaseClient,
  params: {
    userId: string;
    reservationId: string | null;
    periodKey: string;
    usageDate: string;
    feature: string;
    model: string;
    conversationId?: string | null;
    usage: TokenUsageBreakdown;
    estimatedCostUsd: number;
    status: "completed" | "aborted" | "failed";
    pricingSnapshot: Record<string, unknown>;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const { error } = await supabase.from("ai_usage_logs").insert({
    user_id: params.userId,
    reservation_id: params.reservationId,
    period_key: params.periodKey,
    usage_date: params.usageDate,
    feature: params.feature,
    model: params.model,
    conversation_id: params.conversationId ?? null,
    input_tokens: Math.max(0, Math.round(params.usage.inputTokens)),
    cached_input_tokens: Math.max(0, Math.round(params.usage.cachedInputTokens)),
    output_tokens: Math.max(0, Math.round(params.usage.outputTokens)),
    thinking_tokens: Math.max(0, Math.round(params.usage.thinkingTokens)),
    audio_output_tokens: Math.max(0, Math.round(params.usage.audioOutputTokens)),
    estimated_cost_usd: Math.max(0, params.estimatedCostUsd),
    usage_known: params.usage.usageKnown,
    status: params.status,
    pricing_snapshot: params.pricingSnapshot,
    metadata: params.metadata ?? {},
  });

  if (error) {
    console.error("Failed to insert ai_usage_logs:", error.message);
  }
}

export async function recordUsageAdjustment(
  supabase: SupabaseClient,
  params: {
    userId: string;
    timeZone: string;
    amountUsd: number;
    reason: string;
    usageDate?: string;
  },
): Promise<AIUsageAdjustmentItem> {
  const usageDate = params.usageDate || getLocalToday(params.timeZone);
  const { year, month } = parseISODateParts(usageDate);
  const periodKey = `${year}-${String(month).padStart(2, "0")}`;

  const { data, error } = await supabase
    .from("ai_usage_adjustments")
    .insert({
      user_id: params.userId,
      period_key: periodKey,
      usage_date: usageDate,
      amount_usd: params.amountUsd,
      reason: params.reason.trim(),
    })
    .select("*")
    .single<AdjustmentRow>();

  if (error || !data) {
    throw new AppError(
      error?.message || "Failed to save usage adjustment.",
      500,
      "AI_ADJUSTMENT_FAILED",
    );
  }

  return {
    id: data.id,
    periodKey: data.period_key,
    usageDate: data.usage_date,
    amountUsd: Number(data.amount_usd) || 0,
    reason: data.reason,
    createdAt: data.created_at,
  };
}

export async function getAIUsageDashboard(
  supabase: SupabaseClient,
  userId: string,
  timeZone: string,
): Promise<AIUsageDashboardData> {
  const usageDate = getLocalToday(timeZone);
  const { year, month } = parseISODateParts(usageDate);
  const periodKey = `${year}-${String(month).padStart(2, "0")}`;

  const [settings, pricingCatalog] = await Promise.all([
    getOrCreateAISettings(supabase, userId),
    listModelPricingCatalog(supabase),
  ]);

  const [period, logsRes, adjRes, resvRes] = await Promise.all([
    getOrCreateBudgetPeriod(supabase, userId, periodKey, settings),
    supabase
      .from("ai_usage_logs")
      .select("*")
      .eq("user_id", userId)
      .eq("period_key", periodKey)
      .order("created_at", { ascending: false }),
    supabase
      .from("ai_usage_adjustments")
      .select("*")
      .eq("user_id", userId)
      .eq("period_key", periodKey)
      .order("created_at", { ascending: false }),
    supabase
      .from("ai_budget_reservations")
      .select("usage_date, reserved_cost_usd, expires_at")
      .eq("user_id", userId)
      .eq("period_key", periodKey)
      .eq("status", "reserved")
      .gt("expires_at", new Date().toISOString()),
  ]);

  const rawLogs = (logsRes.data ?? []) as UsageLogRow[];
  const rawAdjustments = (adjRes.data ?? []) as AdjustmentRow[];

  const snapshot = buildBudgetSnapshotFromRows({
    settings,
    period,
    usageDate,
    logs: rawLogs,
    adjustments: rawAdjustments,
    reservations: (resvRes.data ?? []) as ReservationMetricRow[],
  });

  if (snapshot.alerts.newlyTriggered.length > 0) {
    await persistAlertTimestamps(supabase, period.id, snapshot);
  }

  const logs = rawLogs.map<AIUsageLogItem>((row) => ({
    id: row.id,
    usageDate: row.usage_date,
    feature: row.feature,
    model: row.model,
    conversationId: row.conversation_id,
    inputTokens: row.input_tokens,
    cachedInputTokens: row.cached_input_tokens,
    outputTokens: row.output_tokens,
    thinkingTokens: row.thinking_tokens,
    audioOutputTokens: row.audio_output_tokens,
    estimatedCostUsd: Number(row.estimated_cost_usd) || 0,
    usageKnown: row.usage_known,
    status:
      row.status === "aborted"
        ? "aborted"
        : row.status === "failed"
          ? "failed"
          : "completed",
    createdAt: row.created_at,
  }));

  const adjustments = rawAdjustments.map<AIUsageAdjustmentItem>((row) => ({
    id: row.id,
    periodKey: row.period_key,
    usageDate: row.usage_date,
    amountUsd: Number(row.amount_usd) || 0,
    reason: row.reason,
    createdAt: row.created_at,
  }));

  const featureMap = new Map<string, FeatureUsageSummary>();
  const modelMap = new Map<string, ModelUsageSummary>();
  const dailyMap = new Map<string, DailyUsagePoint>();

  for (const log of logs) {
    if (log.status === "failed") continue;

    const existingFeature = featureMap.get(log.feature) ?? {
      feature: log.feature,
      calls: 0,
      inputTokens: 0,
      outputTokens: 0,
      thinkingTokens: 0,
      audioOutputTokens: 0,
      estimatedCostUsd: 0,
    };
    existingFeature.calls += 1;
    existingFeature.inputTokens += log.inputTokens;
    existingFeature.outputTokens += log.outputTokens;
    existingFeature.thinkingTokens += log.thinkingTokens;
    existingFeature.audioOutputTokens += log.audioOutputTokens;
    existingFeature.estimatedCostUsd = microsToUsd(
      usdToMicros(existingFeature.estimatedCostUsd) +
        usdToMicros(log.estimatedCostUsd),
    );
    featureMap.set(log.feature, existingFeature);

    const existingModel = modelMap.get(log.model) ?? {
      model: log.model,
      calls: 0,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
    };
    existingModel.calls += 1;
    existingModel.inputTokens += log.inputTokens;
    existingModel.outputTokens += log.outputTokens + log.thinkingTokens;
    existingModel.estimatedCostUsd = microsToUsd(
      usdToMicros(existingModel.estimatedCostUsd) +
        usdToMicros(log.estimatedCostUsd),
    );
    modelMap.set(log.model, existingModel);

    const existingDay = dailyMap.get(log.usageDate) ?? {
      date: log.usageDate,
      calls: 0,
      estimatedCostUsd: 0,
    };
    existingDay.calls += 1;
    existingDay.estimatedCostUsd = microsToUsd(
      usdToMicros(existingDay.estimatedCostUsd) +
        usdToMicros(log.estimatedCostUsd),
    );
    dailyMap.set(log.usageDate, existingDay);
  }

  const avgDailyUsd =
    snapshot.dayOfMonth > 0 ? snapshot.monthlyUsedUsd / snapshot.dayOfMonth : 0;
  const projectionEndOfMonthUsd =
    Math.round(avgDailyUsd * snapshot.daysInMonth * 1_000_000) / 1_000_000;

  return {
    apiConfigured: isGeminiConfigured(),
    settings,
    snapshot,
    projectionEndOfMonthUsd,
    byFeature: [...featureMap.values()].sort(
      (a, b) => b.estimatedCostUsd - a.estimatedCostUsd,
    ),
    byModel: [...modelMap.values()].sort(
      (a, b) => b.estimatedCostUsd - a.estimatedCostUsd,
    ),
    dailySeries: [...dailyMap.values()].sort((a, b) =>
      a.date.localeCompare(b.date),
    ),
    recentLogs: logs.slice(0, 50),
    adjustments,
    pricingCatalog,
  };
}
