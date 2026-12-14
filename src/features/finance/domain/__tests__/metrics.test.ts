import { describe, expect, it } from "vitest";
import { computeBudgetMonthView } from "../budget-and-goals";
import {
  buildFreeExpenseMapsForMonth,
  computeAccountBalances,
  computeCategoryBreakdown,
  computeMonthlyFinancialSummary,
} from "../metrics";
import type {
  FinanceAccountRow,
  FinanceBudgetGroupRow,
  FinanceBudgetRow,
  FinanceCategoryRow,
  FinanceContributionRow,
  FinanceInstallmentRow,
  FinanceInvoiceRow,
  FinancePaymentRow,
  FinanceTransactionRow,
} from "../types";

const accounts: FinanceAccountRow[] = [
  {
    id: "acc-bank",
    user_id: "u1",
    name: "Checking Account",
    account_type: "bank",
    fund_type: "free",
    initial_balance_cents: 100000, // R$ 1.000 initial
    initial_balance_date: "2026-12-01",
    is_active: true,
    notes: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  },
  {
    id: "acc-vr",
    user_id: "u1",
    name: "Meal Voucher (VR)",
    account_type: "meal_voucher",
    fund_type: "restricted",
    initial_balance_cents: null, // No initial balance -> recorded net flow only
    initial_balance_date: null,
    is_active: true,
    notes: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  },
];

const categories: FinanceCategoryRow[] = [
  {
    id: "cat-salary",
    user_id: "u1",
    name: "Salary",
    nature: "income",
    icon: null,
    color: null,
    default_budget_group: null,
    is_archived: false,
    sort_order: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "cat-benefits",
    user_id: "u1",
    name: "Benefits",
    nature: "income",
    icon: null,
    color: null,
    default_budget_group: null,
    is_archived: false,
    sort_order: 2,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "cat-meals",
    user_id: "u1",
    name: "Meals",
    nature: "expense",
    icon: null,
    color: null,
    default_budget_group: null,
    is_archived: false,
    sort_order: 3,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "cat-shopping",
    user_id: "u1",
    name: "Shopping",
    nature: "expense",
    icon: null,
    color: null,
    default_budget_group: null,
    is_archived: false,
    sort_order: 4,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
];

describe("finance metrics & isolation engine", () => {
  it("isolates restricted VR expense from free funds, avoids double counting R$ 600/3 card purchase, and tracks contribution cash impact", () => {
    const transactions: FinanceTransactionRow[] = [
      // Free salary R$ 3.000
      {
        id: "tx-sal",
        user_id: "u1",
        kind: "recurring_occurrence",
        nature: "income",
        description: "Salary",
        amount_cents: 300000,
        expected_amount_cents: 300000,
        category_id: "cat-salary",
        account_id: "acc-bank",
        competence_month: "2026-12",
        transaction_date: "2026-12-05",
        due_date: "2026-12-05",
        settlement_date: "2026-12-05",
        settled_at: "2026-12-05T10:00:00Z",
        status: "settled",
        payment_method: "bank_transfer",
        recurring_rule_id: "r1",
        recurring_period_key: "2026-12",
        is_overridden: false,
        transfer_group_id: null,
        related_transaction_id: null,
        related_purchase_id: null,
        cancelled_at: null,
        cancellation_reason: null,
        notes: null,
        idempotency_key: null,
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-05T10:00:00Z",
      },
      // Restricted VR credit R$ 800
      {
        id: "tx-vr-in",
        user_id: "u1",
        kind: "recurring_occurrence",
        nature: "income",
        description: "Meal Voucher Credit",
        amount_cents: 80000,
        expected_amount_cents: 80000,
        category_id: "cat-benefits",
        account_id: "acc-vr",
        competence_month: "2026-12",
        transaction_date: "2026-12-01",
        due_date: "2026-12-01",
        settlement_date: "2026-12-01",
        settled_at: "2026-12-01T09:00:00Z",
        status: "settled",
        payment_method: "benefit",
        recurring_rule_id: "r2",
        recurring_period_key: "2026-12",
        is_overridden: false,
        transfer_group_id: null,
        related_transaction_id: null,
        related_purchase_id: null,
        cancelled_at: null,
        cancellation_reason: null,
        notes: null,
        idempotency_key: null,
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T09:00:00Z",
      },
      // Restricted VR expense R$ 50 -> must reduce ONLY VR, NEVER free cash
      {
        id: "tx-vr-out",
        user_id: "u1",
        kind: "standard",
        nature: "expense",
        description: "Lunch",
        amount_cents: 5000,
        expected_amount_cents: null,
        category_id: "cat-meals",
        account_id: "acc-vr",
        competence_month: "2026-12",
        transaction_date: "2026-12-10",
        due_date: "2026-12-10",
        settlement_date: "2026-12-10",
        settled_at: "2026-12-10T12:00:00Z",
        status: "settled",
        payment_method: "benefit",
        recurring_rule_id: null,
        recurring_period_key: null,
        is_overridden: false,
        transfer_group_id: null,
        related_transaction_id: null,
        related_purchase_id: null,
        cancelled_at: null,
        cancellation_reason: null,
        notes: null,
        idempotency_key: null,
        created_at: "2026-12-10T12:00:00Z",
        updated_at: "2026-12-10T12:00:00Z",
      },
    ];

    // R$ 600 purchase in 3 installments of R$ 200 (Dec, Jan, Feb)
    const invoices: FinanceInvoiceRow[] = [
      {
        id: "inv-dec",
        user_id: "u1",
        card_id: "card-1",
        billing_month: "2026-12",
        closing_date: "2026-11-25",
        due_date: "2026-12-15",
        created_at: "2026-11-01T00:00:00Z",
        updated_at: "2026-11-01T00:00:00Z",
      },
    ];

    const installments: FinanceInstallmentRow[] = [
      {
        id: "inst-dec",
        user_id: "u1",
        purchase_id: "p-600",
        card_id: "card-1",
        invoice_id: "inv-dec",
        category_id: "cat-shopping",
        installment_number: 1,
        installment_total: 3,
        billing_month: "2026-12",
        due_date: "2026-12-15",
        amount_cents: 20000,
        paid_amount_cents: 20000,
        status: "settled",
        settled_at: "2026-12-15T10:00:00Z",
        notes: null,
        created_at: "2026-11-20T00:00:00Z",
        updated_at: "2026-12-15T10:00:00Z",
      },
      {
        id: "inst-jan",
        user_id: "u1",
        purchase_id: "p-600",
        card_id: "card-1",
        invoice_id: "inv-jan",
        category_id: "cat-shopping",
        installment_number: 2,
        installment_total: 3,
        billing_month: "2027-01",
        due_date: "2027-01-15",
        amount_cents: 20000,
        paid_amount_cents: 0,
        status: "pending",
        settled_at: null,
        notes: null,
        created_at: "2026-11-20T00:00:00Z",
        updated_at: "2026-11-20T00:00:00Z",
      },
      {
        id: "inst-feb",
        user_id: "u1",
        purchase_id: "p-600",
        card_id: "card-1",
        invoice_id: "inv-feb",
        category_id: "cat-shopping",
        installment_number: 3,
        installment_total: 3,
        billing_month: "2027-02",
        due_date: "2027-02-15",
        amount_cents: 20000,
        paid_amount_cents: 0,
        status: "pending",
        settled_at: null,
        notes: null,
        created_at: "2026-11-20T00:00:00Z",
        updated_at: "2026-11-20T00:00:00Z",
      },
    ];

    // Paying December invoice of R$ 200 reduces cash by R$ 200 ONCE (never R$ 400!)
    const payments: FinancePaymentRow[] = [
      {
        id: "pay-dec",
        user_id: "u1",
        invoice_id: "inv-dec",
        card_id: "card-1",
        account_id: "acc-bank",
        amount_cents: 20000,
        payment_date: "2026-12-15",
        allocation_mode: "full",
        status: "active",
        reversed_at: null,
        reversal_reason: null,
        notes: null,
        idempotency_key: null,
        created_at: "2026-12-15T10:00:00Z",
        updated_at: "2026-12-15T10:00:00Z",
      },
    ];

    // Contribution of R$ 200 reduces free cash and counts in allocation, NOT consumption expense
    const budget: FinanceBudgetRow = {
      id: "b1",
      user_id: "u1",
      month_key: "2026-12",
      base_mode: "planned_free_income",
      manual_base_cents: null,
      snapshot_base_cents: null,
      closed_at: null,
      notes: null,
      created_at: "2026-12-01T00:00:00Z",
      updated_at: "2026-12-01T00:00:00Z",
    };
    const groups: FinanceBudgetGroupRow[] = [
      {
        id: "g-inv",
        budget_id: "b1",
        user_id: "u1",
        name: "Reserve",
        percentage_bps: 2000, // 20% of 3.000 = R$ 600
        group_type: "allocation",
        sort_order: 1,
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
      },
    ];
    const contributions: FinanceContributionRow[] = [
      {
        id: "c-200",
        user_id: "u1",
        account_id: "acc-bank",
        budget_group_id: "g-inv",
        goal_id: null,
        competence_month: "2026-12",
        contribution_date: "2026-12-12",
        direction: "contribution",
        amount_cents: 20000,
        status: "settled",
        description: "Emergency reserve",
        related_contribution_id: null,
        notes: null,
        idempotency_key: null,
        created_at: "2026-12-12T10:00:00Z",
        updated_at: "2026-12-12T10:00:00Z",
      },
    ];

    const balances = computeAccountBalances({
      accounts,
      transactions,
      payments,
      contributions,
    });

    // Checking Account: initial R$ 1.000 + R$ 3.000 salary - R$ 200 invoice - R$ 200 contribution = R$ 3.600
    expect(balances.hasCompleteInitialBalance).toBe(true);
    expect(balances.availableFreeBalanceCents).toBe(360000);
    // Restricted VR: no initial balance -> currentBalanceCents null, recorded net flow = +800 - 50 = R$ 750
    expect(balances.restrictedBalanceCents).toBeNull();
    expect(balances.restrictedRecordedNetFlowCents).toBe(75000);

    const budgetView = computeBudgetMonthView({
      monthKey: "2026-12",
      budget,
      groups,
      links: [],
      categories,
      freeCommittedExpensesByCategory: new Map([["cat-shopping", 20000]]),
      freePaidExpensesByCategory: new Map(),
      contributions,
      plannedFreeIncomeCents: 300000,
      receivedFreeIncomeCents: 300000,
    });

    const summary = computeMonthlyFinancialSummary({
      monthKey: "2026-12",
      accounts,
      transactions,
      invoices,
      installments,
      payments,
      contributions,
      budgetView,
      balances,
    });

    // Free planned income = 3.000 (VR 800 NOT included)
    expect(summary.plannedFreeIncomeCents).toBe(300000);
    expect(summary.plannedBenefitsCents).toBe(80000);
    // Card committed in Dec = R$ 200 (NOT 600 or 800!)
    expect(summary.committedFreeCardCents).toBe(20000);
    expect(summary.committedFreeExpensesCents).toBe(20000);
    // Future card balance after Dec = R$ 400 (Jan 200 + Feb 200)
    expect(summary.futureCardCommitmentsCents).toBe(40000);
    // Planned result = 3.000 - 200 expenses - 600 planned allocation = R$ 2.200
    expect(summary.plannedFreeResultCents).toBe(220000);

    // Cash outflow: R$ 200 invoice payment + R$ 200 contribution (NOT +200 settled installment!)
    expect(summary.paidFreeExpensesCents).toBe(20000);
    expect(summary.netContributionsCents).toBe(20000);
    expect(summary.realizedFreeCashFlowCents).toBe(260000); // 3000 - 200 - 200

    // Restricted VR spending tracked separately
    expect(summary.committedRestrictedExpensesCents).toBe(5000);
    expect(summary.paidRestrictedExpensesCents).toBe(5000);

    // Free category breakdown preserves card category (Shopping R$ 200) and excludes VR Meals
    const freeBreakdown = computeCategoryBreakdown({
      monthKey: "2026-12",
      fundType: "free",
      accounts,
      categories,
      transactions,
      installments,
    });
    expect(freeBreakdown).toHaveLength(1);
    expect(freeBreakdown[0]).toMatchObject({
      categoryId: "cat-shopping",
      amountCents: 20000,
      cardCents: 20000,
    });

    const expenseMaps = buildFreeExpenseMapsForMonth({
      monthKey: "2026-12",
      accounts,
      transactions,
      installments,
    });
    expect(expenseMaps.committedByCategory.get("cat-shopping")).toBe(20000);
    expect(expenseMaps.paidDirectByCategory.get("cat-shopping")).toBe(20000);
  });

  it("attributes late payments to cash of the settlement month while keeping competence in the original month, and ignores transfers in income/expense totals", () => {
    const transactions: FinanceTransactionRow[] = [
      // Expense due in November (competence 2026-11), paid late in December (settlement 2026-12-04)
      {
        id: "tx-late",
        user_id: "u1",
        kind: "standard",
        nature: "expense",
        description: "Internet Bill",
        amount_cents: 12000,
        expected_amount_cents: null,
        category_id: "cat-shopping",
        account_id: "acc-bank",
        competence_month: "2026-11",
        transaction_date: "2026-11-20",
        due_date: "2026-11-25",
        settlement_date: "2026-12-04",
        settled_at: "2026-12-04T10:00:00Z",
        status: "settled",
        payment_method: "pix",
        recurring_rule_id: null,
        recurring_period_key: null,
        is_overridden: false,
        transfer_group_id: null,
        related_transaction_id: null,
        related_purchase_id: null,
        cancelled_at: null,
        cancellation_reason: null,
        notes: null,
        idempotency_key: null,
        created_at: "2026-11-20T00:00:00Z",
        updated_at: "2026-12-04T10:00:00Z",
      },
      // Internal transfer pair (must NOT inflate income or expenses!)
      {
        id: "tr-out",
        user_id: "u1",
        kind: "transfer",
        nature: "expense",
        description: "Move to cash",
        amount_cents: 30000,
        expected_amount_cents: null,
        category_id: null,
        account_id: "acc-bank",
        competence_month: "2026-12",
        transaction_date: "2026-12-06",
        due_date: null,
        settlement_date: "2026-12-06",
        settled_at: "2026-12-06T10:00:00Z",
        status: "settled",
        payment_method: "bank_transfer",
        recurring_rule_id: null,
        recurring_period_key: null,
        is_overridden: false,
        transfer_group_id: "grp-1",
        related_transaction_id: null,
        related_purchase_id: null,
        cancelled_at: null,
        cancellation_reason: null,
        notes: null,
        idempotency_key: null,
        created_at: "2026-12-06T10:00:00Z",
        updated_at: "2026-12-06T10:00:00Z",
      },
    ];

    const balances = computeAccountBalances({
      accounts,
      transactions,
      payments: [],
      contributions: [],
    });

    const emptyBudget = computeBudgetMonthView({
      monthKey: "2026-12",
      budget: null,
      groups: [],
      links: [],
      categories,
      freeCommittedExpensesByCategory: new Map(),
      freePaidExpensesByCategory: new Map(),
      contributions: [],
      plannedFreeIncomeCents: 0,
      receivedFreeIncomeCents: 0,
    });

    const novSummary = computeMonthlyFinancialSummary({
      monthKey: "2026-11",
      accounts,
      transactions,
      invoices: [],
      installments: [],
      payments: [],
      contributions: [],
      budgetView: emptyBudget,
      balances,
    });
    const decSummary = computeMonthlyFinancialSummary({
      monthKey: "2026-12",
      accounts,
      transactions,
      invoices: [],
      installments: [],
      payments: [],
      contributions: [],
      budgetView: emptyBudget,
      balances,
    });

    // November has competence R$ 120, cash paid R$ 0
    expect(novSummary.committedFreeExpensesCents).toBe(12000);
    expect(novSummary.paidFreeExpensesCents).toBe(0);

    // December has competence R$ 0 (transfer excluded!), cash paid R$ 120 (late payment!)
    expect(decSummary.committedFreeExpensesCents).toBe(0);
    expect(decSummary.paidFreeExpensesCents).toBe(12000);
    expect(decSummary.plannedFreeIncomeCents).toBe(0);
  });
});
