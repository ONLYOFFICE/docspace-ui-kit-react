import { describe, it, expect } from "vitest";

import type { TServiceUsage, TServiceUsageMonthly } from "../../types";
import { mergeMonthlyUsage, mergeServiceUsage } from "../../utils/serviceUsage";

const usage = (row: Partial<TServiceUsage>): TServiceUsage => ({
  service: "storage",
  serviceUnit: "GB",
  currency: "USD",
  totalQuantity: 1,
  totalAmount: 0,
  operationCount: 1,
  title: "Storage",
  price: 0,
  subscription: true,
  ...row,
});

describe("mergeServiceUsage", () => {
  it("adds up the rows of a service in the currency of the account", () => {
    const rows = mergeServiceUsage([
      usage({
        currency: "USD",
        totalAmount: 10,
        accountAmount: 9.2,
        accountCurrency: "EUR",
        totalQuantity: 2,
      }),
      usage({
        currency: "EUR",
        totalAmount: 5,
        accountAmount: 5,
        accountCurrency: "EUR",
        totalQuantity: 3,
      }),
      usage({ service: "backup", currency: "EUR", totalAmount: 1 }),
    ]);

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      service: "storage",
      currency: "EUR",
      totalAmount: 14.2,
      totalQuantity: 5,
      operationCount: 2,
    });
    expect(rows[1]).toMatchObject({ service: "backup", totalAmount: 1 });
  });

  it("keeps rows in different currencies apart without an account amount", () => {
    const rows = mergeServiceUsage([
      usage({ currency: "USD", totalAmount: 10 }),
      usage({ currency: "EUR", totalAmount: 5 }),
    ]);

    expect(rows.map((row) => [row.currency, row.totalAmount])).toEqual([
      ["USD", 10],
      ["EUR", 5],
    ]);
  });

  it("leaves the rows of an older server as they are", () => {
    const rows = [usage({ totalAmount: 10 }), usage({ service: "backup" })];

    expect(mergeServiceUsage(rows)).toEqual(rows);
  });
});

describe("merged rows", () => {
  const rows = [
    usage({
      totalAmount: 10,
      accountAmount: 9.2,
      accountCurrency: "EUR",
      sources: [
        { subAccount: 1, isBonus: true, amount: 4 },
        { subAccount: 1, isBonus: false, amount: 6 },
      ],
    }),
    usage({
      currency: "EUR",
      totalAmount: 5,
      accountAmount: 5,
      accountCurrency: "EUR",
      sources: [{ subAccount: 1, isBonus: true, amount: 1 }],
    }),
  ];

  it("give the same total when they are merged again", () => {
    const once = mergeServiceUsage(rows);

    expect(mergeServiceUsage(once)).toEqual(once);
    expect(once[0]).toMatchObject({ totalAmount: 14.2, accountAmount: 14.2 });
  });

  it("add up the sources of the same kind", () => {
    expect(mergeServiceUsage(rows)[0].sources).toEqual([
      { subAccount: 1, isBonus: true, amount: 5 },
      { subAccount: 1, isBonus: false, amount: 6 },
    ]);
  });
});

describe("mergeMonthlyUsage", () => {
  it("gives one row per month in the currency of the account", () => {
    const month = (
      row: Partial<TServiceUsageMonthly>,
    ): TServiceUsageMonthly => ({
      year: 2026,
      month: 1,
      currency: "USD",
      totalAmount: 0,
      operationCount: 1,
      ...row,
    });

    const rows = mergeMonthlyUsage([
      month({ totalAmount: 10, accountAmount: 9.2, accountCurrency: "EUR" }),
      month({
        currency: "EUR",
        totalAmount: 5,
        accountAmount: 5,
        accountCurrency: "EUR",
      }),
      month({ month: 2, currency: "EUR", totalAmount: 3 }),
    ]);

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      month: 1,
      currency: "EUR",
      totalAmount: 14.2,
      operationCount: 2,
    });
  });
});
