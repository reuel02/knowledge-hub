# Personal Finance — Data Model, Migrations & Security

## 1. Additive Migrations

All Finance schema objects live in two additive migrations that leave Stage 1 & Stage 2 Studies/AI tables untouched:

1. [`supabase/migrations/0006_finance_schema.sql`](file:///home/antigravity/reuel02/knowledge-plataform/supabase/migrations/0006_finance_schema.sql)
   - Adds `profiles.last_active_module` (`TEXT NOT NULL DEFAULT 'studies'`).
   - Creates 15 `finance_*` tables with `BIGINT` integer-cent monetary columns, `CHECK` constraints, `UNIQUE` constraints, indexes on `(user_id, month/date/status)`, `updated_at` triggers, and cross-entity integrity triggers.
2. [`supabase/migrations/0007_finance_rls_and_rpcs.sql`](file:///home/antigravity/reuel02/knowledge-plataform/supabase/migrations/0007_finance_rls_and_rpcs.sql)
   - Enables Row-Level Security on all 15 `finance_*` tables with `SELECT` / `INSERT` / `UPDATE` / `DELETE` policies verifying `auth.uid() = user_id` and cross-table ownership of every foreign key.
   - Defines atomic, advisory-locked `SECURITY DEFINER` RPCs for multi-record mutations.

## 2. Relational Tables & Single Source of Truth

| Table | Responsibility | Source-of-Truth Rule |
|---|---|---|
| `finance_accounts` | Free accounts (`bank`, `cash`, `other`) & restricted benefits (`meal_voucher`, `food_voucher`, `mobility`, `benefit_other`). | `initial_balance_cents` + `initial_balance_date` must both be set or both null; balances are computed from settled rows, never cached. |
| `finance_categories` | Income & expense classifications (`UNIQUE(user_id, nature, name)`). | Optional `default_budget_group` allowed only for `expense` categories. |
| `finance_recurring_rules` | Schedule templates (`one_off`, `weekly`, `monthly`, `yearly`). | Stores rules only; monthly rows materialize in `finance_transactions`. |
| `finance_transactions` | Direct entries (`standard`), recurring occurrences (`recurring_occurrence`), transfer legs (`transfer`), linked reversals (`refund`), and card fees (`card_charge`). | Unique `(recurring_rule_id, recurring_period_key)` guarantees idempotent monthly generation; `status` is `pending`, `settled`, or `cancelled` (`overdue` is derived from `due_date < today`). |
| `finance_credit_cards` | Card metadata (`closing_day`, `due_day`, free `payment_account_id`, optional `credit_limit_cents`). | Never stores card numbers, CVV, or passwords. |
| `finance_card_purchases` | Parent installment purchase metadata (`total_amount_cents`, `installment_count`, `first_billing_month`). | Informational parent only; **never** summed into monthly expenses or cash flow. |
| `finance_invoices` | Statement grouping (`UNIQUE(card_id, billing_month)`). | Status (`open`, `closed`, `partially_paid`, `paid`, `overdue`) is derived from installments & `closing_date`/`due_date`. |
| `finance_installments` | Individual monthly obligations (`k/N`, `billing_month`, `due_date`, `amount_cents`, `paid_amount_cents`, `status`). | Source of truth for **Accrual/Committed** card expenses per `billing_month`; only marked `settled` when `paid_amount_cents = amount_cents`. |
| `finance_payments` | Invoice settlement records (`full`, `fifo`, `explicit`) and `reversed` audit states. | Source of truth for **Cash** card outflows on `payment_date`. |
| `finance_payment_allocations` | Junction linking each `finance_payments` row to affected `finance_installments`. | Enables exact reversal recalculation without losing history. |
| `finance_budgets` | Monthly budget header (`UNIQUE(user_id, month_key)`, `base_mode`, optional `manual_base_cents`, closed `snapshot_base_cents`). | Dynamic until `closed_at` is set. |
| `finance_budget_groups` | Percentage slices (`percentage_bps` 1..10000, `expense_limit` or `allocation`). | Deferred constraint trigger enforces `SUM(percentage_bps) <= 10000` (100%). |
| `finance_budget_category_links` | Maps expense categories to `expense_limit` slices (`UNIQUE(budget_id, category_id)`). | Prevents assigning the same expense category to multiple slices in a month. |
| `finance_goals` | Independent monthly goals (`save_or_invest` or `spending_limit`, `linked` or `manual`). | Never mixed with Studies `monthly_goals`. |
| `finance_contributions` | Manual reserve/investment contributions and withdrawals (`fund_type = 'free'` only). | Tracked as asset allocation reducing free cash availability, never as consumption expense. |

## 3. Atomic RPCs (`0007_finance_rls_and_rpcs.sql`)

All multi-record operations validate `auth.uid()`, acquire transaction-scoped advisory locks (`pg_advisory_xact_lock`), support optional `idempotency_key` deduplication against double clicks/retries, and execute atomically:

- `create_finance_card_purchase(...)`: Creates parent purchase, splits cents deterministically (`base + remainder`), upserts target monthly `finance_invoices`, and inserts all `N` `finance_installments`.
- `pay_finance_invoice(...)`: Locks invoice installments `FOR UPDATE`, prevents overpayment, allocates via `full`, deterministic `fifo` (`due_date, installment_number, created_at, id`), or `explicit` per-installment splits, updates `paid_amount_cents`, and settles installments only when fully paid.
- `reverse_finance_payment(...)`: Marks payment `reversed` with timestamp/reason, marks allocations `is_reversed = true`, and recomputes affected installments' `paid_amount_cents` and `status`.
- `create_finance_transfer(...)`: Atomically inserts paired outgoing (`expense`, `transfer`) and incoming (`income`, `transfer`) settled legs linked by `transfer_group_id`.
- `cancel_finance_card_purchase(...)`: Cancels only unpaid pending future installments while preserving all settled or partially paid installments.
