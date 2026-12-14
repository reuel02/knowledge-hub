import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/supabase/server";
import {
  computeBudgetMonthView,
  computeGoalProgressView,
} from "../domain/budget-and-goals";
import { computeInstallmentProjection } from "../domain/credit-cards";
import { getFinanceTodayISO, getMonthKeyFromISODate } from "../domain/dates";
import {
  buildFreeExpenseMapsForMonth,
  buildUpcomingItems,
  computeAccountBalances,
  computeCategoryBreakdown,
  computeMonthlyFinancialSummary,
  computeMonthlyIncomeVsExpenseSeries,
  enrichTransactions,
} from "../domain/metrics";
import type {
  FinanceAccountRow,
  FinanceBudgetCategoryLinkRow,
  FinanceBudgetGroupRow,
  FinanceBudgetRow,
  FinanceCategoryRow,
  FinanceContributionRow,
  FinanceCreditCardRow,
  FinanceGoalRow,
  FinanceInstallmentRow,
  FinanceInvoiceRow,
  FinanceOverviewData,
  FinancePaymentRow,
  FinanceTransactionRow,
} from "../domain/types";
import { ensureRecurringOccurrencesForMonth } from "./recurring.service";

export async function getFinanceOverviewData(
  supabase: SupabaseClient,
  userId: string,
  monthKey: string,
  profileTimeZone: string,
): Promise<FinanceOverviewData> {
  await ensureRecurringOccurrencesForMonth(supabase, userId, monthKey);
  const todayISO = getFinanceTodayISO(profileTimeZone);

  const [
    accountsRes,
    categoriesRes,
    txRes,
    cardsRes,
    invoicesRes,
    installmentsRes,
    paymentsRes,
    budgetRes,
    goalsRes,
    contribRes,
  ] = await Promise.all([
    supabase
      .from("finance_accounts")
      .select("*")
      .eq("user_id", userId)
      .order("fund_type", { ascending: true })
      .order("is_active", { ascending: false })
      .order("name", { ascending: true })
      .returns<FinanceAccountRow[]>(),
    supabase
      .from("finance_categories")
      .select("*")
      .eq("user_id", userId)
      .order("nature", { ascending: true })
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true })
      .returns<FinanceCategoryRow[]>(),
    supabase
      .from("finance_transactions")
      .select("*")
      .eq("user_id", userId)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .returns<FinanceTransactionRow[]>(),
    supabase
      .from("finance_credit_cards")
      .select("*")
      .eq("user_id", userId)
      .order("name", { ascending: true })
      .returns<FinanceCreditCardRow[]>(),
    supabase
      .from("finance_invoices")
      .select("*")
      .eq("user_id", userId)
      .returns<FinanceInvoiceRow[]>(),
    supabase
      .from("finance_installments")
      .select("*")
      .eq("user_id", userId)
      .returns<FinanceInstallmentRow[]>(),
    supabase
      .from("finance_payments")
      .select("*")
      .eq("user_id", userId)
      .returns<FinancePaymentRow[]>(),
    supabase
      .from("finance_budgets")
      .select("*")
      .eq("user_id", userId)
      .eq("month_key", monthKey)
      .maybeSingle<FinanceBudgetRow>(),
    supabase
      .from("finance_goals")
      .select("*")
      .eq("user_id", userId)
      .eq("month_key", monthKey)
      .order("created_at", { ascending: true })
      .returns<FinanceGoalRow[]>(),
    supabase
      .from("finance_contributions")
      .select("*")
      .eq("user_id", userId)
      .returns<FinanceContributionRow[]>(),
  ]);

  for (const res of [
    accountsRes,
    categoriesRes,
    txRes,
    cardsRes,
    invoicesRes,
    installmentsRes,
    paymentsRes,
    budgetRes,
    goalsRes,
    contribRes,
  ]) {
    if (res.error) {
      throw new AppError(res.error.message, 500, "FINANCE_OVERVIEW_FETCH_FAILED");
    }
  }

  const accounts = accountsRes.data ?? [];
  const categories = categoriesRes.data ?? [];
  const transactions = txRes.data ?? [];
  const cards = cardsRes.data ?? [];
  const invoices = invoicesRes.data ?? [];
  const installments = installmentsRes.data ?? [];
  const payments = paymentsRes.data ?? [];
  const budget = budgetRes.data ?? null;
  const goalsRows = goalsRes.data ?? [];
  const contributions = contribRes.data ?? [];

  let groups: FinanceBudgetGroupRow[] = [];
  let links: FinanceBudgetCategoryLinkRow[] = [];

  if (budget) {
    const [groupsRes, linksRes] = await Promise.all([
      supabase
        .from("finance_budget_groups")
        .select("*")
        .eq("user_id", userId)
        .eq("budget_id", budget.id)
        .order("sort_order", { ascending: true })
        .returns<FinanceBudgetGroupRow[]>(),
      supabase
        .from("finance_budget_category_links")
        .select("*")
        .eq("user_id", userId)
        .eq("budget_id", budget.id)
        .returns<FinanceBudgetCategoryLinkRow[]>(),
    ]);

    if (groupsRes.error || linksRes.error) {
      throw new AppError("Failed to load budget slices.", 500, "BUDGET_FETCH_FAILED");
    }

    groups = groupsRes.data ?? [];
    links = linksRes.data ?? [];
  }

  const balances = computeAccountBalances({
    accounts,
    transactions,
    payments,
    contributions,
  });

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  let plannedFreeIncomeCents = 0;
  let receivedFreeIncomeCents = 0;

  for (const tx of transactions) {
    if (tx.status === "cancelled" || tx.kind === "transfer" || tx.nature !== "income") {
      continue;
    }
    const acc = accountById.get(tx.account_id);
    if (!acc || acc.fund_type !== "free") continue;

    if (tx.competence_month === monthKey) {
      plannedFreeIncomeCents += tx.amount_cents;
    }
    if (
      tx.status === "settled" &&
      tx.settlement_date !== null &&
      getMonthKeyFromISODate(tx.settlement_date) === monthKey
    ) {
      receivedFreeIncomeCents += tx.amount_cents;
    }
  }

  const { committedByCategory, paidDirectByCategory } =
    buildFreeExpenseMapsForMonth({
      monthKey,
      accounts,
      transactions,
      installments,
    });

  const budgetView = computeBudgetMonthView({
    monthKey,
    budget,
    groups,
    links,
    categories,
    freeCommittedExpensesByCategory: committedByCategory,
    freePaidExpensesByCategory: paidDirectByCategory,
    contributions,
    plannedFreeIncomeCents,
    receivedFreeIncomeCents,
  });

  const summary = computeMonthlyFinancialSummary({
    monthKey,
    accounts,
    transactions,
    invoices,
    installments,
    payments,
    contributions,
    budgetView,
    balances,
  });

  const goals = computeGoalProgressView({
    monthKey,
    goals: goalsRows,
    categories,
    groups,
    links,
    freeCommittedExpensesByCategory: committedByCategory,
    contributions,
  });

  const freeCategoryBreakdown = computeCategoryBreakdown({
    monthKey,
    fundType: "free",
    accounts,
    categories,
    transactions,
    installments,
  });

  const restrictedCategoryBreakdown = computeCategoryBreakdown({
    monthKey,
    fundType: "restricted",
    accounts,
    categories,
    transactions,
    installments,
  });

  const monthlySeries = computeMonthlyIncomeVsExpenseSeries({
    endMonthKey: monthKey,
    monthsCount: 6,
    accounts,
    transactions,
    installments,
    payments,
  });

  const installmentProjection = computeInstallmentProjection(
    installments,
    monthKey,
    6,
  );

  const upcomingItems = buildUpcomingItems({
    monthKey,
    todayISO,
    accounts,
    categories,
    transactions,
    cards,
    invoices,
    installments,
  });

  const recentTransactions = enrichTransactions({
    transactions: transactions
      .filter(
        (tx) =>
          tx.kind !== "transfer" &&
          (tx.competence_month === monthKey ||
            (tx.settlement_date !== null &&
              getMonthKeyFromISODate(tx.settlement_date) === monthKey)),
      )
      .slice(0, 10),
    accounts,
    categories,
    todayISO,
  });

  const hasAnyFinanceData =
    accounts.length > 0 ||
    categories.length > 0 ||
    transactions.length > 0 ||
    installments.length > 0;

  return {
    monthKey,
    todayISO,
    hasAnyFinanceData,
    summary,
    balances,
    budget: budgetView,
    goals,
    freeCategoryBreakdown,
    restrictedCategoryBreakdown,
    monthlySeries,
    installmentProjection,
    upcomingItems,
    recentTransactions,
    accounts,
    categories,
    cards,
  };
}
