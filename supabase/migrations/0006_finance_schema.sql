-- ==============================================================================
-- Knowledge Hub — 0006_finance_schema.sql
-- Phase 3: Additive, non-destructive PostgreSQL schema for Personal Finance &
-- Modular Life Management. Preserves all Stage 1 (Studies) & Stage 2 (AI) tables.
-- All monetary amounts are stored as exact integer cents (BIGINT).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Modular Profile Preference (non-destructive additive column)
-- ------------------------------------------------------------------------------

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS last_active_module TEXT NOT NULL DEFAULT 'studies';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_last_active_module_check'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_last_active_module_check
      CHECK (last_active_module ~ '^[a-z0-9_-]{1,32}$');
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 2. Finance Accounts & Restricted Benefit Wallets
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.finance_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 100),
  account_type TEXT NOT NULL
    CHECK (account_type IN ('bank', 'cash', 'meal_voucher', 'food_voucher', 'mobility', 'benefit_other', 'other')),
  fund_type TEXT NOT NULL CHECK (fund_type IN ('free', 'restricted')),
  initial_balance_cents BIGINT NULL,
  initial_balance_date DATE NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT NULL CHECK (notes IS NULL OR char_length(notes) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT finance_accounts_user_name_unique UNIQUE (user_id, name),
  CONSTRAINT finance_accounts_initial_balance_pair CHECK (
    (initial_balance_cents IS NULL AND initial_balance_date IS NULL)
    OR (initial_balance_cents IS NOT NULL AND initial_balance_date IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_finance_accounts_user_active
  ON public.finance_accounts (user_id, is_active, fund_type);

CREATE TRIGGER set_finance_accounts_updated_at
  BEFORE UPDATE ON public.finance_accounts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 3. Finance Categories
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.finance_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  nature TEXT NOT NULL CHECK (nature IN ('income', 'expense')),
  icon TEXT NULL CHECK (icon IS NULL OR char_length(trim(icon)) BETWEEN 1 AND 40),
  color TEXT NULL CHECK (color IS NULL OR color ~ '^#[0-9A-Fa-f]{6}$'),
  default_budget_group TEXT NULL
    CHECK (default_budget_group IS NULL OR char_length(trim(default_budget_group)) BETWEEN 1 AND 80),
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT finance_categories_user_nature_name_unique UNIQUE (user_id, nature, name),
  CONSTRAINT finance_categories_income_no_budget_group CHECK (
    nature = 'expense' OR default_budget_group IS NULL
  )
);

CREATE INDEX IF NOT EXISTS idx_finance_categories_user_nature
  ON public.finance_categories (user_id, nature, is_archived, sort_order);

CREATE TRIGGER set_finance_categories_updated_at
  BEFORE UPDATE ON public.finance_categories
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 4. Recurring Income & Expense Templates
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.finance_recurring_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  nature TEXT NOT NULL CHECK (nature IN ('income', 'expense')),
  description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 1 AND 200),
  category_id UUID NOT NULL REFERENCES public.finance_categories (id) ON DELETE RESTRICT,
  account_id UUID NOT NULL REFERENCES public.finance_accounts (id) ON DELETE RESTRICT,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  payment_method TEXT NOT NULL
    CHECK (payment_method IN ('pix', 'debit', 'cash', 'benefit', 'bank_transfer', 'boleto', 'other')),
  frequency TEXT NOT NULL CHECK (frequency IN ('one_off', 'weekly', 'monthly', 'yearly')),
  day_of_month INTEGER NULL CHECK (day_of_month IS NULL OR day_of_month BETWEEN 1 AND 31),
  start_date DATE NOT NULL,
  end_date DATE NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT NULL CHECK (notes IS NULL OR char_length(notes) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT finance_recurring_rules_date_range CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_finance_recurring_rules_user_active
  ON public.finance_recurring_rules (user_id, is_active, start_date);

CREATE TRIGGER set_finance_recurring_rules_updated_at
  BEFORE UPDATE ON public.finance_recurring_rules
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 5. Credit Cards, Purchases, Invoices & Installments
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.finance_credit_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 100),
  closing_day INTEGER NOT NULL CHECK (closing_day BETWEEN 1 AND 31),
  due_day INTEGER NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  payment_account_id UUID NOT NULL REFERENCES public.finance_accounts (id) ON DELETE RESTRICT,
  credit_limit_cents BIGINT NULL CHECK (credit_limit_cents IS NULL OR credit_limit_cents >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT NULL CHECK (notes IS NULL OR char_length(notes) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT finance_credit_cards_user_name_unique UNIQUE (user_id, name)
);

CREATE INDEX IF NOT EXISTS idx_finance_credit_cards_user_active
  ON public.finance_credit_cards (user_id, is_active);

CREATE TRIGGER set_finance_credit_cards_updated_at
  BEFORE UPDATE ON public.finance_credit_cards
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.finance_card_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  card_id UUID NOT NULL REFERENCES public.finance_credit_cards (id) ON DELETE RESTRICT,
  category_id UUID NOT NULL REFERENCES public.finance_categories (id) ON DELETE RESTRICT,
  description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 1 AND 200),
  total_amount_cents BIGINT NOT NULL CHECK (total_amount_cents > 0),
  purchase_date DATE NOT NULL,
  installment_count INTEGER NOT NULL CHECK (installment_count BETWEEN 1 AND 120),
  first_billing_month TEXT NOT NULL CHECK (first_billing_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'partially_cancelled', 'cancelled')),
  notes TEXT NULL CHECK (notes IS NULL OR char_length(notes) <= 1000),
  idempotency_key TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_finance_card_purchases_idempotency
  ON public.finance_card_purchases (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_finance_card_purchases_user_card
  ON public.finance_card_purchases (user_id, card_id, purchase_date DESC);

CREATE TRIGGER set_finance_card_purchases_updated_at
  BEFORE UPDATE ON public.finance_card_purchases
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.finance_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  card_id UUID NOT NULL REFERENCES public.finance_credit_cards (id) ON DELETE CASCADE,
  billing_month TEXT NOT NULL CHECK (billing_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  closing_date DATE NOT NULL,
  due_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT finance_invoices_card_month_unique UNIQUE (card_id, billing_month)
);

CREATE INDEX IF NOT EXISTS idx_finance_invoices_user_month
  ON public.finance_invoices (user_id, billing_month, due_date);

CREATE TRIGGER set_finance_invoices_updated_at
  BEFORE UPDATE ON public.finance_invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.finance_installments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  purchase_id UUID NOT NULL REFERENCES public.finance_card_purchases (id) ON DELETE CASCADE,
  card_id UUID NOT NULL REFERENCES public.finance_credit_cards (id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES public.finance_invoices (id) ON DELETE RESTRICT,
  category_id UUID NOT NULL REFERENCES public.finance_categories (id) ON DELETE RESTRICT,
  installment_number INTEGER NOT NULL CHECK (installment_number >= 1),
  installment_total INTEGER NOT NULL CHECK (installment_total >= 1 AND installment_number <= installment_total),
  billing_month TEXT NOT NULL CHECK (billing_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  due_date DATE NOT NULL,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  paid_amount_cents BIGINT NOT NULL DEFAULT 0
    CHECK (paid_amount_cents >= 0 AND paid_amount_cents <= amount_cents),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'settled', 'cancelled')),
  settled_at TIMESTAMPTZ NULL,
  notes TEXT NULL CHECK (notes IS NULL OR char_length(notes) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT finance_installments_purchase_number_unique UNIQUE (purchase_id, installment_number),
  CONSTRAINT finance_installments_settled_paid_check CHECK (
    status <> 'settled' OR paid_amount_cents = amount_cents
  )
);

CREATE INDEX IF NOT EXISTS idx_finance_installments_user_month_status
  ON public.finance_installments (user_id, billing_month, status);

CREATE INDEX IF NOT EXISTS idx_finance_installments_invoice_status
  ON public.finance_installments (invoice_id, status, due_date, installment_number);

CREATE TRIGGER set_finance_installments_updated_at
  BEFORE UPDATE ON public.finance_installments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 6. Transactions Ledger (Standard, Recurring Occurrences, Transfers, Refunds, Card Charges)
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.finance_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'standard'
    CHECK (kind IN ('standard', 'recurring_occurrence', 'transfer', 'refund', 'card_charge')),
  nature TEXT NOT NULL CHECK (nature IN ('income', 'expense')),
  description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 1 AND 200),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  expected_amount_cents BIGINT NULL CHECK (expected_amount_cents IS NULL OR expected_amount_cents > 0),
  category_id UUID NULL REFERENCES public.finance_categories (id) ON DELETE RESTRICT,
  account_id UUID NOT NULL REFERENCES public.finance_accounts (id) ON DELETE RESTRICT,
  competence_month TEXT NOT NULL CHECK (competence_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  transaction_date DATE NOT NULL,
  due_date DATE NULL,
  settlement_date DATE NULL,
  settled_at TIMESTAMPTZ NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'settled', 'cancelled')),
  payment_method TEXT NOT NULL
    CHECK (payment_method IN ('pix', 'debit', 'cash', 'benefit', 'bank_transfer', 'boleto', 'other')),
  recurring_rule_id UUID NULL REFERENCES public.finance_recurring_rules (id) ON DELETE SET NULL,
  recurring_period_key TEXT NULL,
  is_overridden BOOLEAN NOT NULL DEFAULT FALSE,
  transfer_group_id UUID NULL,
  related_transaction_id UUID NULL REFERENCES public.finance_transactions (id) ON DELETE SET NULL,
  related_purchase_id UUID NULL REFERENCES public.finance_card_purchases (id) ON DELETE SET NULL,
  cancelled_at TIMESTAMPTZ NULL,
  cancellation_reason TEXT NULL CHECK (cancellation_reason IS NULL OR char_length(cancellation_reason) <= 500),
  notes TEXT NULL CHECK (notes IS NULL OR char_length(notes) <= 1000),
  idempotency_key TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT finance_transactions_category_required CHECK (kind = 'transfer' OR category_id IS NOT NULL),
  CONSTRAINT finance_transactions_settled_date_required CHECK (
    status <> 'settled' OR settlement_date IS NOT NULL
  ),
  CONSTRAINT finance_transactions_transfer_has_group CHECK (
    kind <> 'transfer' OR transfer_group_id IS NOT NULL
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_finance_transactions_recurring_unique
  ON public.finance_transactions (recurring_rule_id, recurring_period_key);

CREATE UNIQUE INDEX IF NOT EXISTS idx_finance_transactions_idempotency
  ON public.finance_transactions (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_finance_transactions_user_month_status
  ON public.finance_transactions (user_id, competence_month, status, nature);

CREATE INDEX IF NOT EXISTS idx_finance_transactions_user_settlement
  ON public.finance_transactions (user_id, settlement_date, status);

CREATE INDEX IF NOT EXISTS idx_finance_transactions_user_account
  ON public.finance_transactions (user_id, account_id, status);

CREATE INDEX IF NOT EXISTS idx_finance_transactions_transfer_group
  ON public.finance_transactions (user_id, transfer_group_id)
  WHERE transfer_group_id IS NOT NULL;

CREATE TRIGGER set_finance_transactions_updated_at
  BEFORE UPDATE ON public.finance_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 7. Invoice Payments & Installment Allocations
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.finance_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES public.finance_invoices (id) ON DELETE RESTRICT,
  card_id UUID NOT NULL REFERENCES public.finance_credit_cards (id) ON DELETE RESTRICT,
  account_id UUID NOT NULL REFERENCES public.finance_accounts (id) ON DELETE RESTRICT,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  payment_date DATE NOT NULL,
  allocation_mode TEXT NOT NULL CHECK (allocation_mode IN ('full', 'fifo', 'explicit')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'reversed')),
  reversed_at TIMESTAMPTZ NULL,
  reversal_reason TEXT NULL CHECK (reversal_reason IS NULL OR char_length(reversal_reason) <= 500),
  notes TEXT NULL CHECK (notes IS NULL OR char_length(notes) <= 1000),
  idempotency_key TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_finance_payments_idempotency
  ON public.finance_payments (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_finance_payments_user_date
  ON public.finance_payments (user_id, payment_date, status);

CREATE INDEX IF NOT EXISTS idx_finance_payments_invoice
  ON public.finance_payments (invoice_id, status);

CREATE TRIGGER set_finance_payments_updated_at
  BEFORE UPDATE ON public.finance_payments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.finance_payment_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  payment_id UUID NOT NULL REFERENCES public.finance_payments (id) ON DELETE CASCADE,
  installment_id UUID NOT NULL REFERENCES public.finance_installments (id) ON DELETE RESTRICT,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  is_reversed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT finance_payment_allocations_unique UNIQUE (payment_id, installment_id)
);

CREATE INDEX IF NOT EXISTS idx_finance_payment_allocations_installment
  ON public.finance_payment_allocations (user_id, installment_id, is_reversed);

-- ------------------------------------------------------------------------------
-- 8. Percentage Budgets, Groups, Category Links, Goals & Contributions
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.finance_budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  month_key TEXT NOT NULL CHECK (month_key ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  base_mode TEXT NOT NULL DEFAULT 'planned_free_income'
    CHECK (base_mode IN ('planned_free_income', 'received_free_income', 'manual')),
  manual_base_cents BIGINT NULL CHECK (manual_base_cents IS NULL OR manual_base_cents >= 0),
  snapshot_base_cents BIGINT NULL CHECK (snapshot_base_cents IS NULL OR snapshot_base_cents >= 0),
  closed_at TIMESTAMPTZ NULL,
  notes TEXT NULL CHECK (notes IS NULL OR char_length(notes) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT finance_budgets_user_month_unique UNIQUE (user_id, month_key),
  CONSTRAINT finance_budgets_manual_base_required CHECK (
    base_mode <> 'manual' OR manual_base_cents IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS idx_finance_budgets_user_month
  ON public.finance_budgets (user_id, month_key DESC);

CREATE TRIGGER set_finance_budgets_updated_at
  BEFORE UPDATE ON public.finance_budgets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.finance_budget_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id UUID NOT NULL REFERENCES public.finance_budgets (id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  percentage_bps INTEGER NOT NULL CHECK (percentage_bps BETWEEN 1 AND 10000),
  group_type TEXT NOT NULL CHECK (group_type IN ('expense_limit', 'allocation')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT finance_budget_groups_budget_name_unique UNIQUE (budget_id, name)
);

CREATE INDEX IF NOT EXISTS idx_finance_budget_groups_budget
  ON public.finance_budget_groups (user_id, budget_id, sort_order);

CREATE TRIGGER set_finance_budget_groups_updated_at
  BEFORE UPDATE ON public.finance_budget_groups
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.finance_budget_category_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id UUID NOT NULL REFERENCES public.finance_budgets (id) ON DELETE CASCADE,
  budget_group_id UUID NOT NULL REFERENCES public.finance_budget_groups (id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.finance_categories (id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT finance_budget_category_links_unique_cat UNIQUE (budget_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_finance_budget_category_links_group
  ON public.finance_budget_category_links (user_id, budget_group_id);

CREATE TABLE IF NOT EXISTS public.finance_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  month_key TEXT NOT NULL CHECK (month_key ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 140),
  goal_type TEXT NOT NULL CHECK (goal_type IN ('save_or_invest', 'spending_limit')),
  target_amount_cents BIGINT NOT NULL CHECK (target_amount_cents > 0),
  tracking_mode TEXT NOT NULL DEFAULT 'linked' CHECK (tracking_mode IN ('linked', 'manual')),
  category_id UUID NULL REFERENCES public.finance_categories (id) ON DELETE SET NULL,
  budget_group_id UUID NULL REFERENCES public.finance_budget_groups (id) ON DELETE SET NULL,
  manual_progress_cents BIGINT NOT NULL DEFAULT 0 CHECK (manual_progress_cents >= 0),
  notes TEXT NULL CHECK (notes IS NULL OR char_length(notes) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_finance_goals_user_month
  ON public.finance_goals (user_id, month_key DESC);

CREATE TRIGGER set_finance_goals_updated_at
  BEFORE UPDATE ON public.finance_goals
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.finance_contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.finance_accounts (id) ON DELETE RESTRICT,
  budget_group_id UUID NULL REFERENCES public.finance_budget_groups (id) ON DELETE SET NULL,
  goal_id UUID NULL REFERENCES public.finance_goals (id) ON DELETE SET NULL,
  competence_month TEXT NOT NULL CHECK (competence_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  contribution_date DATE NOT NULL,
  direction TEXT NOT NULL DEFAULT 'contribution'
    CHECK (direction IN ('contribution', 'withdrawal')),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  status TEXT NOT NULL DEFAULT 'settled' CHECK (status IN ('settled', 'cancelled')),
  description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 1 AND 200),
  related_contribution_id UUID NULL REFERENCES public.finance_contributions (id) ON DELETE SET NULL,
  notes TEXT NULL CHECK (notes IS NULL OR char_length(notes) <= 1000),
  idempotency_key TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_finance_contributions_idempotency
  ON public.finance_contributions (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_finance_contributions_user_month
  ON public.finance_contributions (user_id, competence_month, status);

CREATE INDEX IF NOT EXISTS idx_finance_contributions_user_date
  ON public.finance_contributions (user_id, contribution_date, status);

CREATE TRIGGER set_finance_contributions_updated_at
  BEFORE UPDATE ON public.finance_contributions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 9. Cross-Entity Integrity Triggers
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.validate_finance_transaction_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_account_owner UUID;
  v_cat_owner UUID;
  v_cat_nature TEXT;
BEGIN
  SELECT user_id INTO v_account_owner
  FROM public.finance_accounts
  WHERE id = NEW.account_id;

  IF v_account_owner IS NULL OR v_account_owner <> NEW.user_id THEN
    RAISE EXCEPTION 'Invalid finance account ownership';
  END IF;

  IF NEW.category_id IS NOT NULL THEN
    SELECT user_id, nature INTO v_cat_owner, v_cat_nature
    FROM public.finance_categories
    WHERE id = NEW.category_id;

    IF v_cat_owner IS NULL OR v_cat_owner <> NEW.user_id THEN
      RAISE EXCEPTION 'Invalid finance category ownership';
    END IF;

    IF v_cat_nature <> NEW.nature THEN
      RAISE EXCEPTION 'Category nature (%) does not match transaction nature (%)', v_cat_nature, NEW.nature;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_finance_transaction_integrity ON public.finance_transactions;
CREATE TRIGGER trg_validate_finance_transaction_integrity
  BEFORE INSERT OR UPDATE ON public.finance_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_finance_transaction_integrity();

CREATE OR REPLACE FUNCTION public.validate_finance_recurring_rule_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_account_owner UUID;
  v_cat_owner UUID;
  v_cat_nature TEXT;
BEGIN
  SELECT user_id INTO v_account_owner
  FROM public.finance_accounts
  WHERE id = NEW.account_id;

  IF v_account_owner IS NULL OR v_account_owner <> NEW.user_id THEN
    RAISE EXCEPTION 'Invalid recurring rule account ownership';
  END IF;

  SELECT user_id, nature INTO v_cat_owner, v_cat_nature
  FROM public.finance_categories
  WHERE id = NEW.category_id;

  IF v_cat_owner IS NULL OR v_cat_owner <> NEW.user_id THEN
    RAISE EXCEPTION 'Invalid recurring rule category ownership';
  END IF;

  IF v_cat_nature <> NEW.nature THEN
    RAISE EXCEPTION 'Category nature (%) does not match recurring rule nature (%)', v_cat_nature, NEW.nature;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_finance_recurring_rule_integrity ON public.finance_recurring_rules;
CREATE TRIGGER trg_validate_finance_recurring_rule_integrity
  BEFORE INSERT OR UPDATE ON public.finance_recurring_rules
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_finance_recurring_rule_integrity();

CREATE OR REPLACE FUNCTION public.validate_finance_card_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_account_owner UUID;
  v_fund_type TEXT;
BEGIN
  SELECT user_id, fund_type INTO v_account_owner, v_fund_type
  FROM public.finance_accounts
  WHERE id = NEW.payment_account_id;

  IF v_account_owner IS NULL OR v_account_owner <> NEW.user_id THEN
    RAISE EXCEPTION 'Invalid card payment account ownership';
  END IF;

  IF v_fund_type <> 'free' THEN
    RAISE EXCEPTION 'Credit card invoice payment account must be a free-funds account';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_finance_card_integrity ON public.finance_credit_cards;
CREATE TRIGGER trg_validate_finance_card_integrity
  BEFORE INSERT OR UPDATE ON public.finance_credit_cards
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_finance_card_integrity();

CREATE OR REPLACE FUNCTION public.validate_finance_contribution_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_account_owner UUID;
  v_fund_type TEXT;
  v_group_owner UUID;
  v_group_type TEXT;
  v_goal_owner UUID;
  v_goal_type TEXT;
BEGIN
  SELECT user_id, fund_type INTO v_account_owner, v_fund_type
  FROM public.finance_accounts
  WHERE id = NEW.account_id;

  IF v_account_owner IS NULL OR v_account_owner <> NEW.user_id THEN
    RAISE EXCEPTION 'Invalid contribution account ownership';
  END IF;

  IF v_fund_type <> 'free' THEN
    RAISE EXCEPTION 'Contributions and reserves must use a free-funds account';
  END IF;

  IF NEW.budget_group_id IS NOT NULL THEN
    SELECT user_id, group_type INTO v_group_owner, v_group_type
    FROM public.finance_budget_groups
    WHERE id = NEW.budget_group_id;

    IF v_group_owner IS NULL OR v_group_owner <> NEW.user_id THEN
      RAISE EXCEPTION 'Invalid contribution budget group ownership';
    END IF;

    IF v_group_type <> 'allocation' THEN
      RAISE EXCEPTION 'Contributions can only link to allocation/reserve budget slices';
    END IF;
  END IF;

  IF NEW.goal_id IS NOT NULL THEN
    SELECT user_id, goal_type INTO v_goal_owner, v_goal_type
    FROM public.finance_goals
    WHERE id = NEW.goal_id;

    IF v_goal_owner IS NULL OR v_goal_owner <> NEW.user_id THEN
      RAISE EXCEPTION 'Invalid contribution goal ownership';
    END IF;

    IF v_goal_type <> 'save_or_invest' THEN
      RAISE EXCEPTION 'Contributions can only link to save_or_invest goals';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_finance_contribution_integrity ON public.finance_contributions;
CREATE TRIGGER trg_validate_finance_contribution_integrity
  BEFORE INSERT OR UPDATE ON public.finance_contributions
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_finance_contribution_integrity();

CREATE OR REPLACE FUNCTION public.validate_finance_budget_percentage_total()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_total_bps INTEGER;
BEGIN
  SELECT COALESCE(SUM(percentage_bps), 0) INTO v_total_bps
  FROM public.finance_budget_groups
  WHERE budget_id = NEW.budget_id;

  IF v_total_bps > 10000 THEN
    RAISE EXCEPTION 'Total budget allocation percentage (% bps) cannot exceed 10000 bps (100%%)', v_total_bps;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_finance_budget_percentage_total ON public.finance_budget_groups;
CREATE CONSTRAINT TRIGGER trg_validate_finance_budget_percentage_total
  AFTER INSERT OR UPDATE ON public.finance_budget_groups
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_finance_budget_percentage_total();

CREATE OR REPLACE FUNCTION public.validate_finance_budget_category_link_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_group_budget_id UUID;
  v_group_owner UUID;
  v_group_type TEXT;
  v_cat_owner UUID;
  v_cat_nature TEXT;
BEGIN
  SELECT budget_id, user_id, group_type
  INTO v_group_budget_id, v_group_owner, v_group_type
  FROM public.finance_budget_groups
  WHERE id = NEW.budget_group_id;

  IF v_group_owner IS NULL OR v_group_owner <> NEW.user_id OR v_group_budget_id <> NEW.budget_id THEN
    RAISE EXCEPTION 'Budget category link group mismatch';
  END IF;

  IF v_group_type <> 'expense_limit' THEN
    RAISE EXCEPTION 'Only expense_limit budget slices can link expense categories';
  END IF;

  SELECT user_id, nature INTO v_cat_owner, v_cat_nature
  FROM public.finance_categories
  WHERE id = NEW.category_id;

  IF v_cat_owner IS NULL OR v_cat_owner <> NEW.user_id THEN
    RAISE EXCEPTION 'Invalid category ownership for budget link';
  END IF;

  IF v_cat_nature <> 'expense' THEN
    RAISE EXCEPTION 'Only expense categories can be linked to budget groups';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_finance_budget_category_link_integrity ON public.finance_budget_category_links;
CREATE TRIGGER trg_validate_finance_budget_category_link_integrity
  BEFORE INSERT OR UPDATE ON public.finance_budget_category_links
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_finance_budget_category_link_integrity();
