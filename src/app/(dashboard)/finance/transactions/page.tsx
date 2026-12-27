import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { requirePageAuth } from "@/lib/supabase/server";
import { getCurrentFinanceMonthKey } from "@/features/finance/domain/dates";
import { monthKeySchema } from "@/features/finance/domain/validation";
import type { FinanceCreditCardRow } from "@/features/finance/domain/types";
import { listTransactionsWorkspaceData } from "@/features/finance/services/transactions.service";
import { TransactionsWorkspace } from "@/features/finance/transactions/components/TransactionsWorkspace";

async function TransactionsDataLoader({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ supabase, user, timezone }, resolvedParams] = await Promise.all([
    requirePageAuth(),
    searchParams,
  ]);

  const rawMonth =
    typeof resolvedParams.month === "string" ? resolvedParams.month : undefined;
  const parsedMonth = rawMonth ? monthKeySchema.safeParse(rawMonth) : null;
  const monthKey =
    parsedMonth && parsedMonth.success
      ? parsedMonth.data
      : getCurrentFinanceMonthKey(timezone);

  const tabParam =
    typeof resolvedParams.tab === "string" ? resolvedParams.tab : undefined;
  const initialTab =
    tabParam === "accounts" || tabParam === "transfers" ? tabParam : "entries";

  const initialCategoryFilter =
    typeof resolvedParams.categoryId === "string"
      ? resolvedParams.categoryId
      : "";
  const initialAccountFilter =
    typeof resolvedParams.accountId === "string"
      ? resolvedParams.accountId
      : "";
  const initialStatusFilter =
    typeof resolvedParams.status === "string" ? resolvedParams.status : "";
  const initialHighlightedId =
    typeof resolvedParams.entry === "string" ? resolvedParams.entry : null;

  const [data, cardsRes] = await Promise.all([
    listTransactionsWorkspaceData(supabase, user.id, monthKey, {}, timezone),
    supabase
      .from("finance_credit_cards")
      .select("*")
      .eq("user_id", user.id)
      .order("name", { ascending: true })
      .returns<FinanceCreditCardRow[]>(),
  ]);

  return (
    <TransactionsWorkspace
      initialData={data}
      currentMonthKey={getCurrentFinanceMonthKey(timezone)}
      cards={cardsRes.data ?? []}
      initialTab={initialTab}
      initialCategoryFilter={initialCategoryFilter}
      initialAccountFilter={initialAccountFilter}
      initialStatusFilter={initialStatusFilter}
      initialHighlightedId={initialHighlightedId}
    />
  );
}

export default function FinanceTransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-10 w-80" />
          <div className="grid gap-3 sm:grid-cols-4">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
          <Skeleton className="h-72 w-full" />
        </div>
      }
    >
      <TransactionsDataLoader searchParams={searchParams} />
    </Suspense>
  );
}
