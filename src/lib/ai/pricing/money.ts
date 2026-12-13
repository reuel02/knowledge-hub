/**
 * Integer microdollar arithmetic (`1 USD = 1_000_000` microdollars)
 * avoids IEEE-754 floating-point drift across reservations, ledger sums, and budget limits.
 */

export const MICROS_PER_USD = 1_000_000;

export function usdToMicros(usd: number): number {
  if (!Number.isFinite(usd)) {
    return 0;
  }
  return Math.round(usd * MICROS_PER_USD);
}

export function microsToUsd(micros: number): number {
  if (!Number.isFinite(micros)) {
    return 0;
  }
  return Math.round(micros) / MICROS_PER_USD;
}

export function addMicros(...values: number[]): number {
  let total = 0;
  for (const val of values) {
    if (Number.isFinite(val)) {
      total += Math.round(val);
    }
  }
  return total;
}

export function subtractMicros(a: number, b: number): number {
  return Math.round(a) - Math.round(b);
}

export function clampNonNegativeMicros(micros: number): number {
  if (!Number.isFinite(micros)) {
    return 0;
  }
  return Math.max(0, Math.round(micros));
}

/**
 * Computes `ceil(tokens * pricePerMillionUsd)` directly in microdollars.
 * Since `1 USD = 1_000_000 micros`, `priceUsd / 1_000_000 = priceMicros / 1_000_000_000_000`,
 * or equivalently `tokens * pricePerMillionUsd` ALREADY equals microdollars at exact scale!
 * Wait:
 *   costUsd = (tokens / 1_000_000) * pricePerMillionUsd
 *   costMicros = costUsd * 1_000_000 = tokens * pricePerMillionUsd
 * Example: 1000 tokens @ $1.50/1M = 1000 * 1.50 = 1500 microdollars = $0.001500.
 */
export function tokensToCostMicros(
  tokens: number,
  pricePerMillionUsd: number,
  rounding: "round" | "ceil" = "round",
): number {
  if (!Number.isFinite(tokens) || tokens <= 0) {
    return 0;
  }
  if (!Number.isFinite(pricePerMillionUsd) || pricePerMillionUsd <= 0) {
    return 0;
  }
  // Multiply by integer micro-rate per million first to prevent float noise
  const rateMicrosPerMillion = usdToMicros(pricePerMillionUsd);
  const numerator = Math.round(tokens) * rateMicrosPerMillion;
  if (rounding === "ceil") {
    return Math.ceil(numerator / MICROS_PER_USD);
  }
  return Math.round(numerator / MICROS_PER_USD);
}

export function formatUsd(usd: number, decimals = 4): string {
  const safe = Number.isFinite(usd) ? usd : 0;
  return `$${safe.toFixed(decimals)}`;
}

export function formatBudgetUsd(usd: number): string {
  const safe = Number.isFinite(usd) ? usd : 0;
  if (Math.abs(safe) >= 1) {
    return `$${safe.toFixed(2)}`;
  }
  if (Math.abs(safe) >= 0.01) {
    return `$${safe.toFixed(3)}`;
  }
  return `$${safe.toFixed(4)}`;
}
