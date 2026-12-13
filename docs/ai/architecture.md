# AI Architecture (Stage 2)

Knowledge Hub Stage 2 adds AI capabilities around the existing Stage 1 learning domain (Dashboard, Flashcards + FSRS, Tasks, Calendar, Notes, Goals, Streaks) while strictly preserving Stage 1 offline/non-AI resilience.

## High-Level Flow

1. **Client UI (`/ai`, `/ai/usage`, `/ai/settings`, Flashcards, Notes)**:
   - Communicates exclusively with authenticated Next.js Route Handlers (`/api/ai/*`, `/api/flashcards/[id]/audio`).
   - Never accesses `GEMINI_API_KEY` or provider endpoints directly.
2. **Centralized AI Gateway ([`src/services/ai/ai.service.ts`](../../src/services/ai/ai.service.ts))**:
   - Verifies server `GEMINI_API_KEY` availability and user `ai_enabled` toggle.
   - Selects model deterministically via `selectModelForFeature`.
   - Resolves effective model pricing (`ai_model_pricing` + date schedule fallback).
   - Acquires an atomic database reservation (`reserve_ai_budget` PostgreSQL RPC with `pg_advisory_xact_lock`).
   - Calls `@google/genai` (unary or streaming with `AbortSignal`).
   - Reconciles actual usage tokens into microdollar costs, finalizes the reservation (`committed` or `released`), and appends an immutable `ai_usage_logs` entry.
3. **Controlled Agents & Explicit Confirmations**:
   - Read tools inspect Stage 1 data within RLS and `ai_settings` privacy toggles.
   - Write operations only persist rows in `ai_action_proposals` and never mutate Flashcards, Tasks, or Notes until approved via `POST /api/ai/actions/[id]/approve`.
