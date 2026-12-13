# Controlled Agent Tools

Agent tools in `src/lib/ai/tools/declarations.ts` and `src/services/ai/ai-tools.service.ts` strictly separate read inspection from write proposals.

## Read Tools (Executed Automatically)

- `get_study_overview` — streak, monthly goal, today's due cards, and today's tasks (requires `useStudyContext = true`).
- `search_notes` / `get_note_content` — keyword search and full note inspection (requires `useNotesContext = true`).
- `list_decks_and_categories` / `search_flashcards` — deck counts and card lookup (requires `useFlashcardsContext = true`).
- `list_tasks` — recurring task definitions and resolved upcoming occurrences.
- `get_study_analytics` — deterministic retention, FSRS lapse hotspots, and task completion rates (requires `useStudyContext = true`).

## Write Proposal Tools (Confirmation Required)

Every write tool (`propose_flashcards`, `propose_study_plan`, `propose_task`, `propose_task_update`, `propose_note`, `propose_note_update`) **only** creates a `pending` row in `ai_action_proposals`. Stage 1 services (`createFlashcard`, `createTask`, `updateTask`, `createNote`, `updateNote`) run only after the user clicks **Approve** via `POST /api/ai/actions/[id]/approve`.

Destructive delete tools and arbitrary SQL query tools are deliberately excluded.
