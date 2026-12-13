-- ==============================================================================
-- Knowledge Hub — 0002_rls_policies.sql
-- Strict Row Level Security isolating every user's personal data.
-- ==============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.decks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flashcards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flashcard_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flashcard_scheduling ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_occurrences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notebooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY profiles_insert_own ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Decks
CREATE POLICY decks_select_own ON public.decks
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY decks_insert_own ON public.decks
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY decks_update_own ON public.decks
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY decks_delete_own ON public.decks
  FOR DELETE USING (auth.uid() = user_id);

-- Categories
CREATE POLICY categories_select_own ON public.categories
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY categories_insert_own ON public.categories
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY categories_update_own ON public.categories
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY categories_delete_own ON public.categories
  FOR DELETE USING (auth.uid() = user_id);

-- Flashcards (also verify target deck belongs to user)
CREATE POLICY flashcards_select_own ON public.flashcards
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY flashcards_insert_own ON public.flashcards
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.decks d
      WHERE d.id = deck_id AND d.user_id = auth.uid()
    )
  );
CREATE POLICY flashcards_update_own ON public.flashcards
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.decks d
      WHERE d.id = deck_id AND d.user_id = auth.uid()
    )
  );
CREATE POLICY flashcards_delete_own ON public.flashcards
  FOR DELETE USING (auth.uid() = user_id);

-- Flashcard Categories (verify both flashcard & category belong to user)
CREATE POLICY flashcard_categories_select_own ON public.flashcard_categories
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY flashcard_categories_insert_own ON public.flashcard_categories
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.flashcards f
      WHERE f.id = flashcard_id AND f.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.categories c
      WHERE c.id = category_id AND c.user_id = auth.uid()
    )
  );
CREATE POLICY flashcard_categories_delete_own ON public.flashcard_categories
  FOR DELETE USING (auth.uid() = user_id);

-- Flashcard Scheduling
CREATE POLICY flashcard_scheduling_select_own ON public.flashcard_scheduling
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY flashcard_scheduling_insert_own ON public.flashcard_scheduling
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY flashcard_scheduling_update_own ON public.flashcard_scheduling
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY flashcard_scheduling_delete_own ON public.flashcard_scheduling
  FOR DELETE USING (auth.uid() = user_id);

-- Review Logs
CREATE POLICY review_logs_select_own ON public.review_logs
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY review_logs_insert_own ON public.review_logs
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Tasks
CREATE POLICY tasks_select_own ON public.tasks
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY tasks_insert_own ON public.tasks
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY tasks_update_own ON public.tasks
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY tasks_delete_own ON public.tasks
  FOR DELETE USING (auth.uid() = user_id);

-- Task Occurrences (verify task belongs to user)
CREATE POLICY task_occurrences_select_own ON public.task_occurrences
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY task_occurrences_insert_own ON public.task_occurrences
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = task_id AND t.user_id = auth.uid()
    )
  );
CREATE POLICY task_occurrences_update_own ON public.task_occurrences
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = task_id AND t.user_id = auth.uid()
    )
  );
CREATE POLICY task_occurrences_delete_own ON public.task_occurrences
  FOR DELETE USING (auth.uid() = user_id);

-- Monthly Goals
CREATE POLICY monthly_goals_select_own ON public.monthly_goals
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY monthly_goals_insert_own ON public.monthly_goals
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY monthly_goals_update_own ON public.monthly_goals
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY monthly_goals_delete_own ON public.monthly_goals
  FOR DELETE USING (auth.uid() = user_id);

-- Notebooks
CREATE POLICY notebooks_select_own ON public.notebooks
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY notebooks_insert_own ON public.notebooks
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY notebooks_update_own ON public.notebooks
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY notebooks_delete_own ON public.notebooks
  FOR DELETE USING (auth.uid() = user_id);

-- Notes (verify notebook belongs to user)
CREATE POLICY notes_select_own ON public.notes
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY notes_insert_own ON public.notes
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.notebooks n
      WHERE n.id = notebook_id AND n.user_id = auth.uid()
    )
  );
CREATE POLICY notes_update_own ON public.notes
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.notebooks n
      WHERE n.id = notebook_id AND n.user_id = auth.uid()
    )
  );
CREATE POLICY notes_delete_own ON public.notes
  FOR DELETE USING (auth.uid() = user_id);
