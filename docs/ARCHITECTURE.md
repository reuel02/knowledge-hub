# Knowledge Hub — Technical Architecture

This document explains the architectural structure, business rules, and design decisions behind **Knowledge Hub**.

---

## 1. Domain-Oriented Architecture

```text
src/
  app/
    (auth)/                 # Public authentication screens & PKCE callback
    (dashboard)/            # Authenticated modular workspace shell
      dashboard/            # Studies control center
      studies/              # Namespace redirect -> /dashboard
      flashcards/           # Decks, categories, card library & FSRS review session
      tasks/                # One-off and recurring study tasks
      calendar/             # Monthly study calendar & day activity details
      notes/                # Notebooks & TipTap rich-text editor
      goals/                # Monthly study-day goals & streak overview
      ai/                   # Gemini AI learning assistant, usage & settings (Studies only)
      finance/              # Personal Finance overview, transactions, recurring, cards, budget, categories
    api/                    # Authenticated Route Handlers (all verified via getClaims()/getUser())
  components/
    layout/                 # AppShell, ModuleSwitcher, BrandMark, PageHeader, TimezoneSync
    shared/                 # AuthForm, AudioPlayerButton
    ui/                     # Monochrome UI primitives (Button, Input, Modal, ConfirmDialog, etc.)
  features/                 # Domain modules isolating business logic, validation, services, and UI
    dashboard/
    flashcards/
    tasks/
    calendar/
    notes/
    goals/
    ai/
    finance/                # Pure domain engine + services + workspace UIs
  lib/
    modules/                # Typed module registry (Studies, Finance) & route resolution
    supabase/               # SSR/browser/proxy Supabase clients + env detection
    scheduler/              # ts-fsrs v6 wrapper and interval preview formatting
    audio/                  # Provider-agnostic TTS adapters, SHA-256 hashing, Storage sync
    recurrence/             # Deterministic date-range recurrence engine
    metrics/                # Centralized study-day attribution, streak, and goal progress engine
  types/                    # Strict database row and domain aggregate TypeScript types
  utils/                    # Pure calendar date/timezone helpers & Tailwind class merge
supabase/
  migrations/               # Versioned PostgreSQL schema, RLS, and RPCs (0001–0007)
```

### Architectural Boundaries

- **Module isolation (`docs/architecture/modules.md`)**: `src/lib/modules/registry.ts` defines independent life areas (`studies` and `finance`), keeping navigation, dashboards, routes, and business metrics strictly separated while sharing only authentication, UI primitives, shell, and Supabase helpers.
- **No business logic in UI components**: Spaced repetition (`src/lib/scheduler/fsrs.ts`), recurrence expansion (`src/lib/recurrence/engine.ts`), study-day/streak attribution (`src/lib/metrics/study-activity.ts`), and Finance accounting/card/budget math (`src/features/finance/domain/`) are pure, unit-tested domain modules.
- **No scattered database calls**: Every Supabase query lives inside `src/features/<domain>/services/` or `src/lib/metrics/queries.ts`.
- **Single source of truth for metrics**: Studies computes studied days from real `task_occurrences` and `review_logs`; Finance computes Accrual vs. Cash, account balances, invoices, and budgets directly from integer-cent rows (documented in `docs/finance/`).

---

## 2. Database Schema & Security Model

### Core Entities (`supabase/migrations/0001_initial_schema.sql`)

| Table | Responsibility |
| --- | --- |
| `profiles` | User profile & preferred IANA `timezone` (auto-created via trigger on `auth.users`). |
| `decks` | Study card collections (`UNIQUE(user_id, name)`). |
| `categories` | Cross-deck content tags (`UNIQUE(user_id, name)`). |
| `flashcards` | Card type (`basic`, `qa`, `fill_in_blank`), structured rich-text JSON (`front_content`, `back_content`), plain-text mirrors, `type_data` (blank offsets), and audio metadata/status. |
| `flashcard_categories` | Many-to-many join between flashcards and categories. |
| `flashcard_scheduling` | 1:1 FSRS scheduling state (`state`, `due`, `stability`, `difficulty`, `elapsed_days`, `scheduled_days`, `learning_steps`, `reps`, `lapses`, `last_review`). Auto-initialized to `'new'` via DB trigger. |
| `review_logs` | Immutable per-review audit log storing pre/post FSRS metrics and local `study_date` (`DATE`). Uses `ON DELETE SET NULL` on `flashcard_id` / `deck_id` so study-day history remains accurate even if a card or deck is later deleted. |
| `tasks` | Task definitions (`none`, `daily`, `weekly`, `monthly`, `yearly`, `custom`), `recurrence_config` JSONB, `start_date`, optional `end_date`, and `is_active`. |
| `task_occurrences` | Materialized per-date completion state (`UNIQUE(task_id, occurrence_date)`). |
| `monthly_goals` | Monthly study-day targets (`UNIQUE(user_id, year, month)`), enforced via trigger to stay within `1..actual_days_in_month`. |
| `notebooks` | Note groupings (`UNIQUE(user_id, name)`). |
| `notes` | Structured TipTap JSON document (`content`), extracted `plain_text`, and GIN search index. |

### Access Isolation (`0002_rls_policies.sql` & `0003_storage_buckets.sql`)

- Next.js 16 `src/proxy.ts` refreshes auth cookies and protects authenticated pages.
- Every API route calls `requireApiAuth()` which verifies the session with `supabase.auth.getUser()` (never trusting unverified cookies or client-supplied user IDs).
- PostgreSQL RLS policies enforce `auth.uid() = user_id` on every table plus cross-table ownership checks on foreign-key inserts/updates.
- Audio files live in a private `flashcard-audio` bucket scoped to `{user_id}/{flashcard_id}/{hash}.mp3` and are played via time-limited signed URLs.

---

## 3. Spaced Repetition (FSRS)

Implemented in `src/lib/scheduler/fsrs.ts` using `ts-fsrs` v6:

- **States**: `new` → `learning` → `review` ↔ `relearning`.
- **Ratings**: `again` (1), `hard` (2), `good` (3), `easy` (4).
- Before revealing/answering, `previewReviewIntervals()` projects the next due timestamp and human-readable interval label (`< 1m`, `10m`, `6h`, `4d`, `1.5mo`, `1.1y`) for each rating button.
- On rating submission (`POST /api/flashcards/[id]/review`), `scheduleCardReview()` computes the updated FSRS state, updates `flashcard_scheduling`, and inserts a `review_logs` row stamped with `study_date` in the user's local timezone.
- All three card types (`basic`, `qa`, `fill_in_blank`) share this single FSRS scheduling engine. For `qa` and `fill_in_blank`, normalized comparison (`compareTypedAnswer()`) provides visual guidance without blocking manual self-assessment when wording is semantically equivalent.

---

## 4. Task Recurrence & Occurrence Control

Implemented in `src/lib/recurrence/engine.ts`:

- **Separation of Definition vs. Occurrence**: `tasks` stores only the schedule rule; `task_occurrences` stores individual completed/reverted dates (`UNIQUE(task_id, occurrence_date)`).
- **Bounded On-Demand Expansion**: `expandTaskOccurrences(tasks, persistedOccurrences, rangeStart, rangeEnd)` generates occurrences strictly for the queried calendar window (e.g., today, next 7 days, or a calendar month)—never inserting unbounded future database rows.
- **Clamping & Edge Cases**: Monthly `31st` clamps to `28/29` in February or `30` in 30-day months; yearly `Feb 29` clamps to `Feb 28` in non-leap years. Weekly/custom rules anchor to the Sunday of `start_date`'s week so multi-weekday schedules (`Mon–Fri`, `Mon & Wed`) behave consistently regardless of the initial weekday.
- **History Preservation**: Completed rows in `task_occurrences` remain preserved even if a recurring task is later paused or edited.

---

## 5. Timezone Handling, Study Days, Goals & Streaks

- **Local Calendar Dates (`src/utils/dates.ts`)**: `TimezoneSync` detects the user's browser IANA timezone (`Intl.DateTimeFormat().resolvedOptions().timeZone`) and persists it to `profiles.timezone` and cookie `kh_tz`. Calendar dates (`YYYY-MM-DD`) are manipulated via pure UTC-calendar arithmetic to prevent UTC midnight off-by-one shifts.
- **Study-Day Attribution (`src/lib/metrics/study-activity.ts`)**: A date counts as studied (at most once per date) if and only if at least one valid study action exists on that date:
  - A completed task occurrence (`task_occurrences.status = 'completed'`), OR
  - A flashcard review (`review_logs.study_date`).
- **Undo Recalculation**: Undoing a task removes its `completed` occurrence row; Dashboard, Goals, Streak, and Calendar automatically drop that date unless another completed task or flashcard review exists on the same date.
- **Streaks**: `currentStreak` counts backwards from `today` if studied today, or from `yesterday` if today is still pending (so an active streak isn't prematurely zeroed mid-day before the user finishes studying).

---

## 6. Flashcard Rich Highlights & Audio Pipeline

- **XSS-Safe Highlights (`src/features/flashcards/lib/rich-text.ts`)**: Front and Back fields store structured JSON segment arrays (`RichTextSegment[]`) with an allowlisted color palette—never raw HTML strings.
- **Audio Deduplication (`src/lib/audio/service.ts`)**:
  1. Extract plain text (`front_plain`; full unmasked sentence for Fill in the Blank).
  2. Normalize whitespace and compute `SHA-256` (`audio_text_hash`).
  3. Skip TTS synthesis when `audio_text_hash` matches an existing `ready` file (so editing highlight colors never triggers unnecessary API calls or charges).
  4. During Fill-in-the-Blank reviews, audio playback unlocks only **after** checking the answer so the hidden word is not spoiled prematurely.

---

## 7. Notes Rich Text Editor & Autosave

Implemented in `src/features/notes/components/NoteEditor.tsx`:

- Built on TipTap v3 (`immediatelyRender: false` for clean Next.js App Router hydration) with `StarterKit` (built-in `link` & `underline` disabled to prevent duplicate extension registration), `Underline`, `TextStyle`, `Color`, `Highlight` (multicolor), `Link` (restricted to `http`, `https`, `mailto`), `TaskList`/`TaskItem`, `Table`/`TableRow`/`TableHeader`/`TableCell`, and `Placeholder`.
- Supports both toolbar actions and `/` slash commands (`SlashCommandMenu.tsx`).
- Autosaves via an `800ms` debounce with explicit `Saving...`, `Saved`, and `Error saving` (retryable) indicators, `beforeunload` warning when dirty, and `keepalive` flush on note switch to prevent silent data loss.
