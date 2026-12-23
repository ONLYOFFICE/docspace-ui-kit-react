import { describe, it, expect } from "vitest";
import type { PaymentApi } from "@onlyoffice/docspace-api-sdk";

import {
  isUnconfirmedTopUp,
  TopUpError,
  topUpWallet,
} from "../../utils/topUpWallet";

const topUp = (topUpDeposit: () => Promise<unknown>) =>
  topUpWallet({ topUpDeposit } as unknown as PaymentApi, 15, "USD").then(
    () => null,
    (error: unknown) => error,
  );

describe("topUpWallet after a 502", () => {
  it("passes on a 502 the portal answered itself, before the charge", async () => {
    const error = await topUp(async () => {
      throw Object.assign(new Error("status 502"), {
        response: {
          status: 502,
          data: { statusCode: 502, error: { message: "Bad Gateway" } },
        },
      });
    });

    expect(error).not.toBeInstanceOf(TopUpError);
  });

  it("takes a 502 of a proxy for an unknown outcome", async () => {
    const error = await topUp(async () => {
      throw Object.assign(new Error("status 502"), {
        response: { status: 502, data: "<html>Bad Gateway</html>" },
      });
    });

    expect(isUnconfirmedTopUp(error)).toBe(true);
  });
});
