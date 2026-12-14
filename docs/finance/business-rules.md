# Personal Finance — Business Rules & Dashboard Formulas

Implemented in pure TypeScript under [`src/features/finance/domain/`](file:///home/antigravity/reuel02/knowledge-plataform/src/features/finance/domain/metrics.ts) and unit-tested in [`src/features/finance/domain/__tests__/`](file:///home/antigravity/reuel02/knowledge-plataform/src/features/finance/domain/__tests__/metrics.test.ts).

## 1. Accrual (Competence) vs. Cash (Realized)

Every metric explicitly displays its accounting regime and the two flows are never summed together:

- **Accrual / Planned (`competence_month === M` or `billing_month === M`)**:
  - Includes pending and settled entries attributed to month `M` (cancelled excluded; internal transfers excluded).
  - Credit card expenses count by each installment's `amount_cents` in its respective `billing_month`.
- **Cash / Realized (`settlement_date` / `payment_date` / `contribution_date` inside `M`)**:
  - Includes only `status = 'settled'` transactions, `status = 'active'` card invoice payments, and `status = 'settled'` contributions/withdrawals occurring inside `M`.
  - A late bill from November paid in December remains committed in November's Accrual view and appears in December's Cash outflow.

## 2. Free Funds vs. Restricted Benefits & Initial Balances

- **Strict Isolation**: Accounts with `fund_type = 'restricted'` (Meal Voucher, Food Voucher, Mobility, etc.) never enter Free Income, Free Expenses, Free Budget Base, Available Free Balance, or Investments.
- **Transfers**: Paired `kind = 'transfer'` legs move balances between own accounts without inflating Income or Expense totals.
- **Balance Labeling**:
  - When every active free account has both `initial_balance_cents` and `initial_balance_date`, the dashboard displays **Available Free Balance** (`Σ (initial_balance + settled_inflows_since_ref − settled_outflows_since_ref)`).
  - Otherwise, it explicitly labels the metric **Recorded Free Net Flow** (`settled_inflows − settled_outflows`) so no bank balance is ever guessed.

## 3. Recurring Schedules

- Templates (`finance_recurring_rules`) stay separate from generated monthly rows (`finance_transactions` with `kind = 'recurring_occurrence'`).
- On load for month `M`, `ensureRecurringOccurrencesForMonth()` materializes missing occurrences idempotently (`UNIQUE(recurring_rule_id, recurring_period_key)`) as `pending` — never auto-settling.
- Day 29/30/31 rules clamp to the last day of shorter months (e.g., Feb 28 / Feb 29).
- Editing a single occurrence sets `is_overridden = true` without modifying the rule or other months.
- Editing a rule offers explicit scope (`future_unsettled` non-overridden from `M` onward, or `new_only`) and never mutates settled or past records.

## 4. Credit Cards, Installments & Anti-Double-Counting

- **Closing-Day Convention**: Purchases made strictly before `closing_day` enter the current statement cycle; purchases on or after `closing_day` roll to the next cycle (`suggestFirstBillingMonth`). Users can override `firstBillingMonth` to match their issuer.
- **Deterministic Cent Split**: `splitInstallmentsDeterministic(totalCents, count)` assigns `Math.floor(total / count)` to each installment and adds `+1` cent to the first `total % count` installments (`R$ 100,00 / 3 = R$ 33,34 + R$ 33,33 + R$ 33,33`).
- **Anti-Double-Counting Proof**:
  - Purchase of `R$ 600,00` in 3x (`Jan`, `Feb`, `Mar`): Accrual expenses record `R$ 200,00` in Jan, `R$ 200,00` in Feb, and `R$ 200,00` in Mar; parent `finance_card_purchases` is informational only; future commitment after Jan is `R$ 400,00`.
  - Paying January's `R$ 200,00` invoice reduces Cash once via `finance_payments` (`paidCardInvoicesCents`); settled `finance_installments` are never summed again into cash outflow.
- **Partial Payments & Reversals**: Partial payments via FIFO or Explicit allocation leave partially paid installments in `pending` until `paid_amount_cents === amount_cents`. Reversing a payment restores unpaid balances cleanly.

## 5. Percentage Budgets, Contributions & Goals

- **Budget Base (`effectiveBaseCents`)**: Defaults to `planned_free_income` (restricted benefits excluded). Supports `received_free_income`, `manual`, or locked `snapshot_base_cents` for closed months.
- **Percentage Constraint**: `Σ percentage_bps <= 10000` (100%), enforced in Zod, UI, and PostgreSQL deferred trigger. Sums below 100% display the explicit unallocated percentage and BRL margin.
- **Exclusive Mapping**: One expense category belongs to at most one `expense_limit` slice per month; unmapped free expenses appear under Unclassified Free Expenses.
- **Contributions vs. Consumption**: Contributions (`direction = 'contribution'`) advance `allocation` slices and `save_or_invest` goals and reduce `Realized Free Cash Flow`, but do not count as consumption expenses. Withdrawals (`direction = 'withdrawal'`) reverse progress and restore free cash traceably.
- **Goals Isolation**: `linked` goals derive progress from actual transactions/contributions; `manual` goals read `manual_progress_cents` only — the two are never summed together.

## 6. Exact Overview Dashboard Formulas (Month `M`)

1. `Planned Free Income` = `Σ amount_cents` for non-cancelled, non-transfer `income` transactions on `free` accounts with `competence_month = M`.
2. `Received Free Income` = `Σ amount_cents` for `settled`, non-transfer `income` transactions on `free` accounts with `settlement_date` in `M`.
3. `Committed Free Expenses` = `Committed Direct Fixed (recurring_occurrence)` + `Committed Direct Variable (standard/refund/card_charge)` + `Σ installment.amount_cents` (`status != 'cancelled'`, `billing_month = M`).
4. `Paid Free Expenses` = `Paid Direct Free Expenses (settled in M)` + `Active Card Invoice Payments (payment_date in M)`.
5. `Planned Allocations` = `Σ targetCents` across `budgetView.slices` with `group_type = 'allocation'`.
6. `Planned Result (Accrual)` = `Planned Free Income − Committed Free Expenses − Planned Allocations`.
7. `Net Contributions (Cash)` = `Σ settled contributions (date in M) − Σ settled withdrawals (date in M)`.
8. `Realized Free Cash Flow` = `Received Free Income − Paid Free Expenses − Net Contributions`.
9. `Future Card Commitments` = `Σ (amount_cents − paid_amount_cents)` for non-cancelled installments with `billing_month > M`.
