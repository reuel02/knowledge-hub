# Knowledge Hub — Personal Learning Platform

**Knowledge Hub** is a focused personal learning and knowledge management platform combining Anki-style FSRS spaced repetition, Notion-inspired rich notes, recurring study routines, monthly consistency goals, and streak tracking inside a minimalist dark monochrome interface.

While English learning is its initial use case (including automatic sentence pronunciation synthesis), every domain entity—decks, categories, tasks, goals, calendar, and notebooks—is subject-agnostic and designed for lifelong personal study across any field.

---

## Tech Stack

- **Framework**: Next.js 16 (App Router) + React 19
- **Language**: TypeScript (`strict: true`)
- **Styling**: Tailwind CSS v4 (custom dark monochrome design system)
- **Database, Auth & Storage**: Supabase (PostgreSQL, Row Level Security, Private Storage bucket)
- **Spaced Repetition**: `ts-fsrs` (FSRS v6)
- **Rich Text Editor**: TipTap v3 (`StarterKit`, `Underline`, `Highlight`, `Color`, `Link`, `TaskList`, `Table`, `Placeholder`)
- **Validation & Testing**: Zod v4 & Vitest

---

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Fill in the variables:

| Variable | Required | Scope | Description |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Public | Supabase project URL (`https://<project-ref>.supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public | Supabase project anonymous/publishable API key. |
| `SUPABASE_SERVICE_ROLE_KEY` | No | Server-only | Optional admin key; never expose with `NEXT_PUBLIC_`. |
| `TTS_PROVIDER` | No | Server-only | `openai` or `elevenlabs`. Leave empty if TTS is not configured yet. |
| `OPENAI_API_KEY` | Conditional | Server-only | Required when `TTS_PROVIDER=openai`. |
| `OPENAI_TTS_MODEL` | No | Server-only | Defaults to `gpt-4o-mini-tts`. |
| `OPENAI_TTS_VOICE` | No | Server-only | Defaults to `alloy`. |
| `ELEVENLABS_API_KEY` | Conditional | Server-only | Required when `TTS_PROVIDER=elevenlabs`. |
| `ELEVENLABS_VOICE_ID` | No | Server-only | Defaults to `JBFqnCBsd6RMkjVDRZzb`. |
| `ELEVENLABS_MODEL_ID` | No | Server-only | Defaults to `eleven_multilingual_v2`. |

### 3. Configure Supabase & run SQL migrations

Apply the versioned SQL migrations in order using the Supabase CLI (`supabase db push`) or the Supabase SQL Editor:

1. `supabase/migrations/0001_initial_schema.sql` — Creates all 12 relational tables, check/unique constraints, indexes, `profiles` signup trigger, `flashcard_scheduling` creation trigger, and `monthly_goals` calendar-days validation trigger.
2. `supabase/migrations/0002_rls_policies.sql` — Enables Row Level Security on all tables and enforces strict user ownership (`auth.uid() = user_id`) plus foreign-key ownership verification.
3. `supabase/migrations/0003_storage_buckets.sql` — Creates the private `flashcard-audio` storage bucket and restricts object operations to `{user_id}/...`.

In **Supabase Authentication → URL Configuration**, add your site URL and redirect callback URL:
- `http://localhost:3000/auth/callback` (local development)

### 4. Text-to-Speech (TTS) Behavior

TTS synthesis runs strictly server-side inside `/api/flashcards` and `/api/flashcards/[id]/audio`.

- If `TTS_PROVIDER` is unset or missing credentials, flashcards save normally with `audio_status = 'unconfigured'`. The UI displays an explicit **TTS unconfigured** indicator and never simulates fake audio.
- Once credentials are configured, click **TTS unconfigured** / **Retry audio** on any card (or create/edit the Front text) to synthesize and store real MP3 audio in Supabase Storage.
- Changing only highlight colors on a card's Front text does **not** regenerate audio because plain text is hashed (`SHA-256`) prior to synthesis.

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the Next.js development server. |
| `npm run build` | Builds the production application. |
| `npm run start` | Runs the production build server. |
| `npm run lint` | Runs ESLint across the codebase. |
| `npm test` | Runs all Vitest unit test suites once. |
| `npx tsc --noEmit` | Runs strict TypeScript type checking. |

---

## Documentation

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for detailed documentation on:
- Domain-oriented modular architecture and module responsibilities
- Database schema and RLS security model
- FSRS spaced repetition algorithm and parameter persistence
- Task recurrence engine and occurrence isolation
- Study-day attribution, local timezone handling, and streak calculations
- Provider-agnostic TTS audio pipeline
- TipTap rich-text editor and debounced autosave design
