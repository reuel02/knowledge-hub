# Selective Study Context & Memory

Context construction lives in `src/lib/ai/context/builder.ts` (`buildSelectiveStudyContext` and `trimConversationHistory`).

## Privacy & Token Efficiency

- Instead of serializing entire notebooks or flashcard decks into every request, the prompt receives:
  1. Current user date and timezone.
  2. Structured Learning Profile from `study_preferences` (English level, correction detail level, daily availability minutes, learning goals, focus topics).
  3. Explicitly saved memory items (`explicit_memories`) created via **Remember preference** or `/ai/settings`.
  4. Compact live metrics summary (`getDashboardData`) only when `use_study_context` is enabled.
- Conversation turns are capped deterministically by `trimConversationHistory` (14 recent messages and 16,000 characters max).
- Deep note or flashcard inspection occurs only on demand via privacy-gated read tools (`search_notes`, `get_note_content`, `search_flashcards`).
