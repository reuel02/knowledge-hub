# Personal Finance Module — Overview

The Finance module provides monthly personal cash-flow management, separation of free funds vs. restricted benefits, recurring templates, credit card installment & invoice management, percentage-based budgets, and monthly goals inside the Knowledge Hub dark monochrome interface (`DESIGN.md`).

## 1. Routes & Capabilities

| Route | Purpose |
|---|---|
| `/finance` | Financial Overview dashboard: Accrual vs. Cash summary, Free Balance vs. Recorded Net Flow, Restricted Benefits panel, 6-month Income vs. Expenses chart, Category Donut drill-down, Budget slices, 6-month Card Commitments chart, Upcoming Due & Expected items with quick confirmation, and Recent Entries. |
| `/finance/transactions` | Three-tab workspace: **Entries** (filters by month, nature, status/overdue, category, account, search; Confirm, Undo, Edit, Cancel/Refund), **Accounts & Benefits** (Free Funds vs. Restricted Benefits, optional initial balance + reference date), and **Transfers** (internal transfers without inflating income/expenses). |
| `/finance/recurring` | Recurring templates (`monthly`, `yearly`, `weekly`, `one_off`) separated from idempotent monthly occurrences; Feb 28/29 clamping; single-occurrence edits; scope-controlled rule updates (`future_unsettled` vs. `new_only`); pause/delete preserving historical records. |
| `/finance/cards` | Credit card definitions (no sensitive numbers/CVV), installment purchases with deterministic cent splitting, monthly statements (`open`, `closed`, `partially_paid`, `paid`, `overdue`), Full/FIFO/Explicit payments, payment reversals with audit trail, real bank fee/interest entries, unpaid installment edits, partial/full purchase cancellation, and 6-month projection. |
| `/finance/budget` | Monthly percentage budget slices (`<= 100%`, showing unallocated remainder), configurable base (`planned_free_income`, `received_free_income`, `manual`, plus closed-month snapshot lock), exclusive expense-category links, unclassified spending alert, contributions/withdrawals, and independent monthly goals (`save_or_invest` vs. `spending_limit`, `linked` vs. `manual`). |
| `/finance/categories` | Income & expense categories with color swatches, optional default budget group suggestions, archiving, and safe deletion requiring reclassification or archival when referenced. |

## 2. Defaults & Conventions

- **Currency & Locale**: BRL (`R$`), `pt-BR` formatting, tabular monospace numerals (`IBM Plex Mono` with `tabular-nums`), stored in PostgreSQL as exact integer cents (`BIGINT`) — never floating-point.
- **Timezone & Dates**: Defaults to `America/Sao_Paulo` (`resolveFinanceTimeZone`) when the profile is on generic `UTC`, using calendar `DATE` / `YYYY-MM` keys with UTC-calendar math (`src/features/finance/domain/dates.ts`) to prevent off-by-one month shifts.
- **Zero AI Dependency**: Finance makes zero Gemini or external AI API calls.
- **Zero Fake Data**: Empty months render clean onboarding/empty states. Starter accounts/categories (`POST /api/finance/bootstrap`) create only editable definitions with `null` initial balances.

## 3. Example End-to-End Flows

1. **Restricted Meal Voucher (VR)**:
   - Credit R$ 800,00 in `Meal Voucher (VR)` (`fund_type = 'restricted'`) and pay R$ 50,00 lunch from VR.
   - Result: Free Income, Free Expenses, Free Budget Base, and Available Free Balance remain untouched; VR net flow shows R$ 750,00 inside the isolated Restricted Benefits panel.
2. **Installment Purchase Across Year Rollover (`R$ 100,00` in 3x & `R$ 600,00` in 3x)**:
   - `R$ 100,00` in 3 installments starting `2026-11` splits deterministically into `2026-11` R$ 33,34, `2026-12` R$ 33,33, `2027-01` R$ 33,33 (sum = exact R$ 100,00).
   - `R$ 600,00` in 3 installments starting January records R$ 200,00 committed in Jan, Feb, and Mar (future balance after Jan = R$ 400,00). Paying January's R$ 200,00 invoice decreases cash by R$ 200,00 once.
3. **Percentage Budget & Reserve Contribution**:
   - Planned Free Income = R$ 3.000,00 (VR excluded). Slice `Investments` at 20% computes a R$ 600,00 target.
   - Recording a R$ 200,00 contribution reduces Available Free Cash Flow by R$ 200,00 and raises `Investments` progress to R$ 200,00 / R$ 600,00 (33%) without increasing consumption expenses.

## 4. Automated Test Coverage

Pure domain unit tests under `src/features/finance/domain/__tests__/` verify:
- `money.test.ts`: BRL formatting, parsing, deterministic cent splitting (`R$ 100 / 3`), basis-point percentage math.
- `credit-cards.test.ts`: Closing-day convention, year rollover, Feb 28/29 clamping, FIFO & explicit allocations, derived invoice statuses, and 6-month projections.
- `recurring.test.ts`: Monthly idempotency, day-31 Feb clamping (leap/non-leap), start/end/active boundaries, yearly and one-off frequencies.
- `budget-and-goals.test.ts`: Percentage base calculations, `> 100%` rejection, duplicate category rejection, unallocated margin, unclassified expenses, and linked vs. manual goal isolation.
- `metrics.test.ts`: Free vs. restricted isolation, R$ 600/3 anti-double-counting, contribution cash vs. consumption separation, late-payment cash attribution, and transfer exclusion from income/expense totals.
