# Financial Budget Control

Stage 2 treats budget enforcement as a strict atomic invariant rather than a soft counter.

## Default Budget Envelope

- **Total Monthly Credits**: `$10.00`
- **Monthly Operational Budget**: `$9.00`
- **Untouched Safety Reserve**: `$1.00` (enforced via `monthlyBudget <= credits - safetyReserve`)

## Daily Calculation Modes

1. **Adaptive Mode (default)**:
   `dailyBudget = (monthlyBudget - spentPriorDays) / remainingDaysInMonth`
   Unused allowance from earlier days rolls forward automatically across remaining days.
2. **Fixed Mode**:
   Uses explicit `daily_budget_override_usd` or `monthlyBudget / daysInMonth`, capped cleanly by remaining monthly allowance.

## Concurrency-Safe Atomic Reservations

- Before every Gemini or Gemini TTS request, `reserve_ai_budget` takes a transaction advisory lock (`pg_advisory_xact_lock`) keyed by `(user_id, period_key)`.
- Stale reservations (`expires_at <= NOW()`) expire automatically.
- Worst-case estimated cost is reserved atomically; after SDK completion or abort, `finalize_ai_budget_reservation` reconciles actual microdollar cost (`committed` or `released`).

## Threshold Alerts & Manual Adjustments

- Non-repeating alerts record timestamps at `50%`, `80%`, `90%`, and `100%` per period in `ai_budget_periods`.
- Manual adjustments in `/ai/usage` (`ai_usage_adjustments`) allow accounting for external Google AI Studio testing without altering raw API logs.
