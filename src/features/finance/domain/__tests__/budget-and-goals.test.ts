import { describe, expect, it } from "vitest";
import {
  computeBudgetMonthView,
  computeGoalProgressView,
  validateBudgetGroupsTotal,
} from "../budget-and-goals";
import { saveBudgetSchema } from "../validation";
import type {
  FinanceBudgetCategoryLinkRow,
  FinanceBudgetGroupRow,
  FinanceBudgetRow,
  FinanceCategoryRow,
  FinanceContributionRow,
  FinanceGoalRow,
} from "../types";

const categories: FinanceCategoryRow[] = [
  {
    id: "cat-housing",
    user_id: "u1",
    name: "Housing",
    nature: "expense",
    icon: null,
    color: null,
    default_budget_group: "Fixed",
    is_archived: false,
    sort_order: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "cat-leisure",
    user_id: "u1",
    name: "Leisure",
    nature: "expense",
    icon: null,
    color: null,
    default_budget_group: "Leisure",
    is_archived: false,
    sort_order: 2,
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
    sort_order: 3,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
];

describe("finance percentage budget & goals", () => {
  it("computes R$ 3.000 free base with 20% allocation = R$ 600 and tracks unallocated remainder", () => {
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
        id: "g-fixed",
        budget_id: "b1",
        user_id: "u1",
        name: "Fixed Expenses",
        percentage_bps: 5000, // 50% = R$ 1.500
        group_type: "expense_limit",
        sort_order: 1,
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
      },
      {
        id: "g-invest",
        budget_id: "b1",
        user_id: "u1",
        name: "Investments",
        percentage_bps: 2000, // 20% = R$ 600
        group_type: "allocation",
        sort_order: 2,
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
      },
      {
        id: "g-leisure",
        budget_id: "b1",
        user_id: "u1",
        name: "Leisure",
        percentage_bps: 1500, // 15% = R$ 450
        group_type: "expense_limit",
        sort_order: 3,
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
      },
    ];

    const links: FinanceBudgetCategoryLinkRow[] = [
      {
        id: "l1",
        budget_id: "b1",
        budget_group_id: "g-fixed",
        category_id: "cat-housing",
        user_id: "u1",
        created_at: "2026-12-01T00:00:00Z",
      },
      {
        id: "l2",
        budget_id: "b1",
        budget_group_id: "g-leisure",
        category_id: "cat-leisure",
        user_id: "u1",
        created_at: "2026-12-01T00:00:00Z",
      },
    ];

    const contributions: FinanceContributionRow[] = [
      {
        id: "c1",
        user_id: "u1",
        account_id: "acc-free",
        budget_group_id: "g-invest",
        goal_id: null,
        competence_month: "2026-12",
        contribution_date: "2026-12-10",
        direction: "contribution",
        amount_cents: 20000, // R$ 200
        status: "settled",
        description: "Reserve deposit",
        related_contribution_id: null,
        notes: null,
        idempotency_key: null,
        created_at: "2026-12-10T10:00:00Z",
        updated_at: "2026-12-10T10:00:00Z",
      },
    ];

    const committedMap = new Map<string, number>([
      ["cat-housing", 120000],
      ["cat-leisure", 50000], // Exceeds R$ 450 limit
      ["cat-shopping", 10000], // Unclassified
    ]);
    const paidMap = new Map<string, number>([
      ["cat-housing", 120000],
      ["cat-leisure", 30000],
      ["cat-shopping", 10000],
    ]);

    const view = computeBudgetMonthView({
      monthKey: "2026-12",
      budget,
      groups,
      links,
      categories,
      freeCommittedExpensesByCategory: committedMap,
      freePaidExpensesByCategory: paidMap,
      contributions,
      plannedFreeIncomeCents: 300000, // R$ 3.000 free (excludes VR/VA)
      receivedFreeIncomeCents: 300000,
    });

    expect(view.effectiveBaseCents).toBe(300000);
    expect(view.totalAllocatedBps).toBe(8500); // 85%
    expect(view.unallocatedBps).toBe(1500); // 15% unallocated
    expect(view.unallocatedCents).toBe(45000); // R$ 450 unallocated

    const investSlice = view.slices.find((s) => s.group.id === "g-invest");
    expect(investSlice).toMatchObject({
      targetCents: 60000, // 20% = R$ 600
      contributedCents: 20000,
      remainingToGoalCents: 40000,
      achievedPercent: 33,
      isGoalReached: false,
    });

    const leisureSlice = view.slices.find((s) => s.group.id === "g-leisure");
    expect(leisureSlice).toMatchObject({
      targetCents: 45000,
      committedCents: 50000,
      paidCents: 30000,
      availableToSpendCents: -5000,
      isExceeded: true,
    });

    expect(view.unclassifiedExpensesCents).toBe(10000);
    expect(view.unclassifiedCategories[0]?.categoryName).toBe("Shopping");
  });

  it("rejects percentage sums above 100% and duplicate category links", () => {
    expect(
      validateBudgetGroupsTotal([
        { percentage_bps: 6000 },
        { percentage_bps: 5000 },
      ]).valid,
    ).toBe(false);

    const invalidResult = saveBudgetSchema.safeParse({
      monthKey: "2026-12",
      baseMode: "planned_free_income",
      groups: [
        {
          name: "A",
          percentageBps: 6000,
          groupType: "expense_limit",
          categoryIds: [],
        },
        {
          name: "B",
          percentageBps: 5000,
          groupType: "allocation",
          categoryIds: [],
        },
      ],
    });
    expect(invalidResult.success).toBe(false);

    const dupCatResult = saveBudgetSchema.safeParse({
      monthKey: "2026-12",
      baseMode: "planned_free_income",
      groups: [
        {
          name: "A",
          percentageBps: 4000,
          groupType: "expense_limit",
          categoryIds: ["11111111-1111-4111-8111-111111111111"],
        },
        {
          name: "B",
          percentageBps: 4000,
          groupType: "expense_limit",
          categoryIds: ["11111111-1111-4111-8111-111111111111"],
        },
      ],
    });
    expect(dupCatResult.success).toBe(false);
  });

  it("tracks linked vs manual goals independently without double counting", () => {
    const goals: FinanceGoalRow[] = [
      {
        id: "goal-save",
        user_id: "u1",
        month_key: "2026-12",
        title: "Save R$ 300",
        goal_type: "save_or_invest",
        target_amount_cents: 30000,
        tracking_mode: "linked",
        category_id: null,
        budget_group_id: null,
        manual_progress_cents: 15000, // ignored in linked mode!
        notes: null,
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
      },
      {
        id: "goal-limit",
        user_id: "u1",
        month_key: "2026-12",
        title: "Limit Leisure to R$ 200",
        goal_type: "spending_limit",
        target_amount_cents: 20000,
        tracking_mode: "linked",
        category_id: "cat-leisure",
        budget_group_id: null,
        manual_progress_cents: 0,
        notes: null,
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
      },
    ];

    const contributions: FinanceContributionRow[] = [
      {
        id: "c-goal",
        user_id: "u1",
        account_id: "acc-free",
        budget_group_id: null,
        goal_id: "goal-save",
        competence_month: "2026-12",
        contribution_date: "2026-12-10",
        direction: "contribution",
        amount_cents: 20000,
        status: "settled",
        description: "Monthly savings",
        related_contribution_id: null,
        notes: null,
        idempotency_key: null,
        created_at: "2026-12-10T00:00:00Z",
        updated_at: "2026-12-10T00:00:00Z",
      },
    ];

    const progress = computeGoalProgressView({
      monthKey: "2026-12",
      goals,
      categories,
      groups: [],
      links: [],
      freeCommittedExpensesByCategory: new Map([["cat-leisure", 25000]]),
      contributions,
    });

    expect(progress[0]).toMatchObject({
      currentAmountCents: 20000, // NOT 20000 + 15000
      remainingAmountCents: 10000,
      isAchieved: false,
    });
    expect(progress[1]).toMatchObject({
      currentAmountCents: 25000,
      isExceeded: true,
      isAchieved: false,
    });
  });
});
