import { formatFinanceDate } from "../domain/dates";
import { formatCurrencyBRL } from "../domain/money";
import type { FinanceTransactionRow } from "../domain/types";

/**
 * Sends an entry and throws messages that are safe to show as they are.
 * A dropped connection is reported as "not confirmed" because the server may
 * have stored the entry; creation requests carry an idempotency key.
 */
export async function sendEntryRequest<T>(
  url: string,
  method: "POST" | "PATCH",
  body: unknown,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(
      "We could not confirm that this was saved. Check your connection and save again. It will not be duplicated.",
    );
  }

  if (!res.ok) {
    if (res.status === 401) {
      throw new Error(
        "Not saved. Your session ended. Sign in again in another tab, then save here.",
      );
    }
    const payload = (await res.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(
      `Not saved. ${payload?.error ?? "Something went wrong on the server."} What you typed is still here.`,
    );
  }
  return (await res.json()) as T;
}

/** Moves focus to the first field with an error once React has rendered it. */
export function focusFirstInvalidField(form: HTMLFormElement | null): void {
  setTimeout(() => {
    form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });
}

export function describeSavedEntry(entry: FinanceTransactionRow): string {
  const parts = [formatCurrencyBRL(entry.amount_cents), entry.description];
  if (entry.settlement_date) {
    const verb = entry.nature === "income" ? "received" : "paid";
    parts.push(`${verb} ${formatFinanceDate(entry.settlement_date)}`);
  } else if (entry.due_date) {
    parts.push(`due ${formatFinanceDate(entry.due_date)}`);
  }
  return parts.join(" · ");
}

export function getEntryHref(entry: FinanceTransactionRow): string {
  const params = new URLSearchParams({
    month: entry.competence_month,
    entry: entry.id,
  });
  return `/finance/transactions?${params.toString()}`;
}
