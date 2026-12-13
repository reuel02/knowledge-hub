-- Knowledge Hub — Stage 2 Row-Level Security Policies & Atomic Budget RPCs

-- 1. Enable Row-Level Security on all Stage 2 tables
ALTER TABLE public.ai_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_model_pricing ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_budget_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_budget_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_action_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_saved_analyses ENABLE ROW LEVEL SECURITY;

-- ai_model_pricing: read-only catalog for authenticated users
CREATE POLICY "Authenticated users can read AI pricing catalog"
  ON public.ai_model_pricing
  FOR SELECT
  TO authenticated
  USING (TRUE);

-- ai_settings
CREATE POLICY "Users manage own ai_settings"
  ON public.ai_settings
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ai_budget_periods
CREATE POLICY "Users manage own ai_budget_periods"
  ON public.ai_budget_periods
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ai_budget_reservations
CREATE POLICY "Users manage own ai_budget_reservations"
  ON public.ai_budget_reservations
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ai_conversations
CREATE POLICY "Users manage own ai_conversations"
  ON public.ai_conversations
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ai_messages
CREATE POLICY "Users manage own ai_messages"
  ON public.ai_messages
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ai_usage_logs
CREATE POLICY "Users manage own ai_usage_logs"
  ON public.ai_usage_logs
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ai_usage_adjustments
CREATE POLICY "Users manage own ai_usage_adjustments"
  ON public.ai_usage_adjustments
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ai_action_proposals
CREATE POLICY "Users manage own ai_action_proposals"
  ON public.ai_action_proposals
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- study_preferences
CREATE POLICY "Users manage own study_preferences"
  ON public.study_preferences
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ai_saved_analyses
CREATE POLICY "Users manage own ai_saved_analyses"
  ON public.ai_saved_analyses
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 2. Atomic Budget Reservation RPC (advisory-locked per user + month)
CREATE OR REPLACE FUNCTION public.reserve_ai_budget(
  p_period_key TEXT,
  p_usage_date DATE,
  p_feature TEXT,
  p_model TEXT,
  p_estimated_cost_usd NUMERIC,
  p_daily_limit_usd NUMERIC,
  p_monthly_limit_usd NUMERIC
)
RETURNS TABLE (
  allowed BOOLEAN,
  reservation_id UUID,
  reason TEXT,
  monthly_used_usd NUMERIC,
  daily_used_usd NUMERIC,
  reserved_cost_usd NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_reservation_id UUID;
  v_monthly_logs NUMERIC(12,6) := 0;
  v_monthly_adjustments NUMERIC(12,6) := 0;
  v_monthly_reserved NUMERIC(12,6) := 0;
  v_daily_logs NUMERIC(12,6) := 0;
  v_daily_adjustments NUMERIC(12,6) := 0;
  v_daily_reserved NUMERIC(12,6) := 0;
  v_monthly_total NUMERIC(12,6) := 0;
  v_daily_total NUMERIC(12,6) := 0;
  v_est_cost NUMERIC(12,6) := GREATEST(COALESCE(p_estimated_cost_usd, 0), 0);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Serialize concurrent budget reservations for the same user + billing period
  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text), hashtext(p_period_key));

  -- Expire stale reservations so leaked/aborted holds never block indefinitely
  UPDATE public.ai_budget_reservations
  SET status = 'expired'
  WHERE user_id = v_user_id
    AND period_key = p_period_key
    AND status = 'reserved'
    AND expires_at <= NOW();

  SELECT COALESCE(SUM(estimated_cost_usd), 0)
  INTO v_monthly_logs
  FROM public.ai_usage_logs
  WHERE user_id = v_user_id
    AND period_key = p_period_key
    AND status IN ('completed', 'aborted');

  SELECT COALESCE(SUM(amount_usd), 0)
  INTO v_monthly_adjustments
  FROM public.ai_usage_adjustments
  WHERE user_id = v_user_id
    AND period_key = p_period_key;

  SELECT COALESCE(SUM(r.reserved_cost_usd), 0)
  INTO v_monthly_reserved
  FROM public.ai_budget_reservations r
  WHERE r.user_id = v_user_id
    AND r.period_key = p_period_key
    AND r.status = 'reserved'
    AND r.expires_at > NOW();

  SELECT COALESCE(SUM(estimated_cost_usd), 0)
  INTO v_daily_logs
  FROM public.ai_usage_logs
  WHERE user_id = v_user_id
    AND usage_date = p_usage_date
    AND status IN ('completed', 'aborted');

  SELECT COALESCE(SUM(amount_usd), 0)
  INTO v_daily_adjustments
  FROM public.ai_usage_adjustments
  WHERE user_id = v_user_id
    AND usage_date = p_usage_date;

  SELECT COALESCE(SUM(r.reserved_cost_usd), 0)
  INTO v_daily_reserved
  FROM public.ai_budget_reservations r
  WHERE r.user_id = v_user_id
    AND r.usage_date = p_usage_date
    AND r.status = 'reserved'
    AND r.expires_at > NOW();

  v_monthly_total := GREATEST(v_monthly_logs + v_monthly_adjustments, 0) + v_monthly_reserved;
  v_daily_total := GREATEST(v_daily_logs + v_daily_adjustments, 0) + v_daily_reserved;

  IF (v_monthly_total + v_est_cost) > GREATEST(COALESCE(p_monthly_limit_usd, 0), 0) THEN
    RETURN QUERY SELECT FALSE, NULL::UUID, 'monthly_limit'::TEXT, v_monthly_total, v_daily_total, 0::NUMERIC(12,6);
    RETURN;
  END IF;

  IF (v_daily_total + v_est_cost) > GREATEST(COALESCE(p_daily_limit_usd, 0), 0) THEN
    RETURN QUERY SELECT FALSE, NULL::UUID, 'daily_limit'::TEXT, v_monthly_total, v_daily_total, 0::NUMERIC(12,6);
    RETURN;
  END IF;

  INSERT INTO public.ai_budget_reservations (
    user_id,
    period_key,
    usage_date,
    feature,
    model,
    reserved_cost_usd,
    status,
    expires_at
  )
  VALUES (
    v_user_id,
    p_period_key,
    p_usage_date,
    p_feature,
    p_model,
    v_est_cost,
    'reserved',
    NOW() + INTERVAL '5 minutes'
  )
  RETURNING id INTO v_reservation_id;

  RETURN QUERY SELECT TRUE, v_reservation_id, NULL::TEXT, v_monthly_total, v_daily_total, v_est_cost;
END;
$$;

-- 3. Finalize Budget Reservation RPC
CREATE OR REPLACE FUNCTION public.finalize_ai_budget_reservation(
  p_reservation_id UUID,
  p_actual_cost_usd NUMERIC,
  p_status TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_clean_status TEXT := CASE WHEN p_status IN ('committed', 'released') THEN p_status ELSE 'released' END;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.ai_budget_reservations
  SET
    status = v_clean_status,
    actual_cost_usd = GREATEST(COALESCE(p_actual_cost_usd, 0), 0)
  WHERE id = p_reservation_id
    AND user_id = v_user_id
    AND status = 'reserved';

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_ai_budget(TEXT, DATE, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reserve_ai_budget(TEXT, DATE, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC) TO authenticated;

REVOKE ALL ON FUNCTION public.finalize_ai_budget_reservation(UUID, NUMERIC, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.finalize_ai_budget_reservation(UUID, NUMERIC, TEXT) TO authenticated;
