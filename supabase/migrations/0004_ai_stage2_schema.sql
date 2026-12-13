-- Knowledge Hub — Stage 2 AI Assistant & Intelligent Learning Schema
-- Additive, non-destructive migration preserving all Stage 1 tables & data.

-- 1. Extend flashcards.audio_status CHECK constraint to support 'pending_budget'
DO $$
DECLARE
  v_constraint_name TEXT;
BEGIN
  SELECT c.conname INTO v_constraint_name
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public'
    AND t.relname = 'flashcards'
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) ILIKE '%audio_status%';

  IF v_constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.flashcards DROP CONSTRAINT %I', v_constraint_name);
  END IF;
END $$;

ALTER TABLE public.flashcards
  ADD CONSTRAINT flashcards_audio_status_check
  CHECK (audio_status IN ('idle', 'generating', 'ready', 'failed', 'unconfigured', 'pending_budget'));

-- 2. Per-user AI Settings
CREATE TABLE IF NOT EXISTS public.ai_settings (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  ai_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  economy_model TEXT NOT NULL DEFAULT 'gemini-2.5-flash-lite',
  default_model TEXT NOT NULL DEFAULT 'gemini-3.1-flash-lite',
  advanced_model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
  tts_model TEXT NOT NULL DEFAULT 'gemini-3.8-flash-lite-tts',
  tts_voice TEXT NOT NULL DEFAULT 'Kore',
  advanced_model_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  tts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  monthly_credits_usd NUMERIC(12,6) NOT NULL DEFAULT 10.000000 CHECK (monthly_credits_usd >= 0),
  monthly_budget_usd NUMERIC(12,6) NOT NULL DEFAULT 9.000000 CHECK (monthly_budget_usd >= 0),
  safety_reserve_usd NUMERIC(12,6) NOT NULL DEFAULT 1.000000 CHECK (safety_reserve_usd >= 0),
  budget_mode TEXT NOT NULL DEFAULT 'adaptive' CHECK (budget_mode IN ('fixed', 'adaptive')),
  daily_budget_override_usd NUMERIC(12,6) NULL CHECK (daily_budget_override_usd IS NULL OR daily_budget_override_usd >= 0),
  default_max_output_tokens INTEGER NOT NULL DEFAULT 1024 CHECK (default_max_output_tokens BETWEEN 64 AND 8192),
  max_agent_iterations INTEGER NOT NULL DEFAULT 5 CHECK (max_agent_iterations BETWEEN 1 AND 12),
  auto_generate_audio BOOLEAN NOT NULL DEFAULT TRUE,
  use_study_context BOOLEAN NOT NULL DEFAULT TRUE,
  use_notes_context BOOLEAN NOT NULL DEFAULT TRUE,
  use_flashcards_context BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_ai_settings_updated_at
  BEFORE UPDATE ON public.ai_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Official Model Pricing Catalog (versioned by effective date)
CREATE TABLE IF NOT EXISTS public.ai_model_pricing (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL DEFAULT 'google_gemini',
  model_id TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('economy', 'default', 'advanced', 'tts')),
  display_name TEXT NOT NULL,
  input_price_per_million_usd NUMERIC(12,6) NOT NULL CHECK (input_price_per_million_usd >= 0),
  cached_input_price_per_million_usd NUMERIC(12,6) NOT NULL DEFAULT 0 CHECK (cached_input_price_per_million_usd >= 0),
  output_price_per_million_usd NUMERIC(12,6) NOT NULL CHECK (output_price_per_million_usd >= 0),
  audio_output_price_per_million_usd NUMERIC(12,6) NULL CHECK (audio_output_price_per_million_usd IS NULL OR audio_output_price_per_million_usd >= 0),
  audio_tokens_per_second INTEGER NULL CHECK (audio_tokens_per_second IS NULL OR audio_tokens_per_second > 0),
  effective_from DATE NOT NULL DEFAULT DATE '2026-01-01',
  effective_until DATE NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  source_url TEXT NULL,
  notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, model_id, effective_from)
);

-- Seed verified Gemini Developer API pricing (2026 & 2027+ schedule)
INSERT INTO public.ai_model_pricing (
  provider,
  model_id,
  tier,
  display_name,
  input_price_per_million_usd,
  cached_input_price_per_million_usd,
  output_price_per_million_usd,
  audio_output_price_per_million_usd,
  audio_tokens_per_second,
  effective_from,
  effective_until,
  is_active,
  source_url,
  notes
)
VALUES
  (
    'google_gemini',
    'gemini-2.5-flash-lite',
    'economy',
    'Gemini 2.5 Flash-Lite',
    0.100000,
    0.010000,
    0.400000,
    NULL,
    NULL,
    DATE '2026-01-01',
    NULL,
    TRUE,
    'https://ai.google.dev/gemini-api/docs/pricing',
    'Lowest-cost economy tier for note micro-actions, suggestions, and fast generation.'
  ),
  (
    'google_gemini',
    'gemini-3.1-flash-lite',
    'default',
    'Gemini 3.1 Flash-Lite',
    0.250000,
    0.025000,
    1.500000,
    NULL,
    NULL,
    DATE '2026-01-01',
    NULL,
    TRUE,
    'https://ai.google.dev/gemini-api/docs/pricing',
    'Recommended balanced default model for chat, tutor, study planner, and structured output.'
  ),
  (
    'google_gemini',
    'gemini-3.5-flash-lite',
    'default',
    'Gemini 3.5 Flash-Lite',
    0.300000,
    0.030000,
    2.500000,
    NULL,
    NULL,
    DATE '2026-01-01',
    NULL,
    TRUE,
    'https://ai.google.dev/gemini-api/docs/pricing',
    'Optional default-tier upgrade with stronger general reasoning.'
  ),
  (
    'google_gemini',
    'gemini-4-hydrogen',
    'advanced',
    'Gemini 4 Hydrogen',
    1.500000,
    0.075000,
    7.500000,
    NULL,
    NULL,
    DATE '2026-01-01',
    NULL,
    TRUE,
    'https://ai.google.dev/gemini-api/docs/pricing',
    'Advanced reasoning tier; disabled by default unless manually enabled.'
  ),
  (
    'google_gemini',
    'gemini-3.8-flash-lite-tts',
    'tts',
    'Gemini 3.8 Flash-Lite TTS (2026 Promo)',
    0.500000,
    0.000000,
    6.000000,
    6.000000,
    25,
    DATE '2026-01-01',
    DATE '2026-12-31',
    TRUE,
    'https://ai.google.dev/gemini-api/docs/pricing',
    'Introductory 2026 rate through 2026-12-31 (25 audio tokens/sec).'
  ),
  (
    'google_gemini',
    'gemini-3.8-flash-lite-tts',
    'tts',
    'Gemini 3.8 Flash-Lite TTS',
    1.000000,
    0.000000,
    12.000000,
    12.000000,
    25,
    DATE '2027-01-01',
    NULL,
    TRUE,
    'https://ai.google.dev/gemini-api/docs/pricing',
    'Standard rate starting 2027-01-01 (25 audio tokens/sec).'
  ),
  (
    'google_gemini',
    'gemini-3.8-flash-tts',
    'tts',
    'Gemini 3.8 Flash TTS (2026 Promo)',
    0.500000,
    0.000000,
    9.000000,
    9.000000,
    25,
    DATE '2026-01-01',
    DATE '2026-12-31',
    TRUE,
    'https://ai.google.dev/gemini-api/docs/pricing',
    'Introductory 2026 rate through 2026-12-31 (25 audio tokens/sec).'
  ),
  (
    'google_gemini',
    'gemini-3.8-flash-tts',
    'tts',
    'Gemini 3.8 Flash TTS',
    1.000000,
    0.000000,
    18.000000,
    18.000000,
    25,
    DATE '2027-01-01',
    NULL,
    TRUE,
    'https://ai.google.dev/gemini-api/docs/pricing',
    'Standard rate starting 2027-01-01 (25 audio tokens/sec).'
  ),
  (
    'google_gemini',
    'gemini-2.5-flash-preview-tts',
    'tts',
    'Gemini 2.5 Flash Preview TTS',
    0.500000,
    0.000000,
    10.000000,
    10.000000,
    25,
    DATE '2026-01-01',
    NULL,
    TRUE,
    'https://ai.google.dev/gemini-api/docs/pricing',
    'Alternative TTS preview model (25 audio tokens/sec).'
  )
ON CONFLICT (provider, model_id, effective_from) DO NOTHING;

-- 4. Monthly Budget Periods (tracks non-repeating alert flags & period snapshots)
CREATE TABLE IF NOT EXISTS public.ai_budget_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL CHECK (period_key ~ '^\d{4}-\d{2}$'),
  credits_usd NUMERIC(12,6) NOT NULL DEFAULT 10.000000 CHECK (credits_usd >= 0),
  budget_usd NUMERIC(12,6) NOT NULL DEFAULT 9.000000 CHECK (budget_usd >= 0),
  safety_reserve_usd NUMERIC(12,6) NOT NULL DEFAULT 1.000000 CHECK (safety_reserve_usd >= 0),
  alert_50_sent_at TIMESTAMPTZ NULL,
  alert_80_sent_at TIMESTAMPTZ NULL,
  alert_90_sent_at TIMESTAMPTZ NULL,
  alert_100_sent_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, period_key)
);

CREATE TRIGGER trg_ai_budget_periods_updated_at
  BEFORE UPDATE ON public.ai_budget_periods
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Atomic Budget Reservations
CREATE TABLE IF NOT EXISTS public.ai_budget_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL CHECK (period_key ~ '^\d{4}-\d{2}$'),
  usage_date DATE NOT NULL,
  feature TEXT NOT NULL,
  model TEXT NOT NULL,
  reserved_cost_usd NUMERIC(12,6) NOT NULL CHECK (reserved_cost_usd >= 0),
  actual_cost_usd NUMERIC(12,6) NULL CHECK (actual_cost_usd IS NULL OR actual_cost_usd >= 0),
  status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'committed', 'released', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_budget_reservations_period
  ON public.ai_budget_reservations (user_id, period_key, status);

CREATE INDEX IF NOT EXISTS idx_ai_budget_reservations_date
  ON public.ai_budget_reservations (user_id, usage_date, status);

CREATE TRIGGER trg_ai_budget_reservations_updated_at
  BEFORE UPDATE ON public.ai_budget_reservations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. AI Conversations & Messages
CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'New conversation',
  mode TEXT NOT NULL CHECK (mode IN ('general', 'english_tutor', 'flashcard_generator', 'notes_assistant', 'study_analyst', 'study_planner')),
  model_preference TEXT NOT NULL DEFAULT 'auto' CHECK (model_preference IN ('auto', 'economy', 'default', 'advanced')),
  last_model_used TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_updated
  ON public.ai_conversations (user_id, updated_at DESC);

CREATE TRIGGER trg_ai_conversations_updated_at
  BEFORE UPDATE ON public.ai_conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'tool')),
  content TEXT NOT NULL DEFAULT '',
  model TEXT NULL,
  status TEXT NOT NULL DEFAULT 'complete' CHECK (status IN ('complete', 'partial', 'error')),
  tool_calls JSONB NULL,
  usage JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_messages_conv_created
  ON public.ai_messages (conversation_id, created_at ASC);

-- 7. AI Usage Logs (per-call tokens & local cost estimates)
CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reservation_id UUID NULL REFERENCES public.ai_budget_reservations(id) ON DELETE SET NULL,
  period_key TEXT NOT NULL CHECK (period_key ~ '^\d{4}-\d{2}$'),
  usage_date DATE NOT NULL,
  feature TEXT NOT NULL,
  model TEXT NOT NULL,
  conversation_id UUID NULL REFERENCES public.ai_conversations(id) ON DELETE SET NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  cached_input_tokens INTEGER NOT NULL DEFAULT 0 CHECK (cached_input_tokens >= 0),
  output_tokens INTEGER NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  thinking_tokens INTEGER NOT NULL DEFAULT 0 CHECK (thinking_tokens >= 0),
  audio_output_tokens INTEGER NOT NULL DEFAULT 0 CHECK (audio_output_tokens >= 0),
  estimated_cost_usd NUMERIC(12,6) NOT NULL DEFAULT 0 CHECK (estimated_cost_usd >= 0),
  usage_known BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'aborted', 'failed')),
  pricing_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_user_period
  ON public.ai_usage_logs (user_id, period_key, usage_date);

-- 8. Manual Usage Reconciliation Adjustments
CREATE TABLE IF NOT EXISTS public.ai_usage_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL CHECK (period_key ~ '^\d{4}-\d{2}$'),
  usage_date DATE NOT NULL,
  amount_usd NUMERIC(12,6) NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_adjustments_user_period
  ON public.ai_usage_adjustments (user_id, period_key);

-- 9. Controlled Agent Action Proposals (explicit approval required)
CREATE TABLE IF NOT EXISTS public.ai_action_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  conversation_id UUID NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  message_id UUID NULL REFERENCES public.ai_messages(id) ON DELETE SET NULL,
  action_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'executed', 'failed')),
  result JSONB NULL,
  error_message TEXT NULL,
  decided_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_action_proposals_user_conv
  ON public.ai_action_proposals (user_id, conversation_id, created_at DESC);

CREATE TRIGGER trg_ai_action_proposals_updated_at
  BEFORE UPDATE ON public.ai_action_proposals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 10. Study Profile & Persistent Explicit Memory
CREATE TABLE IF NOT EXISTS public.study_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  english_level TEXT NULL,
  correction_detail_level TEXT NOT NULL DEFAULT 'balanced' CHECK (correction_detail_level IN ('minimal', 'balanced', 'detailed')),
  daily_study_minutes INTEGER NULL CHECK (daily_study_minutes IS NULL OR daily_study_minutes BETWEEN 5 AND 600),
  learning_goals JSONB NOT NULL DEFAULT '[]'::jsonb,
  focus_topics JSONB NOT NULL DEFAULT '[]'::jsonb,
  preferred_formats JSONB NOT NULL DEFAULT '[]'::jsonb,
  explicit_memories JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_study_preferences_updated_at
  BEFORE UPDATE ON public.study_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 11. Saved Study Diagnostic Reports
CREATE TABLE IF NOT EXISTS public.ai_saved_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  conversation_id UUID NULL REFERENCES public.ai_conversations(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  period_days INTEGER NOT NULL DEFAULT 30 CHECK (period_days BETWEEN 1 AND 365),
  metrics_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  report_markdown TEXT NOT NULL,
  model TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_saved_analyses_user_created
  ON public.ai_saved_analyses (user_id, created_at DESC);
