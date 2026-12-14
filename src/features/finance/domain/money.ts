import type { FinanceLocaleConfig } from "./types";

export const DEFAULT_FINANCE_LOCALE: FinanceLocaleConfig = {
  currency: "BRL",
  locale: "pt-BR",
  defaultTimeZone: "America/Sao_Paulo",
};

export function formatCurrencyBRL(
  cents: number,
  options?: {
    localeConfig?: FinanceLocaleConfig;
    showSign?: boolean;
  },
): string {
  const cfg = options?.localeConfig ?? DEFAULT_FINANCE_LOCALE;
  const safeCents = Number.isFinite(cents) ? Math.round(cents) : 0;
  const absValue = Math.abs(safeCents) / 100;

  const formatted = new Intl.NumberFormat(cfg.locale, {
    style: "currency",
    currency: cfg.currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(absValue);

  if (safeCents < 0) {
    return `−${formatted}`;
  }
  if (options?.showSign && safeCents > 0) {
    return `+${formatted}`;
  }
  return formatted;
}

/**
 * Parses localized BRL or plain decimal monetary strings into exact integer cents.
 * Supports: "1.234,56", "1234,56", "1234.56", "R$ 33,34", "1.500", "50".
 * Returns null for invalid, empty, or negative inputs.
 */
export function parseCurrencyInputToCents(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Reject explicit negative sign; amounts are stored positive with explicit nature.
  if (trimmed.includes("-") || trimmed.includes("−")) return null;

  // Strip currency prefix (R$, BRL) and whitespace
  const cleaned = trimmed
    .replace(/R\$/gi, "")
    .replace(/BRL/gi, "")
    .replace(/\s+/g, "");

  if (!/^[0-9.,]+$/.test(cleaned)) {
    return null;
  }

  let normalized: string;

  if (cleaned.includes(",") && cleaned.includes(".")) {
    // e.g. "1.234,56" -> dots are thousands separators, comma is decimal
    const lastComma = cleaned.lastIndexOf(",");
    const lastDot = cleaned.lastIndexOf(".");
    if (lastComma > lastDot) {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      // "1,234.56"
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (cleaned.includes(",")) {
    const parts = cleaned.split(",");
    if (parts.length !== 2 || parts[1].length > 2) {
      return null;
    }
    normalized = `${parts[0] || "0"}.${parts[1]}`;
  } else if (cleaned.includes(".")) {
    // If matches thousands grouping like "1.500" or "12.345.678", treat dots as thousands separators
    if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      normalized = cleaned.replace(/\./g, "");
    } else {
      const parts = cleaned.split(".");
      if (parts.length !== 2 || parts[1].length > 2) {
        return null;
      }
      normalized = `${parts[0] || "0"}.${parts[1]}`;
    }
  } else {
    normalized = cleaned;
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }

  const [wholeStr, fracStr = ""] = normalized.split(".");
  const whole = Number.parseInt(wholeStr, 10);
  const frac = Number.parseInt(fracStr.padEnd(2, "0"), 10);
  const cents = whole * 100 + frac;

  if (!Number.isSafeInteger(cents)) {
    return null;
  }
  return cents;
}

export function formatCentsForInput(cents: number): string {
  const safe = Math.max(0, Math.round(cents));
  const whole = Math.floor(safe / 100);
  const frac = safe % 100;
  return `${whole},${String(frac).padStart(2, "0")}`;
}

/**
 * Splits a total integer cent amount across `count` installments deterministically,
 * distributing the remainder +1 cent to the earliest installments so the sum is exact.
 * Example: 10000 cents / 3 = [3334, 3333, 3333] (R$ 33,34 + R$ 33,33 + R$ 33,33 = R$ 100,00).
 */
export function splitInstallmentsDeterministic(
  totalCents: number,
  count: number,
): number[] {
  if (!Number.isInteger(totalCents) || totalCents <= 0) {
    throw new Error("Total amount in cents must be a positive integer.");
  }
  if (!Number.isInteger(count) || count < 1 || count > 120) {
    throw new Error("Installment count must be an integer between 1 and 120.");
  }
  if (totalCents < count) {
    throw new Error(
      "Total amount must be at least 1 cent per installment.",
    );
  }

  const base = Math.floor(totalCents / count);
  const remainder = totalCents % count;

  const result: number[] = [];
  for (let i = 0; i < count; i++) {
    result.push(base + (i < remainder ? 1 : 0));
  }
  return result;
}

export function percentToBps(percent: number): number {
  if (!Number.isFinite(percent)) return 0;
  return Math.round(percent * 100);
}

export function bpsToPercent(bps: number): number {
  return bps / 100;
}

export function formatBpsPercent(bps: number, locale = "pt-BR"): string {
  const pct = bps / 100;
  return `${new Intl.NumberFormat(locale, {
    minimumFractionDigits: bps % 100 === 0 ? 0 : 1,
    maximumFractionDigits: 2,
  }).format(pct)}%`;
}

export function computePercentageTargetCents(
  baseCents: number,
  percentageBps: number,
): number {
  if (baseCents <= 0 || percentageBps <= 0) return 0;
  return Math.round((baseCents * percentageBps) / 10_000);
}
