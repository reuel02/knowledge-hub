# Batch Flashcard Generation

Batch flashcard synthesis runs via `POST /api/ai/flashcards/generate` and `POST /api/ai/flashcards/save`.

## Generation & Validation Flow

1. User chooses a source (`topic`, `english_expressions`, pasted `text`, or `note`), card count (`1..15`), and card type (`mixed`, `basic`, `qa`, `fill_in_blank`).
2. Gemini generates strict structured JSON matching `FLASHCARDS_GEMINI_JSON_SCHEMA`.
3. Output is parsed and validated through Zod (`generatedFlashcardsBatchSchema`). For `fill_in_blank`, if `blankText` does not appear verbatim inside `frontText`, it safely normalizes to `qa`.
4. `annotateDuplicateFlashcards` compares generated fronts against existing flashcards using Unicode-normalized exact matching and token Jaccard similarity (`>= 0.85`), flagging duplicates in yellow and deselecting them by default.
5. Nothing enters `flashcards` until the user explicitly clicks **Save selected** (`POST /api/ai/flashcards/save`), which initializes Stage 1 FSRS scheduling and runs bounded batch TTS (max 2 concurrent workers).
