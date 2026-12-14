import { describe, expect, it } from "vitest";
import {
  buildInstallmentSchedule,
  computeFifoAllocations,
  computeInstallmentProjection,
  computeInvoiceDates,
  computeInvoiceSummary,
  suggestFirstBillingMonth,
  validateExplicitAllocations,
} from "../credit-cards";
import type {
  FinanceCreditCardRow,
  FinanceInvoiceRow,
  InstallmentView,
} from "../types";

const baseCard: FinanceCreditCardRow = {
  id: "card-1",
  user_id: "user-1",
  name: "Main Card",
  closing_day: 25,
  due_day: 5,
  payment_account_id: "acc-free",
  credit_limit_cents: 500000,
  is_active: true,
  notes: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

describe("finance credit cards domain", () => {
  it("suggests first billing month across year rollover and closing day boundary", () => {
    // Before closing_day=25 -> closes Dec 25, due Jan 5 -> 2027-01
    expect(suggestFirstBillingMonth("2026-12-10", 25, 5)).toBe("2027-01");
    // On closing_day=25 -> enters next statement -> closes Jan 25, due Feb 5 -> 2027-02
    expect(suggestFirstBillingMonth("2026-12-25", 25, 5)).toBe("2027-02");
    // Same-month due_day > closing_day (closing 5, due 15)
    expect(suggestFirstBillingMonth("2026-12-03", 5, 15)).toBe("2026-12");
    expect(suggestFirstBillingMonth("2026-12-05", 5, 15)).toBe("2027-01");
  });

  it("clamps short months like February when computing invoice closing & due dates", () => {
    expect(computeInvoiceDates("2026-02", 31, 31)).toEqual({
      closingDate: "2026-01-31",
      dueDate: "2026-02-28",
    });
    expect(computeInvoiceDates("2024-02", 10, 29)).toEqual({
      closingDate: "2024-02-10",
      dueDate: "2024-02-29",
    });
  });

  it("builds multi-month installment schedule across year rollover with exact R$ 100/3 split", () => {
    const schedule = buildInstallmentSchedule({
      totalAmountCents: 10000,
      installmentCount: 3,
      firstBillingMonth: "2026-11",
      closingDay: 25,
      dueDay: 5,
    });

    expect(schedule).toHaveLength(3);
    expect(schedule.map((s) => s.billingMonth)).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
    ]);
    expect(schedule.map((s) => s.amountCents)).toEqual([3334, 3333, 3333]);
    expect(schedule.reduce((sum, s) => sum + s.amountCents, 0)).toBe(10000);
  });

  it("allocates partial FIFO payments deterministically without settling partial installments", () => {
    const installments: InstallmentView[] = [
      {
        id: "inst-1",
        user_id: "user-1",
        purchase_id: "p1",
        card_id: "card-1",
        invoice_id: "inv-1",
        category_id: "cat-1",
        installment_number: 1,
        installment_total: 1,
        billing_month: "2026-12",
        due_date: "2026-12-05",
        amount_cents: 10000,
        paid_amount_cents: 0,
        status: "pending",
        settled_at: null,
        notes: null,
        created_at: "2026-11-10T10:00:00Z",
        updated_at: "2026-11-10T10:00:00Z",
        purchaseDescription: "Groceries",
        purchaseDate: "2026-11-10",
        purchaseStatus: "active",
        cardName: "Main Card",
        categoryName: "Groceries",
        categoryColor: null,
        remainingCents: 10000,
        isOverdue: true,
      },
      {
        id: "inst-2",
        user_id: "user-1",
        purchase_id: "p2",
        card_id: "card-1",
        invoice_id: "inv-1",
        category_id: "cat-2",
        installment_number: 1,
        installment_total: 1,
        billing_month: "2026-12",
        due_date: "2026-12-05",
        amount_cents: 15000,
        paid_amount_cents: 0,
        status: "pending",
        settled_at: null,
        notes: null,
        created_at: "2026-11-12T10:00:00Z",
        updated_at: "2026-11-12T10:00:00Z",
        purchaseDescription: "Electronics",
        purchaseDate: "2026-11-12",
        purchaseStatus: "active",
        cardName: "Main Card",
        categoryName: "Shopping",
        categoryColor: null,
        remainingCents: 15000,
        isOverdue: true,
      },
    ];

    const fifo = computeFifoAllocations(installments, 12000);
    expect(fifo).toEqual([
      { installmentId: "inst-1", amountCents: 10000 },
      { installmentId: "inst-2", amountCents: 2000 },
    ]);

    const explicitValid = validateExplicitAllocations(
      installments,
      [{ installmentId: "inst-2", amountCents: 12000 }],
      12000,
    );
    expect(explicitValid.valid).toBe(true);

    const explicitMismatch = validateExplicitAllocations(
      installments,
      [{ installmentId: "inst-2", amountCents: 10000 }],
      12000,
    );
    expect(explicitMismatch.valid).toBe(false);
  });

  it("derives invoice open, closed, partially_paid, paid, and overdue states accurately", () => {
    const invoice: FinanceInvoiceRow = {
      id: "inv-1",
      user_id: "user-1",
      card_id: "card-1",
      billing_month: "2026-12",
      closing_date: "2026-11-25",
      due_date: "2026-12-05",
      created_at: "2026-11-01T00:00:00Z",
      updated_at: "2026-11-01T00:00:00Z",
    };

    const makeInst = (paid: number, status: "pending" | "settled"): InstallmentView => ({
      id: "i1",
      user_id: "user-1",
      purchase_id: "p1",
      card_id: "card-1",
      invoice_id: "inv-1",
      category_id: "c1",
      installment_number: 1,
      installment_total: 1,
      billing_month: "2026-12",
      due_date: "2026-12-05",
      amount_cents: 20000,
      paid_amount_cents: paid,
      status,
      settled_at: status === "settled" ? "2026-12-05T12:00:00Z" : null,
      notes: null,
      created_at: "2026-11-01T00:00:00Z",
      updated_at: "2026-11-01T00:00:00Z",
      purchaseDescription: "Test",
      purchaseDate: "2026-11-01",
      purchaseStatus: "active",
      cardName: "Main Card",
      categoryName: "Shopping",
      categoryColor: null,
      remainingCents: 20000 - paid,
      isOverdue: false,
    });

    expect(
      computeInvoiceSummary({
        invoice,
        card: baseCard,
        installments: [makeInst(0, "pending")],
        payments: [],
        todayISO: "2026-11-20",
      }),
    ).toMatchObject({ status: "open", isOverdue: false, remainingCents: 20000 });

    expect(
      computeInvoiceSummary({
        invoice,
        card: baseCard,
        installments: [makeInst(0, "pending")],
        payments: [],
        todayISO: "2026-12-06",
      }),
    ).toMatchObject({ status: "closed", isOverdue: true, remainingCents: 20000 });

    expect(
      computeInvoiceSummary({
        invoice,
        card: baseCard,
        installments: [makeInst(5000, "pending")],
        payments: [],
        todayISO: "2026-12-06",
      }),
    ).toMatchObject({
      status: "partially_paid",
      isOverdue: true,
      paidCents: 5000,
      remainingCents: 15000,
    });

    expect(
      computeInvoiceSummary({
        invoice,
        card: baseCard,
        installments: [makeInst(20000, "settled")],
        payments: [],
        todayISO: "2026-12-06",
      }),
    ).toMatchObject({ status: "paid", isOverdue: false, remainingCents: 0 });
  });

  it("projects committed installments for the next 6 months without inventing future variable spend", () => {
    const projection = computeInstallmentProjection(
      [
        {
          billing_month: "2026-12",
          amount_cents: 20000,
          paid_amount_cents: 20000,
          status: "settled",
        },
        {
          billing_month: "2027-01",
          amount_cents: 20000,
          paid_amount_cents: 0,
          status: "pending",
        },
        {
          billing_month: "2027-02",
          amount_cents: 20000,
          paid_amount_cents: 0,
          status: "pending",
        },
        {
          billing_month: "2027-03",
          amount_cents: 20000,
          paid_amount_cents: 0,
          status: "cancelled",
        },
      ],
      "2026-12",
      6,
    );

    expect(projection).toHaveLength(6);
    expect(projection[0]).toMatchObject({
      monthKey: "2026-12",
      totalCents: 20000,
      paidCents: 20000,
      remainingCents: 0,
    });
    expect(projection[1]).toMatchObject({
      monthKey: "2027-01",
      totalCents: 20000,
      remainingCents: 20000,
    });
    expect(projection[3]).toMatchObject({
      monthKey: "2027-03",
      totalCents: 0,
      remainingCents: 0,
    });
  });
});
