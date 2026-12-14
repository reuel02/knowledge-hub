# Knowledge Hub — Product Overview

Knowledge Hub is a modular personal management workspace combining focused lifelong learning (**Studies**) and monthly personal finance (**Finance**) inside a cohesive, restraint-driven dark monochrome experience.

## Studies Surfaces (`/dashboard`, `/studies` → `/dashboard`)

- **Dashboard (`/dashboard`)**: Central study control panel aggregating monthly study-day progress, active streak, today's task occurrences (with inline completion), and FSRS flashcard queue summary.
- **AI Assistant (`/ai`)**: Conversational study partner with specialized modes (General Assistant, English Tutor, Flashcard Generator, Study Analyst, Study Planner, Notes Assistant), budget indicator, tool-calling proposals with explicit user approval, and persistent conversation history.
- **AI Usage & Settings (`/ai/usage`, `/ai/settings`)**: Transparent per-day and per-cycle cost monitoring, microdollar budget limits, model routing preferences, learning context profile, and privacy controls.
- **Flashcards (`/flashcards`, `/flashcards/review`)**: FSRS v6 spaced repetition system with Basic, Q&A, and Fill-in-the-Blank cards, structured text highlighting, AI batch generation with preview, and private audio pronunciation playback.
- **Tasks (`/tasks`)**: One-off and recurring study routines with per-date occurrence isolation.
- **Calendar (`/calendar`)**: Monthly study consistency matrix with per-date task execution and flashcard review inspection.
- **Notes (`/notes`)**: Notebook-organized rich-text workspace powered by TipTap v3, debounced autosave, slash block commands, and contextual Ask AI text tools.
- **Goals (`/goals`)**: Monthly study-day target definition and historical consistency tracking.

## Personal Finance Surfaces (`/finance/*`)

- **Overview (`/finance`)**: Monthly control center distinguishing Planned/Accrual vs. Realized/Cash flows, Free Balance vs. Recorded Net Flow, isolated Restricted Benefits (VR/VA/Mobility), 6-month charts, budget slices, card commitments, and upcoming confirmations.
- **Transactions (`/finance/transactions`)**: Accrual & cash ledger with settlement confirmation, undo, edit, linked refunds, free vs. restricted accounts/benefits, and internal transfers.
- **Recurring (`/finance/recurring`)**: Fixed income and expense rules separated from idempotent monthly occurrences with single-occurrence overrides and scope-safe template updates.
- **Credit Cards (`/finance/cards`)**: Card configuration (no sensitive numbers/CVV), deterministic installment scheduling, statements, Full/FIFO/Explicit payments, payment reversals, unpaid installment edits, and 6-month projection.
- **Budget & Goals (`/finance/budget`)**: Percentage allocation slices (`<= 100%`) over free income bases, contributions/withdrawals, and monthly financial goals.
- **Categories (`/finance/categories`)**: Income & expense classifications with archiving and safe reclassification prior to deletion.

