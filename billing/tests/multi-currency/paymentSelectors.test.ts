import { describe, it, expect } from "vitest";

import {
  getWalletBalanceAmount,
  getWalletBalanceCurrency,
  getWalletServicesCurrency,
  isPricedInOtherCurrency,
} from "../../utils/paymentSelectors";

describe("wallet balance selectors", () => {
  it("read the sub-account in the currency of the account", () => {
    const balance = {
      accountCurrency: "EUR",
      subAccounts: [
        { currency: "USD", amount: 3 },
        { currency: "EUR", amount: 12.5 },
      ],
    };

    expect(getWalletBalanceCurrency(balance)).toBe("EUR");
    expect(getWalletBalanceAmount(balance)).toBe(12.5);
  });

  it("keep the currency of an account with no sub-account in it", () => {
    expect(
      getWalletBalanceCurrency({ accountCurrency: "EUR", subAccounts: [] }),
    ).toBe("EUR");

    const balance = {
      accountCurrency: "EUR",
      subAccounts: [{ currency: "USD", amount: 3 }],
    };

    expect(getWalletBalanceCurrency(balance)).toBe("EUR");
    expect(getWalletBalanceAmount(balance)).toBe(0);
  });

  it("fall back to the first sub-account without an account currency", () => {
    const balance = { subAccounts: [{ currency: "GBP", amount: 7 }] };

    expect(getWalletBalanceCurrency(balance)).toBe("GBP");
    expect(getWalletBalanceAmount(balance)).toBe(7);
  });

  it("give zero in the default currency for a portal without a wallet", () => {
    expect(getWalletBalanceCurrency(0)).toBe("USD");
    expect(getWalletBalanceCurrency(0, "EUR")).toBe("EUR");
    expect(getWalletBalanceAmount(null)).toBe(0);
  });
});

describe("wallet service prices", () => {
  const priced = (isoCurrencySymbol?: string) => ({
    price: { value: 10, isoCurrencySymbol },
  });

  it("name the currency of the wallet", () => {
    expect(getWalletServicesCurrency([priced(), priced("EUR")])).toBe("EUR");
    expect(getWalletServicesCurrency([undefined, priced()])).toBe("");
  });

  it("tell a price in another currency than the wallet", () => {
    expect(isPricedInOtherCurrency(priced("USD"), "EUR")).toBe(true);
    expect(isPricedInOtherCurrency(priced("EUR"), "EUR")).toBe(false);
    expect(isPricedInOtherCurrency(priced(), "EUR")).toBe(false);
    expect(isPricedInOtherCurrency(undefined, "EUR")).toBe(false);
  });
});
