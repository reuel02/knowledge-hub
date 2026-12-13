# Knowledge Hub — Personal Learning Platform

**Knowledge Hub** is a focused personal learning and knowledge management platform combining Anki-style FSRS spaced repetition, Notion-inspired rich notes, recurring study routines, monthly consistency goals, streak tracking, and a cost-controlled Google Gemini AI learning suite inside an Impeccable dark monochrome interface (`IBM Plex Sans` + `IBM Plex Mono`).

Every Stage 1 core capability (**Dashboard**, **Flashcards**, **FSRS**, **Tasks**, **Calendar**, **Notes**, **Goals**, **Streaks**) remains 100% functional even when `GEMINI_API_KEY` is omitted or an AI budget ceiling is reached.

---

## Tech Stack

- **Framework**: Next.js 16 (App Router) + React 19
- **Language**: TypeScript (`strict: true`, zero `any`)
- **Styling**: Tailwind CSS v4 (Impeccable dark monochrome system, `#090909` canvas, `IBM Plex Sans` + `IBM Plex Mono`)
- **Database, Auth & Storage**: Supabase (PostgreSQL, Row Level Security, Private Storage bucket, Advisory-Locked Budget RPCs)
- **Spaced Repetition**: `ts-fsrs` (FSRS v6)
- **Rich Text Editor**: TipTap v3 (`StarterKit`, `Underline`, `Highlight`, `Color`, `Link`, `TaskList`, `Table`, `Placeholder`)
- **AI SDK**: `@google/genai` (official Google GenAI TypeScript SDK — server-only)
- **Validation, Markdown & Testing**: Zod v4, `react-markdown` + `remark-gfm`, Vitest

---

## Stage 2 Capabilities

- **Financial Control First**: Microdollar-exact local ledger tracking (`$10.00` monthly credits, `$9.00` operational limit, `$1.00` untouched safety reserve), Adaptive & Fixed daily budgets, atomic PostgreSQL reservations (`reserve_ai_budget`), non-repeating threshold alerts (`50%`, `80%`, `90%`, `100%`), external spend adjustments, and AI Usage dashboard (`/ai/usage`).
- **AI Assistant (`/ai`)**: Streaming SSE multi-mode workspace (`General Assistant`, `English Tutor` with PT-BR pronunciation hints, `Flashcard Generator`, `Notes Assistant`, `Study Analyst`, `Study Planner`), `Stop generating` abort preserving partial output, model routing tiers (`economy` / `default` / opt-in `advanced`), explicit memory (`Remember preference`), and confirmation-gated `ActionProposalCard` / `StudyPlanPreviewCard`.
- **AI Flashcard Generator (`/flashcards`)**: Batch structured JSON generation with Zod validation, normalized + Jaccard duplicate warnings, inline editing, explicit user confirmation, and bounded Gemini TTS synthesis.
- **Contextual Notes Assistant (`/notes`)**: Non-destructive `Ask AI` menu across 11 transformations + custom prompt + flashcard extraction, with `Replace Selection`, `Insert Below`, `Copy`, `Regenerate`, and `Discard`.
- **Gemini TTS (`gemini-3.8-flash-lite-tts`)**: Default TTS engine using a single `GEMINI_API_KEY` with RIFF/WAV wrapping, composite audio hash caching, bounded batch workers, and `pending_budget` graceful fallback.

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

| Variable | Required | Scope | Description |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Public | Supabase project URL (`https://<project-ref>.supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public | Supabase project anonymous/publishable API key. |
| `SUPABASE_SERVICE_ROLE_KEY` | No | Server-only | Optional admin key; never expose with `NEXT_PUBLIC_`. |
| `GEMINI_API_KEY` | Optional | Server-only | Enables Stage 2 Gemini AI & default Gemini TTS (never use `NEXT_PUBLIC_`). |
| `TTS_PROVIDER` | No | Server-only | `gemini` (default when `GEMINI_API_KEY` set), `openai`, or `elevenlabs`. |
| `GEMINI_MODEL_ECONOMY` | No | Server-only | Defaults to `gemini-2.5-flash-lite`. |
| `GEMINI_MODEL_DEFAULT` | No | Server-only | Defaults to `gemini-3.1-flash-lite`. |
| `GEMINI_MODEL_ADVANCED` | No | Server-only | Defaults to `gemini-4-hydrogen` (opt-in disabled by default). |
| `GEMINI_MODEL_TTS` | No | Server-only | Defaults to `gemini-3.8-flash-lite-tts`. |
| `AI_MONTHLY_CREDITS_USD` | No | Server-only | Defaults to `10`. |
| `AI_MONTHLY_BUDGET_USD` | No | Server-only | Defaults to `9` (`$1` safety reserve untouched). |
| `AI_DEFAULT_MAX_OUTPUT_TOKENS` | No | Server-only | Defaults to `1024`. |
| `AI_MAX_AGENT_ITERATIONS` | No | Server-only | Defaults to `5`. |

### 3. Configure Supabase & run SQL migrations

Apply all versioned migrations in order:

1. `supabase/migrations/0001_initial_schema.sql` — Stage 1 schema & triggers.
2. `supabase/migrations/0002_rls_policies.sql` — Stage 1 Row-Level Security policies.
3. `supabase/migrations/0003_storage_buckets.sql` — Private `flashcard-audio` Storage bucket.
4. `supabase/migrations/0004_ai_stage2_schema.sql` — Stage 2 AI tables, `pending_budget` audio status, and seeded Gemini pricing catalog.
5. `supabase/migrations/0005_ai_rls_and_functions.sql` — Stage 2 RLS policies and atomic `reserve_ai_budget` / `finalize_ai_budget_reservation` PostgreSQL RPCs.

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

- Stage 1 Architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- Design Specification: [`DESIGN.md`](DESIGN.md) · Product Spec: [`PRODUCT.md`](PRODUCT.md)
- Stage 2 AI Docs (`docs/ai/`): [`architecture.md`](docs/ai/architecture.md), [`gemini-integration.md`](docs/ai/gemini-integration.md), [`model-routing.md`](docs/ai/model-routing.md), [`budget-control.md`](docs/ai/budget-control.md), [`pricing.md`](docs/ai/pricing.md), [`agent-tools.md`](docs/ai/agent-tools.md), [`flashcard-generation.md`](docs/ai/flashcard-generation.md), [`text-to-speech.md`](docs/ai/text-to-speech.md), [`study-context.md`](docs/ai/study-context.md), [`security.md`](docs/ai/security.md), [`troubleshooting.md`](docs/ai/troubleshooting.md)
