-- ==============================================================================
-- Knowledge Hub — 0007_finance_rls_and_rpcs.sql
-- Phase 3: Strict Row-Level Security policies on all 15 finance_* tables and
-- atomic, advisory-locked PostgreSQL RPCs for multi-record operations.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Enable Row-Level Security
-- ------------------------------------------------------------------------------

ALTER TABLE public.finance_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_recurring_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_credit_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_card_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_installments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_budget_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_budget_category_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_contributions ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- 2. RLS Policies (SELECT, INSERT, UPDATE, DELETE + Cross-Table Ownership)
-- ------------------------------------------------------------------------------

-- finance_accounts
CREATE POLICY finance_accounts_select_own ON public.finance_accounts
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY finance_accounts_insert_own ON public.finance_accounts
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY finance_accounts_update_own ON public.finance_accounts
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY finance_accounts_delete_own ON public.finance_accounts
  FOR DELETE USING (auth.uid() = user_id);

-- finance_categories
CREATE POLICY finance_categories_select_own ON public.finance_categories
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY finance_categories_insert_own ON public.finance_categories
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY finance_categories_update_own ON public.finance_categories
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY finance_categories_delete_own ON public.finance_categories
  FOR DELETE USING (auth.uid() = user_id);

-- finance_recurring_rules
CREATE POLICY finance_recurring_rules_select_own ON public.finance_recurring_rules
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY finance_recurring_rules_insert_own ON public.finance_recurring_rules
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_accounts a WHERE a.id = account_id AND a.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_categories c WHERE c.id = category_id AND c.user_id = auth.uid() AND c.nature = finance_recurring_rules.nature)
  );
CREATE POLICY finance_recurring_rules_update_own ON public.finance_recurring_rules
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_accounts a WHERE a.id = account_id AND a.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_categories c WHERE c.id = category_id AND c.user_id = auth.uid() AND c.nature = finance_recurring_rules.nature)
  );
CREATE POLICY finance_recurring_rules_delete_own ON public.finance_recurring_rules
  FOR DELETE USING (auth.uid() = user_id);

-- finance_credit_cards
CREATE POLICY finance_credit_cards_select_own ON public.finance_credit_cards
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY finance_credit_cards_insert_own ON public.finance_credit_cards
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_accounts a WHERE a.id = payment_account_id AND a.user_id = auth.uid() AND a.fund_type = 'free')
  );
CREATE POLICY finance_credit_cards_update_own ON public.finance_credit_cards
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_accounts a WHERE a.id = payment_account_id AND a.user_id = auth.uid() AND a.fund_type = 'free')
  );
CREATE POLICY finance_credit_cards_delete_own ON public.finance_credit_cards
  FOR DELETE USING (auth.uid() = user_id);

-- finance_card_purchases
CREATE POLICY finance_card_purchases_select_own ON public.finance_card_purchases
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY finance_card_purchases_insert_own ON public.finance_card_purchases
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_credit_cards cc WHERE cc.id = card_id AND cc.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_categories c WHERE c.id = category_id AND c.user_id = auth.uid() AND c.nature = 'expense')
  );
CREATE POLICY finance_card_purchases_update_own ON public.finance_card_purchases
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_credit_cards cc WHERE cc.id = card_id AND cc.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_categories c WHERE c.id = category_id AND c.user_id = auth.uid() AND c.nature = 'expense')
  );
CREATE POLICY finance_card_purchases_delete_own ON public.finance_card_purchases
  FOR DELETE USING (auth.uid() = user_id);

-- finance_invoices
CREATE POLICY finance_invoices_select_own ON public.finance_invoices
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY finance_invoices_insert_own ON public.finance_invoices
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_credit_cards cc WHERE cc.id = card_id AND cc.user_id = auth.uid())
  );
CREATE POLICY finance_invoices_update_own ON public.finance_invoices
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_credit_cards cc WHERE cc.id = card_id AND cc.user_id = auth.uid())
  );
CREATE POLICY finance_invoices_delete_own ON public.finance_invoices
  FOR DELETE USING (auth.uid() = user_id);

-- finance_installments
CREATE POLICY finance_installments_select_own ON public.finance_installments
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY finance_installments_insert_own ON public.finance_installments
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_card_purchases p WHERE p.id = purchase_id AND p.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_credit_cards cc WHERE cc.id = card_id AND cc.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_invoices inv WHERE inv.id = invoice_id AND inv.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_categories c WHERE c.id = category_id AND c.user_id = auth.uid() AND c.nature = 'expense')
  );
CREATE POLICY finance_installments_update_own ON public.finance_installments
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_card_purchases p WHERE p.id = purchase_id AND p.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_credit_cards cc WHERE cc.id = card_id AND cc.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_invoices inv WHERE inv.id = invoice_id AND inv.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_categories c WHERE c.id = category_id AND c.user_id = auth.uid() AND c.nature = 'expense')
  );
CREATE POLICY finance_installments_delete_own ON public.finance_installments
  FOR DELETE USING (auth.uid() = user_id);

-- finance_transactions
CREATE POLICY finance_transactions_select_own ON public.finance_transactions
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY finance_transactions_insert_own ON public.finance_transactions
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_accounts a WHERE a.id = account_id AND a.user_id = auth.uid())
    AND (
      (kind = 'transfer' AND category_id IS NULL)
      OR (
        category_id IS NOT NULL
        AND EXISTS (SELECT 1 FROM public.finance_categories c WHERE c.id = category_id AND c.user_id = auth.uid() AND c.nature = finance_transactions.nature)
      )
    )
    AND (recurring_rule_id IS NULL OR EXISTS (SELECT 1 FROM public.finance_recurring_rules r WHERE r.id = recurring_rule_id AND r.user_id = auth.uid()))
    AND (related_transaction_id IS NULL OR EXISTS (SELECT 1 FROM public.finance_transactions rt WHERE rt.id = related_transaction_id AND rt.user_id = auth.uid()))
    AND (related_purchase_id IS NULL OR EXISTS (SELECT 1 FROM public.finance_card_purchases rp WHERE rp.id = related_purchase_id AND rp.user_id = auth.uid()))
  );
CREATE POLICY finance_transactions_update_own ON public.finance_transactions
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_accounts a WHERE a.id = account_id AND a.user_id = auth.uid())
    AND (
      (kind = 'transfer' AND category_id IS NULL)
      OR (
        category_id IS NOT NULL
        AND EXISTS (SELECT 1 FROM public.finance_categories c WHERE c.id = category_id AND c.user_id = auth.uid() AND c.nature = finance_transactions.nature)
      )
    )
    AND (recurring_rule_id IS NULL OR EXISTS (SELECT 1 FROM public.finance_recurring_rules r WHERE r.id = recurring_rule_id AND r.user_id = auth.uid()))
    AND (related_transaction_id IS NULL OR EXISTS (SELECT 1 FROM public.finance_transactions rt WHERE rt.id = related_transaction_id AND rt.user_id = auth.uid()))
    AND (related_purchase_id IS NULL OR EXISTS (SELECT 1 FROM public.finance_card_purchases rp WHERE rp.id = related_purchase_id AND rp.user_id = auth.uid()))
  );
CREATE POLICY finance_transactions_delete_own ON public.finance_transactions
  FOR DELETE USING (auth.uid() = user_id);

-- finance_payments
CREATE POLICY finance_payments_select_own ON public.finance_payments
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY finance_payments_insert_own ON public.finance_payments
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_invoices inv WHERE inv.id = invoice_id AND inv.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_credit_cards cc WHERE cc.id = card_id AND cc.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_accounts a WHERE a.id = account_id AND a.user_id = auth.uid() AND a.fund_type = 'free')
  );
CREATE POLICY finance_payments_update_own ON public.finance_payments
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_invoices inv WHERE inv.id = invoice_id AND inv.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_credit_cards cc WHERE cc.id = card_id AND cc.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_accounts a WHERE a.id = account_id AND a.user_id = auth.uid() AND a.fund_type = 'free')
  );
CREATE POLICY finance_payments_delete_own ON public.finance_payments
  FOR DELETE USING (auth.uid() = user_id);

-- finance_payment_allocations
CREATE POLICY finance_payment_allocations_select_own ON public.finance_payment_allocations
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY finance_payment_allocations_insert_own ON public.finance_payment_allocations
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_payments p WHERE p.id = payment_id AND p.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_installments i WHERE i.id = installment_id AND i.user_id = auth.uid())
  );
CREATE POLICY finance_payment_allocations_update_own ON public.finance_payment_allocations
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_payments p WHERE p.id = payment_id AND p.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_installments i WHERE i.id = installment_id AND i.user_id = auth.uid())
  );
CREATE POLICY finance_payment_allocations_delete_own ON public.finance_payment_allocations
  FOR DELETE USING (auth.uid() = user_id);

-- finance_budgets
CREATE POLICY finance_budgets_select_own ON public.finance_budgets
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY finance_budgets_insert_own ON public.finance_budgets
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY finance_budgets_update_own ON public.finance_budgets
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY finance_budgets_delete_own ON public.finance_budgets
  FOR DELETE USING (auth.uid() = user_id);

-- finance_budget_groups
CREATE POLICY finance_budget_groups_select_own ON public.finance_budget_groups
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY finance_budget_groups_insert_own ON public.finance_budget_groups
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_budgets b WHERE b.id = budget_id AND b.user_id = auth.uid())
  );
CREATE POLICY finance_budget_groups_update_own ON public.finance_budget_groups
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_budgets b WHERE b.id = budget_id AND b.user_id = auth.uid())
  );
CREATE POLICY finance_budget_groups_delete_own ON public.finance_budget_groups
  FOR DELETE USING (auth.uid() = user_id);

-- finance_budget_category_links
CREATE POLICY finance_budget_category_links_select_own ON public.finance_budget_category_links
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY finance_budget_category_links_insert_own ON public.finance_budget_category_links
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_budgets b WHERE b.id = finance_budget_category_links.budget_id AND b.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_budget_groups g WHERE g.id = budget_group_id AND g.user_id = auth.uid() AND g.budget_id = finance_budget_category_links.budget_id)
    AND EXISTS (SELECT 1 FROM public.finance_categories c WHERE c.id = category_id AND c.user_id = auth.uid() AND c.nature = 'expense')
  );
CREATE POLICY finance_budget_category_links_update_own ON public.finance_budget_category_links
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_budgets b WHERE b.id = finance_budget_category_links.budget_id AND b.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.finance_budget_groups g WHERE g.id = budget_group_id AND g.user_id = auth.uid() AND g.budget_id = finance_budget_category_links.budget_id)
    AND EXISTS (SELECT 1 FROM public.finance_categories c WHERE c.id = category_id AND c.user_id = auth.uid() AND c.nature = 'expense')
  );
CREATE POLICY finance_budget_category_links_delete_own ON public.finance_budget_category_links
  FOR DELETE USING (auth.uid() = user_id);

-- finance_goals
CREATE POLICY finance_goals_select_own ON public.finance_goals
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY finance_goals_insert_own ON public.finance_goals
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND (category_id IS NULL OR EXISTS (SELECT 1 FROM public.finance_categories c WHERE c.id = category_id AND c.user_id = auth.uid()))
    AND (budget_group_id IS NULL OR EXISTS (SELECT 1 FROM public.finance_budget_groups g WHERE g.id = budget_group_id AND g.user_id = auth.uid()))
  );
CREATE POLICY finance_goals_update_own ON public.finance_goals
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND (category_id IS NULL OR EXISTS (SELECT 1 FROM public.finance_categories c WHERE c.id = category_id AND c.user_id = auth.uid()))
    AND (budget_group_id IS NULL OR EXISTS (SELECT 1 FROM public.finance_budget_groups g WHERE g.id = budget_group_id AND g.user_id = auth.uid()))
  );
CREATE POLICY finance_goals_delete_own ON public.finance_goals
  FOR DELETE USING (auth.uid() = user_id);

-- finance_contributions
CREATE POLICY finance_contributions_select_own ON public.finance_contributions
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY finance_contributions_insert_own ON public.finance_contributions
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_accounts a WHERE a.id = account_id AND a.user_id = auth.uid() AND a.fund_type = 'free')
    AND (budget_group_id IS NULL OR EXISTS (SELECT 1 FROM public.finance_budget_groups g WHERE g.id = budget_group_id AND g.user_id = auth.uid()))
    AND (goal_id IS NULL OR EXISTS (SELECT 1 FROM public.finance_goals gl WHERE gl.id = goal_id AND gl.user_id = auth.uid()))
    AND (related_contribution_id IS NULL OR EXISTS (SELECT 1 FROM public.finance_contributions rc WHERE rc.id = related_contribution_id AND rc.user_id = auth.uid()))
  );
CREATE POLICY finance_contributions_update_own ON public.finance_contributions
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.finance_accounts a WHERE a.id = account_id AND a.user_id = auth.uid() AND a.fund_type = 'free')
    AND (budget_group_id IS NULL OR EXISTS (SELECT 1 FROM public.finance_budget_groups g WHERE g.id = budget_group_id AND g.user_id = auth.uid()))
    AND (goal_id IS NULL OR EXISTS (SELECT 1 FROM public.finance_goals gl WHERE gl.id = goal_id AND gl.user_id = auth.uid()))
    AND (related_contribution_id IS NULL OR EXISTS (SELECT 1 FROM public.finance_contributions rc WHERE rc.id = related_contribution_id AND rc.user_id = auth.uid()))
  );
CREATE POLICY finance_contributions_delete_own ON public.finance_contributions
  FOR DELETE USING (auth.uid() = user_id);

-- ------------------------------------------------------------------------------
-- 3. Calendar Date Helper & Atomic PostgreSQL RPCs
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.finance_clamped_date(
  p_year INTEGER,
  p_month INTEGER,
  p_day INTEGER
)
RETURNS DATE
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_last_day INTEGER;
BEGIN
  v_last_day := EXTRACT(
    DAY FROM ((make_date(p_year, p_month, 1) + INTERVAL '1 month - 1 day')::date)
  )::integer;
  RETURN make_date(p_year, p_month, LEAST(GREATEST(p_day, 1), v_last_day));
END;
$$;

-- 3a. Create Credit Card Purchase + Deterministic Installments + Invoices
CREATE OR REPLACE FUNCTION public.create_finance_card_purchase(
  p_card_id UUID,
  p_category_id UUID,
  p_description TEXT,
  p_total_amount_cents BIGINT,
  p_purchase_date DATE,
  p_installment_count INTEGER,
  p_first_billing_month TEXT,
  p_notes TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_existing_id UUID;
  v_card RECORD;
  v_cat RECORD;
  v_purchase_id UUID;
  v_base_cents BIGINT;
  v_remainder BIGINT;
  v_first_month_date DATE;
  v_target_month_date DATE;
  v_prev_month_date DATE;
  v_billing_month TEXT;
  v_due_year INTEGER;
  v_due_month INTEGER;
  v_due_date DATE;
  v_closing_date DATE;
  v_invoice_id UUID;
  v_inst_amount BIGINT;
  v_clean_desc TEXT := TRIM(COALESCE(p_description, ''));
  v_clean_notes TEXT := NULLIF(TRIM(COALESCE(p_notes, '')), '');
  v_clean_idem TEXT := NULLIF(TRIM(COALESCE(p_idempotency_key, '')), '');
  i INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF char_length(v_clean_desc) < 1 OR char_length(v_clean_desc) > 200 THEN
    RAISE EXCEPTION 'Purchase description must be between 1 and 200 characters';
  END IF;

  IF p_installment_count IS NULL OR p_installment_count < 1 OR p_installment_count > 120 THEN
    RAISE EXCEPTION 'Installment count must be between 1 and 120';
  END IF;

  IF p_total_amount_cents IS NULL OR p_total_amount_cents < p_installment_count THEN
    RAISE EXCEPTION 'Total purchase amount must be at least 1 cent per installment';
  END IF;

  IF p_first_billing_month IS NULL OR p_first_billing_month !~ '^\d{4}-(0[1-9]|1[0-2])$' THEN
    RAISE EXCEPTION 'Invalid first billing month (expected YYYY-MM)';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text), hashtext(p_card_id::text));

  IF v_clean_idem IS NOT NULL THEN
    SELECT id INTO v_existing_id
    FROM public.finance_card_purchases
    WHERE user_id = v_user_id AND idempotency_key = v_clean_idem;

    IF v_existing_id IS NOT NULL THEN
      RETURN v_existing_id;
    END IF;
  END IF;

  SELECT id, user_id, closing_day, due_day
  INTO v_card
  FROM public.finance_credit_cards
  WHERE id = p_card_id AND user_id = v_user_id;

  IF v_card.id IS NULL THEN
    RAISE EXCEPTION 'Credit card not found';
  END IF;

  SELECT id, user_id, nature
  INTO v_cat
  FROM public.finance_categories
  WHERE id = p_category_id AND user_id = v_user_id;

  IF v_cat.id IS NULL THEN
    RAISE EXCEPTION 'Expense category not found';
  END IF;

  IF v_cat.nature <> 'expense' THEN
    RAISE EXCEPTION 'Credit card purchase requires an expense category';
  END IF;

  INSERT INTO public.finance_card_purchases (
    user_id,
    card_id,
    category_id,
    description,
    total_amount_cents,
    purchase_date,
    installment_count,
    first_billing_month,
    status,
    notes,
    idempotency_key
  )
  VALUES (
    v_user_id,
    p_card_id,
    p_category_id,
    v_clean_desc,
    p_total_amount_cents,
    p_purchase_date,
    p_installment_count,
    p_first_billing_month,
    'active',
    v_clean_notes,
    v_clean_idem
  )
  RETURNING id INTO v_purchase_id;

  v_base_cents := p_total_amount_cents / p_installment_count;
  v_remainder := p_total_amount_cents % p_installment_count;
  v_first_month_date := to_date(p_first_billing_month || '-01', 'YYYY-MM-DD');

  FOR i IN 1..p_installment_count LOOP
    v_target_month_date := (v_first_month_date + ((i - 1) || ' months')::interval)::date;
    v_billing_month := to_char(v_target_month_date, 'YYYY-MM');
    v_due_year := EXTRACT(YEAR FROM v_target_month_date)::integer;
    v_due_month := EXTRACT(MONTH FROM v_target_month_date)::integer;
    v_due_date := public.finance_clamped_date(v_due_year, v_due_month, v_card.due_day);

    IF v_card.due_day > v_card.closing_day THEN
      v_closing_date := public.finance_clamped_date(v_due_year, v_due_month, v_card.closing_day);
    ELSE
      v_prev_month_date := (v_target_month_date - INTERVAL '1 month')::date;
      v_closing_date := public.finance_clamped_date(
        EXTRACT(YEAR FROM v_prev_month_date)::integer,
        EXTRACT(MONTH FROM v_prev_month_date)::integer,
        v_card.closing_day
      );
    END IF;

    INSERT INTO public.finance_invoices (
      user_id,
      card_id,
      billing_month,
      closing_date,
      due_date
    )
    VALUES (
      v_user_id,
      p_card_id,
      v_billing_month,
      v_closing_date,
      v_due_date
    )
    ON CONFLICT (card_id, billing_month) DO UPDATE
      SET closing_date = EXCLUDED.closing_date,
          due_date = EXCLUDED.due_date
    RETURNING id INTO v_invoice_id;

    v_inst_amount := v_base_cents + CASE WHEN i <= v_remainder THEN 1 ELSE 0 END;

    INSERT INTO public.finance_installments (
      user_id,
      purchase_id,
      card_id,
      invoice_id,
      category_id,
      installment_number,
      installment_total,
      billing_month,
      due_date,
      amount_cents,
      paid_amount_cents,
      status
    )
    VALUES (
      v_user_id,
      v_purchase_id,
      p_card_id,
      v_invoice_id,
      p_category_id,
      i,
      p_installment_count,
      v_billing_month,
      v_due_date,
      v_inst_amount,
      0,
      'pending'
    );
  END LOOP;

  RETURN v_purchase_id;
END;
$$;

-- 3b. Pay Credit Card Invoice (Full / FIFO / Explicit) Atomically
CREATE OR REPLACE FUNCTION public.pay_finance_invoice(
  p_invoice_id UUID,
  p_account_id UUID,
  p_amount_cents BIGINT,
  p_payment_date DATE,
  p_allocation_mode TEXT,
  p_explicit_allocations JSONB DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_existing_id UUID;
  v_invoice RECORD;
  v_account RECORD;
  v_payment_id UUID;
  v_total_remaining BIGINT := 0;
  v_to_allocate BIGINT;
  v_alloc_cents BIGINT;
  v_new_paid BIGINT;
  v_inst RECORD;
  v_item JSONB;
  v_item_inst_id UUID;
  v_item_amount BIGINT;
  v_explicit_sum BIGINT := 0;
  v_seen_ids UUID[] := ARRAY[]::UUID[];
  v_clean_notes TEXT := NULLIF(TRIM(COALESCE(p_notes, '')), '');
  v_clean_idem TEXT := NULLIF(TRIM(COALESCE(p_idempotency_key, '')), '');
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_allocation_mode NOT IN ('full', 'fifo', 'explicit') THEN
    RAISE EXCEPTION 'Invalid allocation mode';
  END IF;

  IF p_amount_cents IS NULL OR p_amount_cents <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be positive';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text), hashtext(p_invoice_id::text));

  IF v_clean_idem IS NOT NULL THEN
    SELECT id INTO v_existing_id
    FROM public.finance_payments
    WHERE user_id = v_user_id AND idempotency_key = v_clean_idem;

    IF v_existing_id IS NOT NULL THEN
      RETURN v_existing_id;
    END IF;
  END IF;

  SELECT id, user_id, card_id
  INTO v_invoice
  FROM public.finance_invoices
  WHERE id = p_invoice_id AND user_id = v_user_id;

  IF v_invoice.id IS NULL THEN
    RAISE EXCEPTION 'Invoice not found';
  END IF;

  SELECT id, user_id, fund_type
  INTO v_account
  FROM public.finance_accounts
  WHERE id = p_account_id AND user_id = v_user_id;

  IF v_account.id IS NULL THEN
    RAISE EXCEPTION 'Payment account not found';
  END IF;

  IF v_account.fund_type <> 'free' THEN
    RAISE EXCEPTION 'Invoice payment must come from a free-funds account';
  END IF;

  -- Lock unpaid installments on this invoice
  SELECT COALESCE(SUM(amount_cents - paid_amount_cents), 0)
  INTO v_total_remaining
  FROM public.finance_installments
  WHERE invoice_id = p_invoice_id
    AND user_id = v_user_id
    AND status = 'pending';

  IF v_total_remaining <= 0 THEN
    RAISE EXCEPTION 'Invoice has no remaining unpaid balance';
  END IF;

  IF p_amount_cents > v_total_remaining THEN
    RAISE EXCEPTION 'Payment amount (%) exceeds remaining invoice balance (%)', p_amount_cents, v_total_remaining;
  END IF;

  IF p_allocation_mode = 'full' AND p_amount_cents <> v_total_remaining THEN
    RAISE EXCEPTION 'Full invoice payment must match exact remaining balance (%)', v_total_remaining;
  END IF;

  INSERT INTO public.finance_payments (
    user_id,
    invoice_id,
    card_id,
    account_id,
    amount_cents,
    payment_date,
    allocation_mode,
    status,
    notes,
    idempotency_key
  )
  VALUES (
    v_user_id,
    p_invoice_id,
    v_invoice.card_id,
    p_account_id,
    p_amount_cents,
    p_payment_date,
    p_allocation_mode,
    'active',
    v_clean_notes,
    v_clean_idem
  )
  RETURNING id INTO v_payment_id;

  IF p_allocation_mode IN ('full', 'fifo') THEN
    v_to_allocate := p_amount_cents;

    FOR v_inst IN
      SELECT id, amount_cents, paid_amount_cents
      FROM public.finance_installments
      WHERE invoice_id = p_invoice_id
        AND user_id = v_user_id
        AND status = 'pending'
        AND paid_amount_cents < amount_cents
      ORDER BY due_date ASC, installment_number ASC, created_at ASC, id ASC
      FOR UPDATE
    LOOP
      EXIT WHEN v_to_allocate <= 0;

      v_alloc_cents := LEAST(v_inst.amount_cents - v_inst.paid_amount_cents, v_to_allocate);
      IF v_alloc_cents > 0 THEN
        v_new_paid := v_inst.paid_amount_cents + v_alloc_cents;

        UPDATE public.finance_installments
        SET
          paid_amount_cents = v_new_paid,
          status = CASE WHEN v_new_paid = amount_cents THEN 'settled' ELSE 'pending' END,
          settled_at = CASE WHEN v_new_paid = amount_cents THEN NOW() ELSE NULL END
        WHERE id = v_inst.id
          AND user_id = v_user_id;

        INSERT INTO public.finance_payment_allocations (
          user_id,
          payment_id,
          installment_id,
          amount_cents,
          is_reversed
        )
        VALUES (
          v_user_id,
          v_payment_id,
          v_inst.id,
          v_alloc_cents,
          FALSE
        );

        v_to_allocate := v_to_allocate - v_alloc_cents;
      END IF;
    END LOOP;

    IF v_to_allocate <> 0 THEN
      RAISE EXCEPTION 'Unable to allocate full payment amount across pending installments';
    END IF;
  ELSE
    IF p_explicit_allocations IS NULL OR jsonb_typeof(p_explicit_allocations) <> 'array' OR jsonb_array_length(p_explicit_allocations) = 0 THEN
      RAISE EXCEPTION 'Explicit allocations array is required';
    END IF;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_explicit_allocations)
    LOOP
      v_item_inst_id := (v_item ->> 'installmentId')::uuid;
      v_item_amount := (v_item ->> 'amountCents')::bigint;

      IF v_item_inst_id = ANY(v_seen_ids) THEN
        RAISE EXCEPTION 'Duplicate installment in explicit allocations';
      END IF;
      v_seen_ids := array_append(v_seen_ids, v_item_inst_id);

      IF v_item_amount IS NULL OR v_item_amount <= 0 THEN
        RAISE EXCEPTION 'Explicit allocation amount must be positive';
      END IF;

      SELECT id, amount_cents, paid_amount_cents, status
      INTO v_inst
      FROM public.finance_installments
      WHERE id = v_item_inst_id
        AND invoice_id = p_invoice_id
        AND user_id = v_user_id
      FOR UPDATE;

      IF v_inst.id IS NULL THEN
        RAISE EXCEPTION 'Installment does not belong to this invoice';
      END IF;

      IF v_inst.status <> 'pending' THEN
        RAISE EXCEPTION 'Installment is not pending';
      END IF;

      IF v_item_amount > (v_inst.amount_cents - v_inst.paid_amount_cents) THEN
        RAISE EXCEPTION 'Explicit allocation exceeds remaining installment balance';
      END IF;

      v_new_paid := v_inst.paid_amount_cents + v_item_amount;

      UPDATE public.finance_installments
      SET
        paid_amount_cents = v_new_paid,
        status = CASE WHEN v_new_paid = amount_cents THEN 'settled' ELSE 'pending' END,
        settled_at = CASE WHEN v_new_paid = amount_cents THEN NOW() ELSE NULL END
      WHERE id = v_inst.id
        AND user_id = v_user_id;

      INSERT INTO public.finance_payment_allocations (
        user_id,
        payment_id,
        installment_id,
        amount_cents,
        is_reversed
      )
      VALUES (
        v_user_id,
        v_payment_id,
        v_inst.id,
        v_item_amount,
        FALSE
      );

      v_explicit_sum := v_explicit_sum + v_item_amount;
    END LOOP;

    IF v_explicit_sum <> p_amount_cents THEN
      RAISE EXCEPTION 'Sum of explicit allocations (%) must equal payment amount (%)', v_explicit_sum, p_amount_cents;
    END IF;
  END IF;

  RETURN v_payment_id;
END;
$$;

-- 3c. Reverse Invoice Payment with Full Audit Trail & Installment Recalculation
CREATE OR REPLACE FUNCTION public.reverse_finance_payment(
  p_payment_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_payment RECORD;
  v_alloc RECORD;
  v_new_paid BIGINT;
  v_inst RECORD;
  v_clean_reason TEXT := NULLIF(TRIM(COALESCE(p_reason, '')), '');
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT *
  INTO v_payment
  FROM public.finance_payments
  WHERE id = p_payment_id AND user_id = v_user_id
  FOR UPDATE;

  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'Payment not found';
  END IF;

  IF v_payment.status <> 'active' THEN
    RAISE EXCEPTION 'Payment is already reversed';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text), hashtext(v_payment.invoice_id::text));

  UPDATE public.finance_payments
  SET
    status = 'reversed',
    reversed_at = NOW(),
    reversal_reason = v_clean_reason
  WHERE id = p_payment_id AND user_id = v_user_id;

  UPDATE public.finance_payment_allocations
  SET is_reversed = TRUE
  WHERE payment_id = p_payment_id AND user_id = v_user_id;

  FOR v_alloc IN
    SELECT DISTINCT installment_id
    FROM public.finance_payment_allocations
    WHERE payment_id = p_payment_id AND user_id = v_user_id
  LOOP
    SELECT id, amount_cents, status, settled_at
    INTO v_inst
    FROM public.finance_installments
    WHERE id = v_alloc.installment_id AND user_id = v_user_id
    FOR UPDATE;

    IF v_inst.id IS NOT NULL AND v_inst.status <> 'cancelled' THEN
      SELECT COALESCE(SUM(a.amount_cents), 0)
      INTO v_new_paid
      FROM public.finance_payment_allocations a
      JOIN public.finance_payments p ON p.id = a.payment_id
      WHERE a.installment_id = v_inst.id
        AND a.user_id = v_user_id
        AND a.is_reversed = FALSE
        AND p.status = 'active';

      UPDATE public.finance_installments
      SET
        paid_amount_cents = v_new_paid,
        status = CASE WHEN v_new_paid = amount_cents THEN 'settled' ELSE 'pending' END,
        settled_at = CASE WHEN v_new_paid = amount_cents THEN COALESCE(settled_at, NOW()) ELSE NULL END
      WHERE id = v_inst.id AND user_id = v_user_id;
    END IF;
  END LOOP;

  RETURN TRUE;
END;
$$;

-- 3d. Create Paired Account Transfer (Not Counted as Income or Consumption Expense)
CREATE OR REPLACE FUNCTION public.create_finance_transfer(
  p_from_account_id UUID,
  p_to_account_id UUID,
  p_amount_cents BIGINT,
  p_transfer_date DATE,
  p_description TEXT,
  p_notes TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_existing_group_id UUID;
  v_from_owner UUID;
  v_to_owner UUID;
  v_group_id UUID := gen_random_uuid();
  v_month_key TEXT := to_char(p_transfer_date, 'YYYY-MM');
  v_clean_desc TEXT := TRIM(COALESCE(p_description, ''));
  v_clean_notes TEXT := NULLIF(TRIM(COALESCE(p_notes, '')), '');
  v_clean_idem TEXT := NULLIF(TRIM(COALESCE(p_idempotency_key, '')), '');
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_from_account_id = p_to_account_id THEN
    RAISE EXCEPTION 'Source and destination accounts must be different';
  END IF;

  IF p_amount_cents IS NULL OR p_amount_cents <= 0 THEN
    RAISE EXCEPTION 'Transfer amount must be positive';
  END IF;

  IF char_length(v_clean_desc) < 1 OR char_length(v_clean_desc) > 200 THEN
    RAISE EXCEPTION 'Transfer description must be between 1 and 200 characters';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text), hashtext('transfer'));

  IF v_clean_idem IS NOT NULL THEN
    SELECT transfer_group_id INTO v_existing_group_id
    FROM public.finance_transactions
    WHERE user_id = v_user_id AND idempotency_key = v_clean_idem || ':out';

    IF v_existing_group_id IS NOT NULL THEN
      RETURN v_existing_group_id;
    END IF;
  END IF;

  SELECT user_id INTO v_from_owner FROM public.finance_accounts WHERE id = p_from_account_id;
  SELECT user_id INTO v_to_owner FROM public.finance_accounts WHERE id = p_to_account_id;

  IF v_from_owner IS NULL OR v_from_owner <> v_user_id THEN
    RAISE EXCEPTION 'Source account not found';
  END IF;

  IF v_to_owner IS NULL OR v_to_owner <> v_user_id THEN
    RAISE EXCEPTION 'Destination account not found';
  END IF;

  INSERT INTO public.finance_transactions (
    user_id,
    kind,
    nature,
    description,
    amount_cents,
    category_id,
    account_id,
    competence_month,
    transaction_date,
    settlement_date,
    settled_at,
    status,
    payment_method,
    transfer_group_id,
    notes,
    idempotency_key
  )
  VALUES
    (
      v_user_id,
      'transfer',
      'expense',
      v_clean_desc,
      p_amount_cents,
      NULL,
      p_from_account_id,
      v_month_key,
      p_transfer_date,
      p_transfer_date,
      NOW(),
      'settled',
      'bank_transfer',
      v_group_id,
      v_clean_notes,
      CASE WHEN v_clean_idem IS NOT NULL THEN v_clean_idem || ':out' ELSE NULL END
    ),
    (
      v_user_id,
      'transfer',
      'income',
      v_clean_desc,
      p_amount_cents,
      NULL,
      p_to_account_id,
      v_month_key,
      p_transfer_date,
      p_transfer_date,
      NOW(),
      'settled',
      'bank_transfer',
      v_group_id,
      v_clean_notes,
      CASE WHEN v_clean_idem IS NOT NULL THEN v_clean_idem || ':in' ELSE NULL END
    );

  RETURN v_group_id;
END;
$$;

-- 3e. Cancel Credit Card Purchase Future Unpaid Installments Safely
CREATE OR REPLACE FUNCTION public.cancel_finance_card_purchase(
  p_purchase_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS TABLE (
  cancelled_count INTEGER,
  preserved_count INTEGER,
  new_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_purchase RECORD;
  v_cancelled INTEGER := 0;
  v_preserved INTEGER := 0;
  v_new_status TEXT;
  v_clean_reason TEXT := NULLIF(TRIM(COALESCE(p_reason, '')), '');
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT *
  INTO v_purchase
  FROM public.finance_card_purchases
  WHERE id = p_purchase_id AND user_id = v_user_id
  FOR UPDATE;

  IF v_purchase.id IS NULL THEN
    RAISE EXCEPTION 'Card purchase not found';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text), hashtext(v_purchase.card_id::text));

  UPDATE public.finance_installments
  SET
    status = 'cancelled',
    notes = CASE
      WHEN v_clean_reason IS NULL THEN notes
      WHEN notes IS NULL OR notes = '' THEN 'Cancelled: ' || v_clean_reason
      ELSE notes || ' | Cancelled: ' || v_clean_reason
    END
  WHERE purchase_id = p_purchase_id
    AND user_id = v_user_id
    AND status = 'pending'
    AND paid_amount_cents = 0;

  GET DIAGNOSTICS v_cancelled = ROW_COUNT;

  SELECT COUNT(*)::integer
  INTO v_preserved
  FROM public.finance_installments
  WHERE purchase_id = p_purchase_id
    AND user_id = v_user_id
    AND status <> 'cancelled';

  v_new_status := CASE WHEN v_preserved = 0 THEN 'cancelled' ELSE 'partially_cancelled' END;

  UPDATE public.finance_card_purchases
  SET
    status = v_new_status,
    notes = CASE
      WHEN v_clean_reason IS NULL THEN notes
      WHEN notes IS NULL OR notes = '' THEN 'Cancelled: ' || v_clean_reason
      ELSE notes || ' | Cancelled: ' || v_clean_reason
    END
  WHERE id = p_purchase_id AND user_id = v_user_id;

  RETURN QUERY SELECT v_cancelled, v_preserved, v_new_status;
END;
$$;

REVOKE ALL ON FUNCTION public.create_finance_card_purchase(UUID, UUID, TEXT, BIGINT, DATE, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_finance_card_purchase(UUID, UUID, TEXT, BIGINT, DATE, INTEGER, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.pay_finance_invoice(UUID, UUID, BIGINT, DATE, TEXT, JSONB, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pay_finance_invoice(UUID, UUID, BIGINT, DATE, TEXT, JSONB, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.reverse_finance_payment(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reverse_finance_payment(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.create_finance_transfer(UUID, UUID, BIGINT, DATE, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_finance_transfer(UUID, UUID, BIGINT, DATE, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_finance_card_purchase(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_finance_card_purchase(UUID, TEXT) TO authenticated;
