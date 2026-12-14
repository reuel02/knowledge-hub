import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/supabase/server";
import { getCurrentFinanceMonthKey } from "@/features/finance/domain/dates";
import type {
  DerivedTransactionStatus,
  FinanceNature,
} from "@/features/finance/domain/types";
import {
  monthKeySchema,
  transactionInputSchema,
} from "@/features/finance/domain/validation";
import {
  createTransaction,
  listTransactionsWorkspaceData,
} from "@/features/finance/services/transactions.service";

const uuidFilterSchema = z.string().uuid();

export async function GET(request: Request) {
  try {
    const { supabase, user, timezone } = await requireApiAuth();
    const { searchParams } = new URL(request.url);

    const rawMonth = searchParams.get("month");
    const monthKey = rawMonth
      ? monthKeySchema.parse(rawMonth)
      : getCurrentFinanceMonthKey(timezone);

    const natureParam = searchParams.get("nature");
    const nature: FinanceNature | undefined =
      natureParam === "income" || natureParam === "expense"
        ? natureParam
        : undefined;

    const statusParam = searchParams.get("status");
    const status: DerivedTransactionStatus | undefined =
      statusParam === "pending" ||
      statusParam === "settled" ||
      statusParam === "cancelled" ||
      statusParam === "overdue"
        ? statusParam
        : undefined;

    const rawCat = searchParams.get("categoryId");
    const categoryId = rawCat ? uuidFilterSchema.parse(rawCat) : undefined;

    const rawAcc = searchParams.get("accountId");
    const accountId = rawAcc ? uuidFilterSchema.parse(rawAcc) : undefined;

    const search = searchParams.get("search") || undefined;

    const data = await listTransactionsWorkspaceData(
      supabase,
      user.id,
      monthKey,
      { nature, status, categoryId, accountId, search },
      timezone,
    );
    return jsonOk(data);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireApiAuth();
    const body: unknown = await request.json();
    const parsed = transactionInputSchema.parse(body);
    const transaction = await createTransaction(supabase, user.id, parsed);
    return jsonOk({ transaction }, 201);
  } catch (error) {
    return jsonError(error);
  }
}
