import { describe, expect, it } from "vitest";
import {
  getEntryStatusLabel,
  isEntryInMonth,
  moveEntryDate,
  validateEntryForm,
  type EntryDates,
  type EntryFormValues,
} from "../entry-form";

const expense: EntryFormValues = {
  mode: "expense",
  description: "Supermarket",
  amountText: "45,90",
  categoryId: "cat",
  date: "2026-12-27",
  accountId: "acc",
  settledNow: true,
  dueDate: "2026-12-27",
  cardId: "",
  installmentsText: "1",
  billingMonth: "2026-12",
};

describe("validateEntryForm", () => {
  it("accepts a complete expense without requiring card fields", () => {
    expect(validateEntryForm(expense)).toEqual({});
  });

  it("reports every missing field at once", () => {
    const errors = validateEntryForm({
      ...expense,
      description: " ",
      amountText: "",
      categoryId: "",
      accountId: "",
      date: "",
    });
    expect(Object.keys(errors).sort()).toEqual([
      "account",
      "amount",
      "category",
      "date",
      "description",
    ]);
  });

  it("rejects malformed and zero amounts", () => {
    expect(validateEntryForm({ ...expense, amountText: "45,9x" }).amount).toMatch(
      /numbers only/,
    );
    expect(validateEntryForm({ ...expense, amountText: "0" }).amount).toMatch(
      /greater than zero/,
    );
  });

  it("requires a due date only while the entry is unpaid", () => {
    const values = { ...expense, dueDate: "" };
    expect(validateEntryForm(values)).toEqual({});
    expect(validateEntryForm({ ...values, settledNow: false }).dueDate).toBeDefined();
  });

  it("checks card, installments and statement for card purchases", () => {
    const card: EntryFormValues = {
      ...expense,
      mode: "card_purchase",
      accountId: "",
      cardId: "card",
    };
    expect(validateEntryForm(card)).toEqual({});
    expect(validateEntryForm({ ...card, cardId: "" }).card).toBeDefined();
    expect(
      validateEntryForm({ ...card, installmentsText: "1.5" }).installments,
    ).toBeDefined();
    expect(
      validateEntryForm({ ...card, amountText: "0,02", installmentsText: "3" })
        .installments,
    ).toMatch(/Too many/);
  });
});

describe("moveEntryDate", () => {
  const sameDay: EntryDates = {
    transactionDate: "2026-12-27",
    competenceMonth: "2026-12",
    dueDate: "2026-12-27",
    settlementDate: "2026-12-27",
  };

  it("moves the dates that matched the previous entry date", () => {
    expect(moveEntryDate(sameDay, "2026-12-27", "2027-01-02", "standard")).toEqual({
      transactionDate: "2027-01-02",
      competenceMonth: "2027-01",
      dueDate: "2027-01-02",
      settlementDate: "2027-01-02",
    });
  });

  it("keeps dates that were set apart on purpose", () => {
    const latePayment: EntryDates = {
      transactionDate: "2026-11-20",
      competenceMonth: "2026-10",
      dueDate: "2026-11-30",
      settlementDate: "2026-12-05",
    };
    expect(
      moveEntryDate(latePayment, "2026-11-20", "2026-11-21", "standard"),
    ).toEqual({ ...latePayment, transactionDate: "2026-11-21" });
  });

  it("never moves the month of a recurring occurrence", () => {
    const next = moveEntryDate(
      sameDay,
      "2026-12-27",
      "2027-01-02",
      "recurring_occurrence",
    );
    expect(next.competenceMonth).toBe("2026-12");
  });

  it("leaves linked dates alone while the field is incomplete", () => {
    expect(moveEntryDate(sameDay, "2026-12-27", "", "standard")).toEqual({
      ...sameDay,
      transactionDate: "",
    });
  });
});

describe("getEntryStatusLabel", () => {
  it("names settled entries by nature", () => {
    expect(getEntryStatusLabel("expense", "settled")).toBe("Paid");
    expect(getEntryStatusLabel("income", "settled")).toBe("Received");
    expect(getEntryStatusLabel("expense", "pending")).toBe("Not paid");
  });
});

describe("isEntryInMonth", () => {
  it("matches by competence month or by payment month", () => {
    const late = { competence_month: "2026-11", settlement_date: "2026-12-05" };
    expect(isEntryInMonth(late, "2026-11")).toBe(true);
    expect(isEntryInMonth(late, "2026-12")).toBe(true);
    expect(isEntryInMonth(late, "2027-01")).toBe(false);
    expect(
      isEntryInMonth({ ...late, settlement_date: null }, "2026-12"),
    ).toBe(false);
  });
});
