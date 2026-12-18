import { describe, it, expect, vi } from "vitest";
import type { PaymentApi } from "@onlyoffice/docspace-api-sdk";

import {
  isDeclinedTopUp,
  isUnconfirmedTopUp,
  localizeTopUpError,
  TopUpError,
  topUpWallet,
} from "./topUpWallet";

const t = (key: string) => key;

const topUp = (topUpDeposit: () => Promise<unknown>) =>
  topUpWallet({ topUpDeposit } as unknown as PaymentApi, 15, "USD").then(
    () => null,
    (error: unknown) => error,
  );

const answer = (response: unknown) => async () => ({ data: { response } });

const refuse = (status?: number) => async () => {
  throw Object.assign(new Error(`status ${status}`), {
    response: status === undefined ? undefined : { status },
  });
};

describe("topUpWallet", () => {
  it("resolves when the payment was accepted", async () => {
    const topUpDeposit = vi.fn(answer(true));

    expect(await topUp(topUpDeposit)).toBeNull();
    expect(topUpDeposit).toHaveBeenCalledWith({
      topUpDepositRequestDto: { amount: 15, currency: "USD" },
    });
  });

  it("takes false for a decline", async () => {
    const error = await topUp(answer(false));

    expect(error).toMatchObject({ failure: "declined" });
    expect(isDeclinedTopUp(error)).toBe(true);
    expect(isUnconfirmedTopUp(error)).toBe(false);
  });

  it.each([undefined, 402, 500, 503])(
    "takes status %s for an unknown outcome",
    async (status) => {
      expect(isUnconfirmedTopUp(await topUp(refuse(status)))).toBe(true);
    },
  );

  it("takes an empty answer for an unknown outcome", async () => {
    expect(isUnconfirmedTopUp(await topUp(answer(undefined)))).toBe(true);
  });

  it.each([400, 403, 404, 429])(
    "passes on the refusal %s, which comes before the charge",
    async (status) => {
      const error = await topUp(refuse(status));

      expect(error).not.toBeInstanceOf(TopUpError);
      expect(error).toMatchObject({ response: { status } });
    },
  );
});

describe("localizeTopUpError", () => {
  it("has a text for every failure", () => {
    expect(localizeTopUpError(new TopUpError("declined"), t).message).toBe(
      "TopUpDeclined",
    );
    expect(localizeTopUpError(new TopUpError("unconfirmed"), t).message).toBe(
      "TopUpUnconfirmed",
    );
    expect(localizeTopUpError(new TopUpError("notCharged"), t).message).toBe(
      "InsufficientFundsCheckCredits",
    );
  });

  it("keeps any other error", () => {
    const error = new Error("other");

    expect(localizeTopUpError(error, t)).toBe(error);
  });
});
