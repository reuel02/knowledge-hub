import { computePercentageTargetCents } from "./money";
import type {
  BudgetBaseMode,
  BudgetMonthView,
  BudgetSliceView,
  FinanceBudgetCategoryLinkRow,
  FinanceBudgetGroupRow,
  FinanceBudgetRow,
  FinanceCategoryRow,
  FinanceContributionRow,
  FinanceGoalRow,
  GoalProgressView,
  UnclassifiedCategorySpend,
} from "./types";

export function validateBudgetGroupsTotal(
  groups: ReadonlyArray<Pick<FinanceBudgetGroupRow, "percentage_bps">>,
): { valid: boolean; totalBps: number; unallocatedBps: number } {
  const totalBps = groups.reduce((sum, g) => sum + g.percentage_bps, 0);
  return {
    valid: totalBps <= 10_000,
    totalBps,
    unallocatedBps: Math.max(10_000 - totalBps, 0),
  };
}

export function resolveBudgetBaseCents(input: {
  budget: FinanceBudgetRow | null;
  plannedFreeIncomeCents: number;
  receivedFreeIncomeCents: number;
}): {
  baseMode: BudgetBaseMode;
  effectiveBaseCents: number;
  isClosedSnapshot: boolean;
} {
  const budget = input.budget;
  if (!budget) {
    return {
      baseMode: "planned_free_income",
      effectiveBaseCents: Math.max(input.plannedFreeIncomeCents, 0),
      isClosedSnapshot: false,
    };
  }

  if (budget.closed_at !== null && budget.snapshot_base_cents !== null) {
    return {
      baseMode: budget.base_mode,
      effectiveBaseCents: Math.max(budget.snapshot_base_cents, 0),
      isClosedSnapshot: true,
    };
  }

  if (budget.base_mode === "manual") {
    return {
      baseMode: "manual",
      effectiveBaseCents: Math.max(budget.manual_base_cents ?? 0, 0),
      isClosedSnapshot: false,
    };
  }

  if (budget.base_mode === "received_free_income") {
    return {
      baseMode: "received_free_income",
      effectiveBaseCents: Math.max(input.receivedFreeIncomeCents, 0),
      isClosedSnapshot: false,
    };
  }

  return {
    baseMode: "planned_free_income",
    effectiveBaseCents: Math.max(input.plannedFreeIncomeCents, 0),
    isClosedSnapshot: false,
  };
}

export function computeBudgetMonthView(input: {
  monthKey: string;
  budget: FinanceBudgetRow | null;
  groups: FinanceBudgetGroupRow[];
  links: FinanceBudgetCategoryLinkRow[];
  categories: FinanceCategoryRow[];
  freeCommittedExpensesByCategory: Map<string, number>;
  freePaidExpensesByCategory: Map<string, number>;
  contributions: FinanceContributionRow[];
  plannedFreeIncomeCents: number;
  receivedFreeIncomeCents: number;
}): BudgetMonthView {
  const { baseMode, effectiveBaseCents, isClosedSnapshot } =
    resolveBudgetBaseCents({
      budget: input.budget,
      plannedFreeIncomeCents: input.plannedFreeIncomeCents,
      receivedFreeIncomeCents: input.receivedFreeIncomeCents,
    });

  const sortedGroups = input.groups
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));

  const categoryById = new Map(input.categories.map((c) => [c.id, c]));
  const assignedCategoryIds = new Set<string>();

  const settledMonthContributions = input.contributions.filter(
    (c) =>
      c.status === "settled" && c.competence_month === input.monthKey,
  );

  const slices: BudgetSliceView[] = sortedGroups.map((group) => {
    const targetCents = computePercentageTargetCents(
      effectiveBaseCents,
      group.percentage_bps,
    );

    const groupLinks = input.links.filter(
      (link) => link.budget_group_id === group.id,
    );
    const linkedCategoryIds = groupLinks.map((l) => l.category_id);
    const linkedCategoryNames = linkedCategoryIds
      .map((id) => categoryById.get(id)?.name)
      .filter((name): name is string => Boolean(name));

    if (group.group_type === "expense_limit") {
      for (const catId of linkedCategoryIds) {
        assignedCategoryIds.add(catId);
      }

      const committedCents = linkedCategoryIds.reduce(
        (sum, catId) =>
          sum + (input.freeCommittedExpensesByCategory.get(catId) ?? 0),
        0,
      );
      const paidCents = linkedCategoryIds.reduce(
        (sum, catId) =>
          sum + (input.freePaidExpensesByCategory.get(catId) ?? 0),
        0,
      );
      const availableToSpendCents = targetCents - committedCents;
      const consumedPercent =
        targetCents > 0
          ? Math.round((committedCents / targetCents) * 100)
          : committedCents > 0
            ? 100
            : 0;

      return {
        group,
        targetCents,
        linkedCategoryIds,
        linkedCategoryNames,
        committedCents,
        paidCents,
        availableToSpendCents,
        consumedPercent,
        isExceeded: committedCents > targetCents,
        contributedCents: 0,
        remainingToGoalCents: 0,
        achievedPercent: 0,
        isGoalReached: false,
      };
    }

    // Allocation / Reserve / Investment slice
    const contributedCents = settledMonthContributions
      .filter((c) => c.budget_group_id === group.id)
      .reduce(
        (sum, c) =>
          sum + (c.direction === "contribution" ? c.amount_cents : -c.amount_cents),
        0,
      );

    const safeContributed = Math.max(contributedCents, 0);
    const remainingToGoalCents = Math.max(targetCents - contributedCents, 0);
    const achievedPercent =
      targetCents > 0 ? Math.round((safeContributed / targetCents) * 100) : 0;

    return {
      group,
      targetCents,
      linkedCategoryIds: [],
      linkedCategoryNames: [],
      committedCents: 0,
      paidCents: 0,
      availableToSpendCents: 0,
      consumedPercent: 0,
      isExceeded: false,
      contributedCents,
      remainingToGoalCents,
      achievedPercent,
      isGoalReached: targetCents > 0 && contributedCents >= targetCents,
    };
  });

  const totalAllocatedBps = sortedGroups.reduce(
    (sum, g) => sum + g.percentage_bps,
    0,
  );
  const totalAllocatedCents = slices.reduce((sum, s) => sum + s.targetCents, 0);
  const unallocatedBps = Math.max(10_000 - totalAllocatedBps, 0);
  const unallocatedCents = Math.max(effectiveBaseCents - totalAllocatedCents, 0);

  const unclassifiedCategories: UnclassifiedCategorySpend[] = [];
  let unclassifiedExpensesCents = 0;
  let unclassifiedPaidExpensesCents = 0;

  for (const [catId, committedCents] of input.freeCommittedExpensesByCategory.entries()) {
    if (assignedCategoryIds.has(catId)) continue;
    const paidCents = input.freePaidExpensesByCategory.get(catId) ?? 0;
    if (committedCents <= 0 && paidCents <= 0) continue;

    unclassifiedExpensesCents += committedCents;
    unclassifiedPaidExpensesCents += paidCents;
    unclassifiedCategories.push({
      categoryId: catId,
      categoryName: categoryById.get(catId)?.name ?? "Uncategorized",
      committedCents,
      paidCents,
    });
  }

  for (const [catId, paidCents] of input.freePaidExpensesByCategory.entries()) {
    if (assignedCategoryIds.has(catId)) continue;
    if (input.freeCommittedExpensesByCategory.has(catId)) continue;
    if (paidCents <= 0) continue;

    unclassifiedPaidExpensesCents += paidCents;
    unclassifiedCategories.push({
      categoryId: catId,
      categoryName: categoryById.get(catId)?.name ?? "Uncategorized",
      committedCents: 0,
      paidCents,
    });
  }

  unclassifiedCategories.sort((a, b) => b.committedCents - a.committedCents);

  return {
    budget: input.budget,
    monthKey: input.monthKey,
    baseMode,
    effectiveBaseCents,
    isClosedSnapshot,
    totalAllocatedBps,
    totalAllocatedCents,
    unallocatedBps,
    unallocatedCents,
    slices,
    unclassifiedExpensesCents,
    unclassifiedPaidExpensesCents,
    unclassifiedCategories,
  };
}

export function computeGoalProgressView(input: {
  monthKey: string;
  goals: FinanceGoalRow[];
  categories: FinanceCategoryRow[];
  groups: FinanceBudgetGroupRow[];
  links: FinanceBudgetCategoryLinkRow[];
  freeCommittedExpensesByCategory: Map<string, number>;
  contributions: FinanceContributionRow[];
}): GoalProgressView[] {
  const categoryById = new Map(input.categories.map((c) => [c.id, c]));
  const groupById = new Map(input.groups.map((g) => [g.id, g]));

  const settledMonthContributions = input.contributions.filter(
    (c) =>
      c.status === "settled" && c.competence_month === input.monthKey,
  );

  return input.goals
    .filter((g) => g.month_key === input.monthKey)
    .map((goal) => {
      const categoryName = goal.category_id
        ? categoryById.get(goal.category_id)?.name ?? null
        : null;
      const budgetGroupName = goal.budget_group_id
        ? groupById.get(goal.budget_group_id)?.name ?? null
        : null;

      let currentAmountCents = 0;

      if (goal.tracking_mode === "manual") {
        // Never add linked records onto manual mode so events are never double-counted
        currentAmountCents = goal.manual_progress_cents;
      } else if (goal.goal_type === "save_or_invest") {
        const directGoalContribs = settledMonthContributions.filter(
          (c) => c.goal_id === goal.id,
        );
        const groupContribs =
          goal.budget_group_id !== null
            ? settledMonthContributions.filter(
                (c) =>
                  c.budget_group_id === goal.budget_group_id &&
                  c.goal_id !== goal.id,
              )
            : [];

        const seenIds = new Set<string>();
        for (const contrib of [...directGoalContribs, ...groupContribs]) {
          if (seenIds.has(contrib.id)) continue;
          seenIds.add(contrib.id);
          currentAmountCents +=
            contrib.direction === "contribution"
              ? contrib.amount_cents
              : -contrib.amount_cents;
        }
        currentAmountCents = Math.max(currentAmountCents, 0);
      } else {
        // spending_limit linked to category or budget group
        if (goal.category_id) {
          currentAmountCents =
            input.freeCommittedExpensesByCategory.get(goal.category_id) ?? 0;
        } else if (goal.budget_group_id) {
          const groupCategoryIds = input.links
            .filter((l) => l.budget_group_id === goal.budget_group_id)
            .map((l) => l.category_id);
          currentAmountCents = groupCategoryIds.reduce(
            (sum, catId) =>
              sum + (input.freeCommittedExpensesByCategory.get(catId) ?? 0),
            0,
          );
        }
      }

      const remainingAmountCents = Math.max(
        goal.target_amount_cents - currentAmountCents,
        0,
      );
      const percentage =
        goal.target_amount_cents > 0
          ? Math.round((currentAmountCents / goal.target_amount_cents) * 100)
          : 0;

      const isAchieved =
        goal.goal_type === "save_or_invest"
          ? currentAmountCents >= goal.target_amount_cents
          : currentAmountCents <= goal.target_amount_cents;

      const isExceeded =
        goal.goal_type === "spending_limit" &&
        currentAmountCents > goal.target_amount_cents;

      return {
        goal,
        categoryName,
        budgetGroupName,
        currentAmountCents,
        remainingAmountCents,
        percentage,
        isAchieved,
        isExceeded,
      };
    });
}
