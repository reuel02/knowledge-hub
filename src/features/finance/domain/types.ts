export type AccountType =
  | "bank"
  | "cash"
  | "meal_voucher"
  | "food_voucher"
  | "mobility"
  | "benefit_other"
  | "other";

export type AccountFundType = "free" | "restricted";
export type FinanceNature = "income" | "expense";
export type TransactionKind =
  | "standard"
  | "recurring_occurrence"
  | "transfer"
  | "refund"
  | "card_charge";
export type TransactionStatus = "pending" | "settled" | "cancelled";
export type DerivedTransactionStatus = TransactionStatus | "overdue";
export type PaymentMethod =
  | "pix"
  | "debit"
  | "cash"
  | "benefit"
  | "bank_transfer"
  | "boleto"
  | "other";
export type RecurringFrequency = "one_off" | "weekly" | "monthly" | "yearly";
export type CardPurchaseStatus = "active" | "partially_cancelled" | "cancelled";
export type InstallmentStatus = "pending" | "settled" | "cancelled";
export type InvoiceDerivedStatus = "open" | "closed" | "partially_paid" | "paid";
export type PaymentAllocationMode = "full" | "fifo" | "explicit";
export type PaymentStatus = "active" | "reversed";
export type BudgetBaseMode =
  | "planned_free_income"
  | "received_free_income"
  | "manual";
export type BudgetGroupType = "expense_limit" | "allocation";
export type FinanceGoalType = "save_or_invest" | "spending_limit";
export type FinanceGoalTrackingMode = "linked" | "manual";
export type ContributionDirection = "contribution" | "withdrawal";
export type ContributionStatus = "settled" | "cancelled";

export interface FinanceLocaleConfig {
  currency: string;
  locale: string;
  defaultTimeZone: string;
}

export interface FinanceAccountRow {
  id: string;
  user_id: string;
  name: string;
  account_type: AccountType;
  fund_type: AccountFundType;
  initial_balance_cents: number | null;
  initial_balance_date: string | null;
  is_active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinanceCategoryRow {
  id: string;
  user_id: string;
  name: string;
  nature: FinanceNature;
  icon: string | null;
  color: string | null;
  default_budget_group: string | null;
  is_archived: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface FinanceRecurringRuleRow {
  id: string;
  user_id: string;
  nature: FinanceNature;
  description: string;
  category_id: string;
  account_id: string;
  amount_cents: number;
  payment_method: PaymentMethod;
  frequency: RecurringFrequency;
  day_of_month: number | null;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinanceTransactionRow {
  id: string;
  user_id: string;
  kind: TransactionKind;
  nature: FinanceNature;
  description: string;
  amount_cents: number;
  expected_amount_cents: number | null;
  category_id: string | null;
  account_id: string;
  competence_month: string;
  transaction_date: string;
  due_date: string | null;
  settlement_date: string | null;
  settled_at: string | null;
  status: TransactionStatus;
  payment_method: PaymentMethod;
  recurring_rule_id: string | null;
  recurring_period_key: string | null;
  is_overridden: boolean;
  transfer_group_id: string | null;
  related_transaction_id: string | null;
  related_purchase_id: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  notes: string | null;
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinanceCreditCardRow {
  id: string;
  user_id: string;
  name: string;
  closing_day: number;
  due_day: number;
  payment_account_id: string;
  credit_limit_cents: number | null;
  is_active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinanceCardPurchaseRow {
  id: string;
  user_id: string;
  card_id: string;
  category_id: string;
  description: string;
  total_amount_cents: number;
  purchase_date: string;
  installment_count: number;
  first_billing_month: string;
  status: CardPurchaseStatus;
  notes: string | null;
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinanceInvoiceRow {
  id: string;
  user_id: string;
  card_id: string;
  billing_month: string;
  closing_date: string;
  due_date: string;
  created_at: string;
  updated_at: string;
}

export interface FinanceInstallmentRow {
  id: string;
  user_id: string;
  purchase_id: string;
  card_id: string;
  invoice_id: string;
  category_id: string;
  installment_number: number;
  installment_total: number;
  billing_month: string;
  due_date: string;
  amount_cents: number;
  paid_amount_cents: number;
  status: InstallmentStatus;
  settled_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinancePaymentRow {
  id: string;
  user_id: string;
  invoice_id: string;
  card_id: string;
  account_id: string;
  amount_cents: number;
  payment_date: string;
  allocation_mode: PaymentAllocationMode;
  status: PaymentStatus;
  reversed_at: string | null;
  reversal_reason: string | null;
  notes: string | null;
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinancePaymentAllocationRow {
  id: string;
  user_id: string;
  payment_id: string;
  installment_id: string;
  amount_cents: number;
  is_reversed: boolean;
  created_at: string;
}

export interface FinanceBudgetRow {
  id: string;
  user_id: string;
  month_key: string;
  base_mode: BudgetBaseMode;
  manual_base_cents: number | null;
  snapshot_base_cents: number | null;
  closed_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinanceBudgetGroupRow {
  id: string;
  budget_id: string;
  user_id: string;
  name: string;
  percentage_bps: number;
  group_type: BudgetGroupType;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface FinanceBudgetCategoryLinkRow {
  id: string;
  budget_id: string;
  budget_group_id: string;
  category_id: string;
  user_id: string;
  created_at: string;
}

export interface FinanceGoalRow {
  id: string;
  user_id: string;
  month_key: string;
  title: string;
  goal_type: FinanceGoalType;
  target_amount_cents: number;
  tracking_mode: FinanceGoalTrackingMode;
  category_id: string | null;
  budget_group_id: string | null;
  manual_progress_cents: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinanceContributionRow {
  id: string;
  user_id: string;
  account_id: string;
  budget_group_id: string | null;
  goal_id: string | null;
  competence_month: string;
  contribution_date: string;
  direction: ContributionDirection;
  amount_cents: number;
  status: ContributionStatus;
  description: string;
  related_contribution_id: string | null;
  notes: string | null;
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
}

// ------------------------------------------------------------------------------
// View Models & Aggregations
// ------------------------------------------------------------------------------

export interface AccountBalanceView {
  account: FinanceAccountRow;
  hasInitialBalance: boolean;
  currentBalanceCents: number | null;
  recordedNetFlowCents: number;
  settledInflowCents: number;
  settledOutflowCents: number;
}

export interface AccountBalancesSummary {
  accounts: AccountBalanceView[];
  freeAccounts: AccountBalanceView[];
  restrictedAccounts: AccountBalanceView[];
  hasCompleteInitialBalance: boolean;
  availableFreeBalanceCents: number | null;
  freeRecordedNetFlowCents: number;
  restrictedBalanceCents: number | null;
  restrictedRecordedNetFlowCents: number;
}

export interface FinanceTransactionView extends FinanceTransactionRow {
  categoryName: string | null;
  categoryColor: string | null;
  accountName: string;
  accountFundType: AccountFundType;
  derivedStatus: DerivedTransactionStatus;
}

export interface TransferPairView {
  transferGroupId: string;
  description: string;
  amountCents: number;
  transferDate: string;
  competenceMonth: string;
  status: TransactionStatus;
  fromAccountId: string;
  fromAccountName: string;
  toAccountId: string;
  toAccountName: string;
  notes: string | null;
  cancellationReason: string | null;
}

export interface InstallmentView extends FinanceInstallmentRow {
  purchaseDescription: string;
  purchaseDate: string;
  purchaseStatus: CardPurchaseStatus;
  cardName: string;
  categoryName: string;
  categoryColor: string | null;
  remainingCents: number;
  isOverdue: boolean;
}

export interface InvoicePaymentView extends FinancePaymentRow {
  accountName: string;
}

export interface InvoiceSummary {
  invoice: FinanceInvoiceRow;
  card: FinanceCreditCardRow;
  totalCents: number;
  paidCents: number;
  remainingCents: number;
  status: InvoiceDerivedStatus;
  isOverdue: boolean;
  installments: InstallmentView[];
  payments: InvoicePaymentView[];
}

export interface CardPurchaseSummary {
  purchase: FinanceCardPurchaseRow;
  cardName: string;
  categoryName: string;
  paidInstallmentsCount: number;
  cancelledInstallmentsCount: number;
  remainingInstallmentsCount: number;
  paidAmountCents: number;
  remainingAmountCents: number;
  installments: InstallmentView[];
}

export interface InstallmentProjectionPoint {
  monthKey: string;
  label: string;
  totalCents: number;
  paidCents: number;
  remainingCents: number;
  installmentCount: number;
}

export interface BudgetSliceView {
  group: FinanceBudgetGroupRow;
  targetCents: number;
  linkedCategoryIds: string[];
  linkedCategoryNames: string[];
  // For expense_limit
  committedCents: number;
  paidCents: number;
  availableToSpendCents: number;
  consumedPercent: number;
  isExceeded: boolean;
  // For allocation
  contributedCents: number;
  remainingToGoalCents: number;
  achievedPercent: number;
  isGoalReached: boolean;
}

export interface UnclassifiedCategorySpend {
  categoryId: string;
  categoryName: string;
  committedCents: number;
  paidCents: number;
}

export interface BudgetMonthView {
  budget: FinanceBudgetRow | null;
  monthKey: string;
  baseMode: BudgetBaseMode;
  effectiveBaseCents: number;
  isClosedSnapshot: boolean;
  totalAllocatedBps: number;
  totalAllocatedCents: number;
  unallocatedBps: number;
  unallocatedCents: number;
  slices: BudgetSliceView[];
  unclassifiedExpensesCents: number;
  unclassifiedPaidExpensesCents: number;
  unclassifiedCategories: UnclassifiedCategorySpend[];
}

export interface GoalProgressView {
  goal: FinanceGoalRow;
  categoryName: string | null;
  budgetGroupName: string | null;
  currentAmountCents: number;
  remainingAmountCents: number;
  percentage: number;
  isAchieved: boolean;
  isExceeded: boolean;
}

export interface CategoryBreakdownItem {
  categoryId: string;
  categoryName: string;
  color: string | null;
  amountCents: number;
  percentage: number;
  directCents: number;
  cardCents: number;
}

export interface MonthlyCashVsAccrualPoint {
  monthKey: string;
  label: string;
  plannedIncomeCents: number;
  receivedIncomeCents: number;
  committedExpensesCents: number;
  paidExpensesCents: number;
}

export interface RestrictedAccountMonthSummary {
  account: FinanceAccountRow;
  plannedInflowCents: number;
  receivedInflowCents: number;
  committedSpentCents: number;
  paidSpentCents: number;
  hasInitialBalance: boolean;
  currentBalanceCents: number | null;
  recordedNetFlowCents: number;
}

export interface UpcomingItemView {
  id: string;
  sourceType: "transaction" | "invoice";
  title: string;
  subtitle: string;
  dueDate: string;
  amountCents: number;
  nature: FinanceNature;
  fundType: AccountFundType;
  isOverdue: boolean;
  accountId: string;
  cardId?: string;
}

export interface MonthlyFinancialSummary {
  monthKey: string;
  // Free Funds — Accrual (Planned / Committed)
  plannedFreeIncomeCents: number;
  committedFreeDirectFixedCents: number;
  committedFreeDirectVariableCents: number;
  committedFreeCardCents: number;
  committedFreeExpensesCents: number;
  plannedFreeAllocationsCents: number;
  plannedFreeResultCents: number;
  // Free Funds — Cash (Realized)
  receivedFreeIncomeCents: number;
  paidFreeDirectExpensesCents: number;
  paidCardInvoicesCents: number;
  paidFreeExpensesCents: number;
  netContributionsCents: number;
  realizedFreeCashFlowCents: number;
  // Restricted Benefits
  plannedBenefitsCents: number;
  receivedBenefitsCents: number;
  committedRestrictedExpensesCents: number;
  paidRestrictedExpensesCents: number;
  restrictedAccountsSummary: RestrictedAccountMonthSummary[];
  // Cards & Obligations
  pendingInvoicesCount: number;
  pendingInvoicesCents: number;
  futureCardCommitmentsCents: number;
}

export interface FinanceOverviewData {
  monthKey: string;
  todayISO: string;
  hasAnyFinanceData: boolean;
  summary: MonthlyFinancialSummary;
  balances: AccountBalancesSummary;
  budget: BudgetMonthView;
  goals: GoalProgressView[];
  freeCategoryBreakdown: CategoryBreakdownItem[];
  restrictedCategoryBreakdown: CategoryBreakdownItem[];
  monthlySeries: MonthlyCashVsAccrualPoint[];
  installmentProjection: InstallmentProjectionPoint[];
  upcomingItems: UpcomingItemView[];
  recentTransactions: FinanceTransactionView[];
  accounts: FinanceAccountRow[];
  categories: FinanceCategoryRow[];
  cards: FinanceCreditCardRow[];
}
