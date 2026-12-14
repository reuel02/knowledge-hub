import { addMonthsToMonthKey, formatMonthKeyShort, getMonthKeyFromISODate } from "./dates";
import type {
  AccountBalancesSummary,
  AccountBalanceView,
  BudgetMonthView,
  CategoryBreakdownItem,
  DerivedTransactionStatus,
  FinanceAccountRow,
  FinanceCategoryRow,
  FinanceContributionRow,
  FinanceCreditCardRow,
  FinanceInstallmentRow,
  FinanceInvoiceRow,
  FinancePaymentRow,
  FinanceTransactionRow,
  FinanceTransactionView,
  MonthlyCashVsAccrualPoint,
  MonthlyFinancialSummary,
  RestrictedAccountMonthSummary,
  UpcomingItemView,
} from "./types";

export function deriveTransactionStatus(
  tx: Pick<FinanceTransactionRow, "status" | "due_date">,
  todayISO: string,
): DerivedTransactionStatus {
  if (tx.status === "pending" && tx.due_date && tx.due_date < todayISO) {
    return "overdue";
  }
  return tx.status;
}

export function computeAccountBalances(input: {
  accounts: FinanceAccountRow[];
  transactions: FinanceTransactionRow[];
  payments: FinancePaymentRow[];
  contributions: FinanceContributionRow[];
}): AccountBalancesSummary {
  const accountViews: AccountBalanceView[] = input.accounts.map((account) => {
    const hasInitialBalance =
      account.initial_balance_cents !== null &&
      account.initial_balance_date !== null;
    const refDate = account.initial_balance_date;

    let settledInflowCents = 0;
    let settledOutflowCents = 0;

    for (const tx of input.transactions) {
      if (tx.account_id !== account.id || tx.status !== "settled") continue;
      const effDate = tx.settlement_date ?? tx.transaction_date;
      if (hasInitialBalance && refDate && effDate < refDate) continue;

      if (tx.nature === "income") {
        settledInflowCents += tx.amount_cents;
      } else {
        settledOutflowCents += tx.amount_cents;
      }
    }

    for (const payment of input.payments) {
      if (payment.account_id !== account.id || payment.status !== "active") {
        continue;
      }
      if (hasInitialBalance && refDate && payment.payment_date < refDate) {
        continue;
      }
      settledOutflowCents += payment.amount_cents;
    }

    for (const contrib of input.contributions) {
      if (contrib.account_id !== account.id || contrib.status !== "settled") {
        continue;
      }
      if (hasInitialBalance && refDate && contrib.contribution_date < refDate) {
        continue;
      }
      if (contrib.direction === "contribution") {
        settledOutflowCents += contrib.amount_cents;
      } else {
        settledInflowCents += contrib.amount_cents;
      }
    }

    const recordedNetFlowCents = settledInflowCents - settledOutflowCents;
    const currentBalanceCents = hasInitialBalance
      ? (account.initial_balance_cents ?? 0) + recordedNetFlowCents
      : null;

    return {
      account,
      hasInitialBalance,
      currentBalanceCents,
      recordedNetFlowCents,
      settledInflowCents,
      settledOutflowCents,
    };
  });

  const freeAccounts = accountViews.filter(
    (v) => v.account.fund_type === "free",
  );
  const restrictedAccounts = accountViews.filter(
    (v) => v.account.fund_type === "restricted",
  );

  const activeFreeAccounts = freeAccounts.filter((v) => v.account.is_active);
  const hasCompleteInitialBalance =
    activeFreeAccounts.length > 0 &&
    activeFreeAccounts.every((v) => v.hasInitialBalance);

  const freeRecordedNetFlowCents = activeFreeAccounts.reduce(
    (sum, v) => sum + v.recordedNetFlowCents,
    0,
  );
  const availableFreeBalanceCents = hasCompleteInitialBalance
    ? activeFreeAccounts.reduce(
        (sum, v) => sum + (v.currentBalanceCents ?? 0),
        0,
      )
    : null;

  const activeRestricted = restrictedAccounts.filter((v) => v.account.is_active);
  const hasRestrictedInitial =
    activeRestricted.length > 0 &&
    activeRestricted.every((v) => v.hasInitialBalance);
  const restrictedRecordedNetFlowCents = activeRestricted.reduce(
    (sum, v) => sum + v.recordedNetFlowCents,
    0,
  );
  const restrictedBalanceCents = hasRestrictedInitial
    ? activeRestricted.reduce(
        (sum, v) => sum + (v.currentBalanceCents ?? 0),
        0,
      )
    : null;

  return {
    accounts: accountViews,
    freeAccounts,
    restrictedAccounts,
    hasCompleteInitialBalance,
    availableFreeBalanceCents,
    freeRecordedNetFlowCents,
    restrictedBalanceCents,
    restrictedRecordedNetFlowCents,
  };
}

export function buildFreeExpenseMapsForMonth(input: {
  monthKey: string;
  accounts: FinanceAccountRow[];
  transactions: FinanceTransactionRow[];
  installments: FinanceInstallmentRow[];
}): {
  committedByCategory: Map<string, number>;
  paidDirectByCategory: Map<string, number>;
} {
  const accountById = new Map(input.accounts.map((a) => [a.id, a]));
  const committedByCategory = new Map<string, number>();
  const paidDirectByCategory = new Map<string, number>();

  for (const tx of input.transactions) {
    if (tx.status === "cancelled" || tx.kind === "transfer") continue;
    if (tx.nature !== "expense" || !tx.category_id) continue;
    const acc = accountById.get(tx.account_id);
    if (!acc || acc.fund_type !== "free") continue;

    if (tx.competence_month === input.monthKey) {
      committedByCategory.set(
        tx.category_id,
        (committedByCategory.get(tx.category_id) ?? 0) + tx.amount_cents,
      );
    }

    if (
      tx.status === "settled" &&
      tx.settlement_date &&
      getMonthKeyFromISODate(tx.settlement_date) === input.monthKey
    ) {
      paidDirectByCategory.set(
        tx.category_id,
        (paidDirectByCategory.get(tx.category_id) ?? 0) + tx.amount_cents,
      );
    }
  }

  for (const inst of input.installments) {
    if (inst.status === "cancelled") continue;
    if (inst.billing_month !== input.monthKey) continue;
    committedByCategory.set(
      inst.category_id,
      (committedByCategory.get(inst.category_id) ?? 0) + inst.amount_cents,
    );
    if (inst.paid_amount_cents > 0) {
      paidDirectByCategory.set(
        inst.category_id,
        (paidDirectByCategory.get(inst.category_id) ?? 0) +
          inst.paid_amount_cents,
      );
    }
  }

  return { committedByCategory, paidDirectByCategory };
}

export function computeMonthlyFinancialSummary(input: {
  monthKey: string;
  accounts: FinanceAccountRow[];
  transactions: FinanceTransactionRow[];
  invoices: FinanceInvoiceRow[];
  installments: FinanceInstallmentRow[];
  payments: FinancePaymentRow[];
  contributions: FinanceContributionRow[];
  budgetView: BudgetMonthView;
  balances: AccountBalancesSummary;
}): MonthlyFinancialSummary {
  const accountById = new Map(input.accounts.map((a) => [a.id, a]));
  const balanceByAccountId = new Map(
    input.balances.accounts.map((b) => [b.account.id, b]),
  );

  let plannedFreeIncomeCents = 0;
  let committedFreeDirectFixedCents = 0;
  let committedFreeDirectVariableCents = 0;
  let committedFreeCardCents = 0;

  let receivedFreeIncomeCents = 0;
  let paidFreeDirectExpensesCents = 0;
  let paidCardInvoicesCents = 0;

  let plannedBenefitsCents = 0;
  let receivedBenefitsCents = 0;
  let committedRestrictedExpensesCents = 0;
  let paidRestrictedExpensesCents = 0;

  for (const tx of input.transactions) {
    if (tx.status === "cancelled" || tx.kind === "transfer") continue;
    const acc = accountById.get(tx.account_id);
    if (!acc) continue;

    const isFree = acc.fund_type === "free";
    const inCompetence = tx.competence_month === input.monthKey;
    const inCash =
      tx.status === "settled" &&
      tx.settlement_date !== null &&
      getMonthKeyFromISODate(tx.settlement_date) === input.monthKey;

    if (tx.nature === "income") {
      if (isFree) {
        if (inCompetence) plannedFreeIncomeCents += tx.amount_cents;
        if (inCash) receivedFreeIncomeCents += tx.amount_cents;
      } else {
        if (inCompetence) plannedBenefitsCents += tx.amount_cents;
        if (inCash) receivedBenefitsCents += tx.amount_cents;
      }
    } else {
      if (isFree) {
        if (inCompetence) {
          if (tx.kind === "recurring_occurrence") {
            committedFreeDirectFixedCents += tx.amount_cents;
          } else {
            committedFreeDirectVariableCents += tx.amount_cents;
          }
        }
        if (inCash) {
          paidFreeDirectExpensesCents += tx.amount_cents;
        }
      } else {
        if (inCompetence) committedRestrictedExpensesCents += tx.amount_cents;
        if (inCash) paidRestrictedExpensesCents += tx.amount_cents;
      }
    }
  }

  // Credit card installments count in accrual/competence of their billing_month.
  // Parent card purchase row is NEVER added, preventing double counting.
  let futureCardCommitmentsCents = 0;
  for (const inst of input.installments) {
    if (inst.status === "cancelled") continue;
    if (inst.billing_month === input.monthKey) {
      committedFreeCardCents += inst.amount_cents;
    } else if (inst.billing_month > input.monthKey) {
      futureCardCommitmentsCents += Math.max(
        inst.amount_cents - inst.paid_amount_cents,
        0,
      );
    }
  }

  // Invoice payments represent actual cash outflow on payment_date.
  // Settled installments are NOT added again to cash outflow.
  for (const payment of input.payments) {
    if (payment.status !== "active") continue;
    if (getMonthKeyFromISODate(payment.payment_date) === input.monthKey) {
      paidCardInvoicesCents += payment.amount_cents;
    }
  }

  const netContributionsCents = input.contributions
    .filter(
      (c) =>
        c.status === "settled" &&
        getMonthKeyFromISODate(c.contribution_date) === input.monthKey,
    )
    .reduce(
      (sum, c) =>
        sum + (c.direction === "contribution" ? c.amount_cents : -c.amount_cents),
      0,
    );

  const committedFreeExpensesCents =
    committedFreeDirectFixedCents +
    committedFreeDirectVariableCents +
    committedFreeCardCents;

  const paidFreeExpensesCents =
    paidFreeDirectExpensesCents + paidCardInvoicesCents;

  const plannedFreeAllocationsCents = input.budgetView.slices
    .filter((s) => s.group.group_type === "allocation")
    .reduce((sum, s) => sum + s.targetCents, 0);

  const plannedFreeResultCents =
    plannedFreeIncomeCents -
    committedFreeExpensesCents -
    plannedFreeAllocationsCents;

  const realizedFreeCashFlowCents =
    receivedFreeIncomeCents - paidFreeExpensesCents - netContributionsCents;

  // Pending invoices up through selected month
  let pendingInvoicesCount = 0;
  let pendingInvoicesCents = 0;
  for (const inv of input.invoices) {
    if (inv.billing_month > input.monthKey) continue;
    const invInsts = input.installments.filter(
      (i) => i.invoice_id === inv.id && i.status !== "cancelled",
    );
    const remaining = invInsts.reduce(
      (sum, i) => sum + Math.max(i.amount_cents - i.paid_amount_cents, 0),
      0,
    );
    if (remaining > 0) {
      pendingInvoicesCount += 1;
      pendingInvoicesCents += remaining;
    }
  }

  // Per-restricted-account summary
  const restrictedAccountsSummary: RestrictedAccountMonthSummary[] =
    input.accounts
      .filter((a) => a.fund_type === "restricted")
      .map((account) => {
        let plannedInflowCents = 0;
        let receivedInflowCents = 0;
        let committedSpentCents = 0;
        let paidSpentCents = 0;

        for (const tx of input.transactions) {
          if (
            tx.account_id !== account.id ||
            tx.status === "cancelled" ||
            tx.kind === "transfer"
          ) {
            continue;
          }
          const inComp = tx.competence_month === input.monthKey;
          const inCash =
            tx.status === "settled" &&
            tx.settlement_date !== null &&
            getMonthKeyFromISODate(tx.settlement_date) === input.monthKey;

          if (tx.nature === "income") {
            if (inComp) plannedInflowCents += tx.amount_cents;
            if (inCash) receivedInflowCents += tx.amount_cents;
          } else {
            if (inComp) committedSpentCents += tx.amount_cents;
            if (inCash) paidSpentCents += tx.amount_cents;
          }
        }

        const bal = balanceByAccountId.get(account.id);
        return {
          account,
          plannedInflowCents,
          receivedInflowCents,
          committedSpentCents,
          paidSpentCents,
          hasInitialBalance: bal?.hasInitialBalance ?? false,
          currentBalanceCents: bal?.currentBalanceCents ?? null,
          recordedNetFlowCents: bal?.recordedNetFlowCents ?? 0,
        };
      });

  return {
    monthKey: input.monthKey,
    plannedFreeIncomeCents,
    committedFreeDirectFixedCents,
    committedFreeDirectVariableCents,
    committedFreeCardCents,
    committedFreeExpensesCents,
    plannedFreeAllocationsCents,
    plannedFreeResultCents,
    receivedFreeIncomeCents,
    paidFreeDirectExpensesCents,
    paidCardInvoicesCents,
    paidFreeExpensesCents,
    netContributionsCents,
    realizedFreeCashFlowCents,
    plannedBenefitsCents,
    receivedBenefitsCents,
    committedRestrictedExpensesCents,
    paidRestrictedExpensesCents,
    restrictedAccountsSummary,
    pendingInvoicesCount,
    pendingInvoicesCents,
    futureCardCommitmentsCents,
  };
}

export function computeCategoryBreakdown(input: {
  monthKey: string;
  fundType: "free" | "restricted";
  accounts: FinanceAccountRow[];
  categories: FinanceCategoryRow[];
  transactions: FinanceTransactionRow[];
  installments: FinanceInstallmentRow[];
}): CategoryBreakdownItem[] {
  const accountById = new Map(input.accounts.map((a) => [a.id, a]));
  const categoryById = new Map(input.categories.map((c) => [c.id, c]));

  const directMap = new Map<string, number>();
  const cardMap = new Map<string, number>();

  for (const tx of input.transactions) {
    if (
      tx.status === "cancelled" ||
      tx.kind === "transfer" ||
      tx.nature !== "expense" ||
      !tx.category_id ||
      tx.competence_month !== input.monthKey
    ) {
      continue;
    }
    const acc = accountById.get(tx.account_id);
    if (!acc || acc.fund_type !== input.fundType) continue;

    directMap.set(
      tx.category_id,
      (directMap.get(tx.category_id) ?? 0) + tx.amount_cents,
    );
  }

  if (input.fundType === "free") {
    for (const inst of input.installments) {
      if (inst.status === "cancelled" || inst.billing_month !== input.monthKey) {
        continue;
      }
      cardMap.set(
        inst.category_id,
        (cardMap.get(inst.category_id) ?? 0) + inst.amount_cents,
      );
    }
  }

  const allCategoryIds = new Set([...directMap.keys(), ...cardMap.keys()]);
  let grandTotal = 0;
  for (const id of allCategoryIds) {
    grandTotal += (directMap.get(id) ?? 0) + (cardMap.get(id) ?? 0);
  }

  const items: CategoryBreakdownItem[] = [];
  for (const catId of allCategoryIds) {
    const directCents = directMap.get(catId) ?? 0;
    const cardCents = cardMap.get(catId) ?? 0;
    const amountCents = directCents + cardCents;
    if (amountCents <= 0) continue;

    const cat = categoryById.get(catId);
    items.push({
      categoryId: catId,
      categoryName: cat?.name ?? "Other",
      color: cat?.color ?? null,
      amountCents,
      percentage: grandTotal > 0 ? Math.round((amountCents / grandTotal) * 100) : 0,
      directCents,
      cardCents,
    });
  }

  return items.sort((a, b) => b.amountCents - a.amountCents);
}

export function computeMonthlyIncomeVsExpenseSeries(input: {
  endMonthKey: string;
  monthsCount?: number;
  accounts: FinanceAccountRow[];
  transactions: FinanceTransactionRow[];
  installments: FinanceInstallmentRow[];
  payments: FinancePaymentRow[];
}): MonthlyCashVsAccrualPoint[] {
  const count = input.monthsCount ?? 6;
  const accountById = new Map(input.accounts.map((a) => [a.id, a]));
  const series: MonthlyCashVsAccrualPoint[] = [];

  for (let offset = -(count - 1); offset <= 0; offset++) {
    const monthKey = addMonthsToMonthKey(input.endMonthKey, offset);
    let plannedIncomeCents = 0;
    let receivedIncomeCents = 0;
    let committedExpensesCents = 0;
    let paidExpensesCents = 0;

    for (const tx of input.transactions) {
      if (tx.status === "cancelled" || tx.kind === "transfer") continue;
      const acc = accountById.get(tx.account_id);
      if (!acc || acc.fund_type !== "free") continue;

      const inComp = tx.competence_month === monthKey;
      const inCash =
        tx.status === "settled" &&
        tx.settlement_date !== null &&
        getMonthKeyFromISODate(tx.settlement_date) === monthKey;

      if (tx.nature === "income") {
        if (inComp) plannedIncomeCents += tx.amount_cents;
        if (inCash) receivedIncomeCents += tx.amount_cents;
      } else {
        if (inComp) committedExpensesCents += tx.amount_cents;
        if (inCash) paidExpensesCents += tx.amount_cents;
      }
    }

    for (const inst of input.installments) {
      if (inst.status !== "cancelled" && inst.billing_month === monthKey) {
        committedExpensesCents += inst.amount_cents;
      }
    }

    for (const payment of input.payments) {
      if (
        payment.status === "active" &&
        getMonthKeyFromISODate(payment.payment_date) === monthKey
      ) {
        paidExpensesCents += payment.amount_cents;
      }
    }

    series.push({
      monthKey,
      label: formatMonthKeyShort(monthKey),
      plannedIncomeCents,
      receivedIncomeCents,
      committedExpensesCents,
      paidExpensesCents,
    });
  }

  return series;
}

export function buildUpcomingItems(input: {
  monthKey: string;
  todayISO: string;
  accounts: FinanceAccountRow[];
  categories: FinanceCategoryRow[];
  transactions: FinanceTransactionRow[];
  cards: FinanceCreditCardRow[];
  invoices: FinanceInvoiceRow[];
  installments: FinanceInstallmentRow[];
}): UpcomingItemView[] {
  const accountById = new Map(input.accounts.map((a) => [a.id, a]));
  const categoryById = new Map(input.categories.map((c) => [c.id, c]));
  const cardById = new Map(input.cards.map((c) => [c.id, c]));
  const items: UpcomingItemView[] = [];

  for (const tx of input.transactions) {
    if (tx.status !== "pending" || tx.kind === "transfer") continue;
    if (tx.competence_month > input.monthKey) continue;
    const acc = accountById.get(tx.account_id);
    if (!acc) continue;
    const dueDate = tx.due_date ?? tx.transaction_date;
    const catName = tx.category_id
      ? categoryById.get(tx.category_id)?.name ?? "Uncategorized"
      : "General";

    items.push({
      id: tx.id,
      sourceType: "transaction",
      title: tx.description,
      subtitle: `${catName} · ${acc.name}`,
      dueDate,
      amountCents: tx.amount_cents,
      nature: tx.nature,
      fundType: acc.fund_type,
      isOverdue: dueDate < input.todayISO,
      accountId: tx.account_id,
    });
  }

  for (const inv of input.invoices) {
    if (inv.billing_month > input.monthKey) continue;
    const card = cardById.get(inv.card_id);
    if (!card) continue;

    const remaining = input.installments
      .filter((i) => i.invoice_id === inv.id && i.status !== "cancelled")
      .reduce((sum, i) => sum + Math.max(i.amount_cents - i.paid_amount_cents, 0), 0);

    if (remaining <= 0) continue;

    items.push({
      id: inv.id,
      sourceType: "invoice",
      title: `${card.name} Statement (${inv.billing_month})`,
      subtitle: "Credit card invoice",
      dueDate: inv.due_date,
      amountCents: remaining,
      nature: "expense",
      fundType: "free",
      isOverdue: inv.due_date < input.todayISO,
      accountId: card.payment_account_id,
      cardId: card.id,
    });
  }

  return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function enrichTransactions(input: {
  transactions: FinanceTransactionRow[];
  accounts: FinanceAccountRow[];
  categories: FinanceCategoryRow[];
  todayISO: string;
}): FinanceTransactionView[] {
  const accountById = new Map(input.accounts.map((a) => [a.id, a]));
  const categoryById = new Map(input.categories.map((c) => [c.id, c]));

  return input.transactions.map((tx) => {
    const acc = accountById.get(tx.account_id);
    const cat = tx.category_id ? categoryById.get(tx.category_id) : undefined;
    return {
      ...tx,
      categoryName: cat?.name ?? null,
      categoryColor: cat?.color ?? null,
      accountName: acc?.name ?? "Unknown account",
      accountFundType: acc?.fund_type ?? "free",
      derivedStatus: deriveTransactionStatus(tx, input.todayISO),
    };
  });
}
