-- ==============================================================================
-- Knowledge Hub — 0001_initial_schema.sql
-- Core relational PostgreSQL schema for flashcards (FSRS), tasks & recurrence,
-- study goals, notebooks & rich-text notes, and user profiles.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- Shared Trigger Functions
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ------------------------------------------------------------------------------
-- 1. Profiles
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  full_name TEXT,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, timezone)
  VALUES (
    NEW.id,
    NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), ''),
    COALESCE(NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data ->> 'timezone', '')), ''), 'UTC')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ------------------------------------------------------------------------------
-- 2. Decks & Categories
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.decks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT decks_user_name_unique UNIQUE (user_id, name)
);

CREATE INDEX IF NOT EXISTS idx_decks_user_id ON public.decks (user_id);

CREATE TRIGGER set_decks_updated_at
  BEFORE UPDATE ON public.decks
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT categories_user_name_unique UNIQUE (user_id, name)
);

CREATE INDEX IF NOT EXISTS idx_categories_user_id ON public.categories (user_id);

CREATE TRIGGER set_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 3. Flashcards & Flashcard Categories
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.flashcards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  deck_id UUID NOT NULL REFERENCES public.decks (id) ON DELETE CASCADE,
  card_type TEXT NOT NULL CHECK (card_type IN ('basic', 'qa', 'fill_in_blank')),
  front_content JSONB NOT NULL DEFAULT '[]'::jsonb,
  front_plain TEXT NOT NULL CHECK (char_length(trim(front_plain)) >= 1),
  back_content JSONB NOT NULL DEFAULT '[]'::jsonb,
  back_plain TEXT NOT NULL CHECK (char_length(trim(back_plain)) >= 1),
  type_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  audio_storage_path TEXT,
  audio_text_hash TEXT,
  audio_status TEXT NOT NULL DEFAULT 'idle'
    CHECK (audio_status IN ('idle', 'generating', 'ready', 'failed', 'unconfigured')),
  audio_error TEXT,
  audio_provider TEXT,
  audio_generated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_flashcards_user_deck ON public.flashcards (user_id, deck_id);
CREATE INDEX IF NOT EXISTS idx_flashcards_user_type ON public.flashcards (user_id, card_type);
CREATE INDEX IF NOT EXISTS idx_flashcards_search ON public.flashcards
  USING GIN (to_tsvector('simple', coalesce(front_plain, '') || ' ' || coalesce(back_plain, '')));

CREATE TRIGGER set_flashcards_updated_at
  BEFORE UPDATE ON public.flashcards
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.flashcard_categories (
  flashcard_id UUID NOT NULL REFERENCES public.flashcards (id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.categories (id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (flashcard_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_flashcard_categories_user_cat
  ON public.flashcard_categories (user_id, category_id);

-- ------------------------------------------------------------------------------
-- 4. Flashcard Scheduling (FSRS State) & Review Logs
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.flashcard_scheduling (
  flashcard_id UUID PRIMARY KEY REFERENCES public.flashcards (id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'new'
    CHECK (state IN ('new', 'learning', 'review', 'relearning')),
  due TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  stability DOUBLE PRECISION NOT NULL DEFAULT 0,
  difficulty DOUBLE PRECISION NOT NULL DEFAULT 0,
  elapsed_days INTEGER NOT NULL DEFAULT 0 CHECK (elapsed_days >= 0),
  scheduled_days INTEGER NOT NULL DEFAULT 0 CHECK (scheduled_days >= 0),
  learning_steps INTEGER NOT NULL DEFAULT 0 CHECK (learning_steps >= 0),
  reps INTEGER NOT NULL DEFAULT 0 CHECK (reps >= 0),
  lapses INTEGER NOT NULL DEFAULT 0 CHECK (lapses >= 0),
  last_review TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_flashcard_scheduling_user_due
  ON public.flashcard_scheduling (user_id, state, due);

CREATE TRIGGER set_flashcard_scheduling_updated_at
  BEFORE UPDATE ON public.flashcard_scheduling
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.init_flashcard_scheduling()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.flashcard_scheduling (flashcard_id, user_id, state, due)
  VALUES (NEW.id, NEW.user_id, 'new', NOW())
  ON CONFLICT (flashcard_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_flashcard_created_init_scheduling ON public.flashcards;
CREATE TRIGGER on_flashcard_created_init_scheduling
  AFTER INSERT ON public.flashcards
  FOR EACH ROW
  EXECUTE FUNCTION public.init_flashcard_scheduling();

CREATE TABLE IF NOT EXISTS public.review_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  flashcard_id UUID REFERENCES public.flashcards (id) ON DELETE SET NULL,
  deck_id UUID REFERENCES public.decks (id) ON DELETE SET NULL,
  rating TEXT NOT NULL CHECK (rating IN ('again', 'hard', 'good', 'easy')),
  state_before TEXT NOT NULL CHECK (state_before IN ('new', 'learning', 'review', 'relearning')),
  state_after TEXT NOT NULL CHECK (state_after IN ('new', 'learning', 'review', 'relearning')),
  stability_before DOUBLE PRECISION NOT NULL DEFAULT 0,
  stability_after DOUBLE PRECISION NOT NULL DEFAULT 0,
  difficulty_before DOUBLE PRECISION NOT NULL DEFAULT 0,
  difficulty_after DOUBLE PRECISION NOT NULL DEFAULT 0,
  elapsed_days INTEGER NOT NULL DEFAULT 0,
  scheduled_days INTEGER NOT NULL DEFAULT 0,
  due_before TIMESTAMPTZ NOT NULL,
  due_after TIMESTAMPTZ NOT NULL,
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  study_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_review_logs_user_study_date
  ON public.review_logs (user_id, study_date DESC);
CREATE INDEX IF NOT EXISTS idx_review_logs_flashcard_id
  ON public.review_logs (flashcard_id, reviewed_at DESC);

-- ------------------------------------------------------------------------------
-- 5. Tasks & Task Occurrences
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 200),
  notes TEXT,
  recurrence_type TEXT NOT NULL DEFAULT 'none'
    CHECK (recurrence_type IN ('none', 'daily', 'weekly', 'monthly', 'yearly', 'custom')),
  recurrence_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  start_date DATE NOT NULL,
  end_date DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT tasks_valid_date_range CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_tasks_user_active ON public.tasks (user_id, is_active, start_date);

CREATE TRIGGER set_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.task_occurrences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  task_id UUID NOT NULL REFERENCES public.tasks (id) ON DELETE CASCADE,
  occurrence_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT task_occurrences_unique_date UNIQUE (task_id, occurrence_date)
);

CREATE INDEX IF NOT EXISTS idx_task_occurrences_user_date
  ON public.task_occurrences (user_id, occurrence_date, status);

CREATE TRIGGER set_task_occurrences_updated_at
  BEFORE UPDATE ON public.task_occurrences
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 6. Monthly Goals
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.monthly_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  year INTEGER NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  target_days INTEGER NOT NULL CHECK (target_days BETWEEN 1 AND 31),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT monthly_goals_user_year_month_unique UNIQUE (user_id, year, month)
);

CREATE INDEX IF NOT EXISTS idx_monthly_goals_user_ym
  ON public.monthly_goals (user_id, year DESC, month DESC);

CREATE OR REPLACE FUNCTION public.validate_monthly_goal_target_days()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  max_days INTEGER;
BEGIN
  max_days := EXTRACT(
    DAY FROM (
      (make_date(NEW.year, NEW.month, 1) + INTERVAL '1 month - 1 day')::date
    )
  )::integer;

  IF NEW.target_days < 1 OR NEW.target_days > max_days THEN
    RAISE EXCEPTION 'target_days (%) must be between 1 and % for %-%',
      NEW.target_days, max_days, NEW.year, NEW.month;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_monthly_goal_days
  BEFORE INSERT OR UPDATE ON public.monthly_goals
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_monthly_goal_target_days();

CREATE TRIGGER set_monthly_goals_updated_at
  BEFORE UPDATE ON public.monthly_goals
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 7. Notebooks & Notes
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.notebooks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT notebooks_user_name_unique UNIQUE (user_id, name)
);

CREATE INDEX IF NOT EXISTS idx_notebooks_user_id ON public.notebooks (user_id);

CREATE TRIGGER set_notebooks_updated_at
  BEFORE UPDATE ON public.notebooks
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  notebook_id UUID NOT NULL REFERENCES public.notebooks (id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Untitled' CHECK (char_length(trim(title)) BETWEEN 1 AND 240),
  content JSONB NOT NULL DEFAULT '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  plain_text TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notes_user_notebook ON public.notes (user_id, notebook_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_notes_search ON public.notes
  USING GIN (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(plain_text, '')));

CREATE TRIGGER set_notes_updated_at
  BEFORE UPDATE ON public.notes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();
