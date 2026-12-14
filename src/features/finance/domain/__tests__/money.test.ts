import { describe, expect, it } from "vitest";
import {
  computePercentageTargetCents,
  formatBpsPercent,
  formatCurrencyBRL,
  parseCurrencyInputToCents,
  splitInstallmentsDeterministic,
} from "../money";

describe("finance money helpers", () => {
  it("formats BRL integer cents accurately with optional explicit sign", () => {
    expect(formatCurrencyBRL(10000)).toContain("100,00");
    expect(formatCurrencyBRL(10000)).toContain("R$");
    expect(formatCurrencyBRL(-5025)).toContain("−");
    expect(formatCurrencyBRL(-5025)).toContain("50,25");
    expect(formatCurrencyBRL(300000, { showSign: true })).toMatch(/^\+R\$/);
  });

  it("parses Brazilian and plain decimal inputs into integer cents", () => {
    expect(parseCurrencyInputToCents("R$ 1.234,56")).toBe(123456);
    expect(parseCurrencyInputToCents("33,34")).toBe(3334);
    expect(parseCurrencyInputToCents("1234.56")).toBe(123456);
    expect(parseCurrencyInputToCents("1.500")).toBe(150000);
    expect(parseCurrencyInputToCents("50")).toBe(5000);
    expect(parseCurrencyInputToCents("0,01")).toBe(1);
    expect(parseCurrencyInputToCents("-10,00")).toBeNull();
    expect(parseCurrencyInputToCents("abc")).toBeNull();
    expect(parseCurrencyInputToCents("")).toBeNull();
  });

  it("splits R$ 100,00 in 3 installments deterministically summing to exact R$ 100,00", () => {
    const parts = splitInstallmentsDeterministic(10000, 3);
    expect(parts).toEqual([3334, 3333, 3333]);
    expect(parts.reduce((sum, n) => sum + n, 0)).toBe(10000);

    const tenInThree = splitInstallmentsDeterministic(10, 3);
    expect(tenInThree).toEqual([4, 3, 3]);
    expect(tenInThree.reduce((sum, n) => sum + n, 0)).toBe(10);

    const exact = splitInstallmentsDeterministic(60000, 3);
    expect(exact).toEqual([20000, 20000, 20000]);
  });

  it("rejects invalid splits", () => {
    expect(() => splitInstallmentsDeterministic(0, 3)).toThrow();
    expect(() => splitInstallmentsDeterministic(2, 3)).toThrow();
    expect(() => splitInstallmentsDeterministic(10000, 0)).toThrow();
  });

  it("computes basis-point percentage targets accurately", () => {
    expect(computePercentageTargetCents(300000, 2000)).toBe(60000); // 20% of R$ 3.000 = R$ 600
    expect(computePercentageTargetCents(300000, 5000)).toBe(150000); // 50%
    expect(formatBpsPercent(2000)).toBe("20%");
    expect(formatBpsPercent(1250)).toBe("12,5%");
  });
});
