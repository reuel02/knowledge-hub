# AI Security & Guardrails

- **Server-Only Secrets**: `GEMINI_API_KEY` and TTS keys live strictly on the server (never `NEXT_PUBLIC_`, never returned by `/api/ai/settings`, and scrubbed from error strings by `sanitizeGeminiErrorMessage`).
- **Authentication & RLS**: Every `/api/ai/*` endpoint enforces `requireApiAuth()`. All Stage 2 tables enforce PostgreSQL Row-Level Security (`auth.uid() = user_id`), and `ai_model_pricing` is read-only for authenticated users.
- **No Unconfirmed Writes**: Agent write tools only insert `ai_action_proposals` rows. Data changes happen solely when an authenticated user clicks **Approve** (`POST /api/ai/actions/[id]/approve`).
- **Zero Destructive or SQL Tools**: `GEMINI_AGENT_TOOLS` exposes zero delete/drop operations and zero raw database query executors.
- **Safe Markdown Rendering**: Assistant outputs render with `react-markdown` + `remark-gfm` without `rehype-raw`, blocking injected HTML/scripts.
- **Per-User Rate Limiting**: Sliding-window limiters in `src/lib/ai/rate-limit.ts` guard `/api/ai/*` endpoints against burst abuse.
