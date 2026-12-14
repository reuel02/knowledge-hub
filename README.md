# Knowledge Hub — Modular Personal Learning & Finance Platform

**Knowledge Hub** is a modular personal management platform uniting **Studies** (Anki-style FSRS spaced repetition, Notion-inspired rich notes, recurring study routines, monthly consistency goals, streak tracking, and a cost-controlled Google Gemini AI learning suite) and **Finance** (monthly cash-flow & accrual planning, free vs. restricted benefits separation, recurring bills, credit card installments/invoices, percentage budgets, and monthly financial goals) inside an Impeccable dark monochrome interface (`IBM Plex Sans` + `IBM Plex Mono`).

Every Stage 1 core study capability and the entire Phase 3 **Finance** module operate 100% independently without `GEMINI_API_KEY`.

---

## Tech Stack

- **Framework**: Next.js 16 (App Router, `cacheComponents`, `partialPrefetching`) + React 19
- **Language**: TypeScript (`strict: true`, zero `any`)
- **Styling**: Tailwind CSS v4 (Impeccable dark monochrome system, `#090909` canvas, `IBM Plex Sans` + `IBM Plex Mono` with `tabular-nums`)
- **Database, Auth & Storage**: Supabase (PostgreSQL, Row Level Security, Private Storage bucket, Advisory-Locked RPCs)
- **Spaced Repetition**: `ts-fsrs` (FSRS v6)
- **Rich Text Editor**: TipTap v3 (`StarterKit`, `Underline`, `Highlight`, `Color`, `Link`, `TaskList`, `Table`, `Placeholder`)
- **AI SDK (Studies only)**: `@google/genai` (official Google GenAI TypeScript SDK — server-only)
- **Validation, Markdown & Testing**: Zod v4, `react-markdown` + `remark-gfm`, Vitest

---

## Stage 2 & Phase 3 Capabilities

- **Modular Shell (`src/lib/modules/registry.ts`)**: Typed module registry (`Studies` + `Finance`) with top-of-sidebar area switcher (`ModuleSwitcher`), strict contextual navigation isolation, last-active-module preference (`kh_active_module` + `profiles.last_active_module`), and full compatibility for existing URLs (`/dashboard`, `/studies` redirect, `/flashcards`, `/tasks`, `/calendar`, `/notes`, `/goals`, `/ai`).
- **Personal Finance (`/finance`)**:
  - **Overview (`/finance`)**: Accrual vs. Cash summary, Free Balance vs. Recorded Net Flow, isolated Restricted Benefits panel (VR/VA/Mobility), 6-month Income vs. Expenses chart, interactive Category Donut drill-down, Budget progress, 6-month Card Commitments chart, and Upcoming obligations with inline confirmation.
  - **Transactions, Accounts & Transfers (`/finance/transactions`)**: Filterable ledger with Confirm, Undo, Edit, and traceable Cancel/Refund; Free vs. Restricted origins with optional initial balance reference; paired internal transfers.
  - **Recurring (`/finance/recurring`)**: Templates separated from idempotent monthly occurrences, Feb 28/29 clamping, single-occurrence overrides, and scope-controlled rule edits.
  - **Credit Cards (`/finance/cards`)**: Deterministic integer-cent installment splitting (`R$ 100 / 3 = R$ 33,34 + 2× R$ 33,33`), anti-double-counting monthly statements, Full/FIFO/Explicit payments, payment reversals with audit trail, unpaid installment edits, and partial cancellation.
  - **Budget & Goals (`/finance/budget`)**: Percentage slices (`<= 100%`) over configurable free income bases (restricted benefits excluded), exclusive category links, unclassified spend tracking, contributions/withdrawals, and monthly goals.
  - **Categories (`/finance/categories`)**: Income & expense categories with archiving and safe reclassification before deletion.
- **Stage 2 AI Suite (Studies only)**: Financial-controlled Gemini AI (`$10.00` credits, `$9.00` operational limit, `$1.00` untouched reserve), multi-mode `/ai` workspace, Flashcard Generator, Notes Assistant, and Gemini TTS (`gemini-3.8-flash-lite-tts`).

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
| `GEMINI_API_KEY` | Optional | Server-only | Enables Stage 2 Gemini AI & default Gemini TTS in Studies (never use `NEXT_PUBLIC_`). |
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

1. `supabase/migrations/0001_initial_schema.sql` — Stage 1 Studies schema & triggers.
2. `supabase/migrations/0002_rls_policies.sql` — Stage 1 Row-Level Security policies.
3. `supabase/migrations/0003_storage_buckets.sql` — Private `flashcard-audio` Storage bucket.
4. `supabase/migrations/0004_ai_stage2_schema.sql` — Stage 2 AI tables, `pending_budget` audio status, and seeded Gemini pricing catalog.
5. `supabase/migrations/0005_ai_rls_and_functions.sql` — Stage 2 RLS policies and atomic `reserve_ai_budget` / `finalize_ai_budget_reservation` PostgreSQL RPCs.
6. `supabase/migrations/0006_finance_schema.sql` — Phase 3 `profiles.last_active_module`, 15 integer-cent `finance_*` tables, constraints, and integrity triggers.
7. `supabase/migrations/0007_finance_rls_and_rpcs.sql` — Phase 3 Finance RLS policies and atomic advisory-locked RPCs (`create_finance_card_purchase`, `pay_finance_invoice`, `reverse_finance_payment`, `create_finance_transfer`, `cancel_finance_card_purchase`).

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

- Core & Modular Architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`docs/architecture/modules.md`](docs/architecture/modules.md)
- Personal Finance (`docs/finance/`): [`overview.md`](docs/finance/overview.md), [`data-model.md`](docs/finance/data-model.md), [`business-rules.md`](docs/finance/business-rules.md)
- Design Specification: [`DESIGN.md`](DESIGN.md) · Product Spec: [`PRODUCT.md`](PRODUCT.md)
- Stage 2 AI Docs (`docs/ai/`): [`architecture.md`](docs/ai/architecture.md), [`gemini-integration.md`](docs/ai/gemini-integration.md), [`model-routing.md`](docs/ai/model-routing.md), [`budget-control.md`](docs/ai/budget-control.md), [`pricing.md`](docs/ai/pricing.md), [`agent-tools.md`](docs/ai/agent-tools.md), [`flashcard-generation.md`](docs/ai/flashcard-generation.md), [`text-to-speech.md`](docs/ai/text-to-speech.md), [`study-context.md`](docs/ai/study-context.md), [`security.md`](docs/ai/security.md), [`troubleshooting.md`](docs/ai/troubleshooting.md)

