import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  CommonSettingsApi,
  PaymentApi,
  PortalQuotaApi,
  ProductQuantityType,
  PeopleProfilesApi,
} from "@onlyoffice/docspace-api-sdk";

import { toastr } from "../../components/toast";
import { createApiClient } from "../../providers/api/ApiProvider";

import PaymentStore from "./PaymentStore";

const server = vi.hoisted(() => ({
  balance: 0,
  // "lost": the charge was made and its answer did not arrive.
  depositReplies: [] as ("ok" | "declined" | "fail" | "lost")[],
  updateReplies: [] as ("ok" | "false" | "fail")[],
  topUpDeposit: vi.fn(),
  updateWalletPayment: vi.fn(),
  getCustomerBalance: vi.fn(),
  get: vi.fn(),
}));

vi.mock("@onlyoffice/docspace-api-sdk", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@onlyoffice/docspace-api-sdk")>();

  class MockPaymentApi {
    topUpDeposit = server.topUpDeposit;

    updateWalletPayment = server.updateWalletPayment;

    getCustomerBalance = server.getCustomerBalance;

    getQuotaPaymentInformation = vi.fn().mockResolvedValue({ data: {} });
  }

  class MockPortalQuotaApi {
    getPortalTariff = vi.fn().mockResolvedValue({ data: {} });
  }

  class MockApi {}

  return {
    ...original,
    PaymentApi: MockPaymentApi,
    PortalQuotaApi: MockPortalQuotaApi,
    PeopleProfilesApi: MockApi,
    CommonSettingsApi: MockApi,
  };
});

vi.mock("../../components/toast", () => ({
  toastr: { error: vi.fn(), success: vi.fn() },
}));

const DUE_TODAY = 15;
const t = (key: string) => key;

const createStore = async (balance: number, dueToday = DUE_TODAY) => {
  server.balance = balance;

  const apiClient = createApiClient("http://localhost", "");
  vi.spyOn(apiClient.instance, "get").mockImplementation(server.get);

  const store = new PaymentStore(
    new PaymentApi(),
    new PeopleProfilesApi(),
    new PortalQuotaApi(),
    new CommonSettingsApi(),
    apiClient,
  );

  await store.fetchBalance();
  store.setTariffDueTodayAmount(dueToday);
  server.getCustomerBalance.mockClear();

  return store;
};

const upgrade = (store: PaymentStore) =>
  store.executeWalletUpdate(1, ProductQuantityType.Add, t);

const depositedAmounts = () =>
  server.topUpDeposit.mock.calls.map(
    ([request]) => request.topUpDepositRequestDto.amount,
  );

describe("PaymentStore.executeWalletUpdate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});

    server.depositReplies = [];
    server.updateReplies = [];
    server.get.mockResolvedValue({ data: { response: { deposits: [] } } });

    server.getCustomerBalance.mockImplementation(async () => ({
      data: {
        response: {
          subAccounts: [{ amount: server.balance, currency: "USD" }],
        },
      },
    }));
    server.topUpDeposit.mockImplementation(
      async ({ topUpDepositRequestDto }) => {
        const reply = server.depositReplies.shift() ?? "ok";
        if (reply === "declined") return { data: { response: false } };
        if (reply === "fail") throw new Error("no answer");
        server.balance += topUpDepositRequestDto.amount;
        if (reply === "lost")
          throw Object.assign(new Error("402"), { response: { status: 402 } });
        return { data: { response: true } };
      },
    );
    server.updateWalletPayment.mockImplementation(async () => {
      const reply = server.updateReplies.shift() ?? "ok";
      if (reply === "fail") throw new Error("500");
      if (reply === "false") return { data: { response: false } };
      server.balance -= DUE_TODAY;
      return { data: { response: true } };
    });
  });

  it.each(["fail", "false"] as const)(
    "does not top up again when retrying after updatewallet answered %s",
    async (firstReply) => {
      server.updateReplies = [firstReply, "ok"];
      const store = await createStore(0);

      expect(await upgrade(store)).toBe(false);
      expect(server.getCustomerBalance).toHaveBeenCalledWith(
        { refresh: true },
        expect.anything(),
      );
      expect(store.walletBalance).toBe(DUE_TODAY);

      expect(await upgrade(store)).toBe(true);

      expect(depositedAmounts()).toEqual([DUE_TODAY]);
      expect(server.updateWalletPayment).toHaveBeenCalledTimes(2);
    },
  );

  it("tops up again on retry when the first top-up itself was declined", async () => {
    server.depositReplies = ["declined", "ok"];
    const store = await createStore(0);

    expect(await upgrade(store)).toBe(false);
    expect(toastr.error).toHaveBeenCalledWith(new Error("TopUpDeclined"));
    expect(server.updateWalletPayment).not.toHaveBeenCalled();
    expect(store.walletBalance).toBe(0);

    expect(await upgrade(store)).toBe(true);

    expect(depositedAmounts()).toEqual([DUE_TODAY, DUE_TODAY]);
    expect(server.balance).toBe(0);
  });

  describe("after a top-up of unknown outcome", () => {
    const answerEmptyBalance = () =>
      server.getCustomerBalance.mockResolvedValue({ data: { response: null } });

    it("upgrades without another charge when the payment did go through", async () => {
      server.depositReplies = ["lost"];
      const store = await createStore(0);

      expect(await upgrade(store)).toBe(false);
      expect(toastr.error).toHaveBeenCalledWith(new Error("TopUpUnconfirmed"));
      expect(server.updateWalletPayment).not.toHaveBeenCalled();

      expect(await upgrade(store)).toBe(true);
      expect(depositedAmounts()).toEqual([DUE_TODAY]);
    });

    it("counts a payment that reached the balance only before the retry", async () => {
      server.depositReplies = ["fail"];
      const store = await createStore(0);

      expect(await upgrade(store)).toBe(false);
      expect(store.walletBalance).toBe(0);
      server.balance = DUE_TODAY;

      expect(await upgrade(store)).toBe(true);
      expect(depositedAmounts()).toEqual([DUE_TODAY]);
    });

    it.each([
      ["fails", () => server.getCustomerBalance.mockRejectedValue(new Error())],
      ["is empty", answerEmptyBalance],
    ])("charges nothing while the balance read %s", async (_, breakBalance) => {
      server.depositReplies = ["fail"];
      const store = await createStore(0);

      expect(await upgrade(store)).toBe(false);
      breakBalance();
      expect(await upgrade(store)).toBe(false);

      expect(depositedAmounts()).toEqual([DUE_TODAY]);
      expect(toastr.error).toHaveBeenLastCalledWith(
        new Error("TopUpUnconfirmed"),
      );
      expect(server.updateWalletPayment).not.toHaveBeenCalled();
    });

    it.each([
      [
        "is still processing",
        () =>
          server.get.mockResolvedValue({
            data: {
              response: {
                deposits: [
                  { status: "Processing", amount: 15, currency: "USD" },
                ],
              },
            },
          }),
      ],
      ["cannot be checked", () => server.get.mockRejectedValue(new Error())],
    ])("charges nothing while the top-up %s", async (_, setUp) => {
      server.depositReplies = ["fail"];
      const store = await createStore(0);
      setUp();

      expect(await upgrade(store)).toBe(false);
      expect(await upgrade(store)).toBe(false);

      expect(depositedAmounts()).toEqual([DUE_TODAY]);
      expect(server.get).toHaveBeenCalledWith(
        "api/2.0/portal/payment/deposit/open",
        { signal: expect.any(AbortSignal) },
      );
      expect(toastr.error).toHaveBeenLastCalledWith(
        new Error("TopUpUnconfirmed"),
      );
      expect(server.updateWalletPayment).not.toHaveBeenCalled();
    });

    it("remembers a manual top-up made before the upgrade", async () => {
      server.depositReplies = ["lost"];
      const store = await createStore(0);

      await expect(store.topUpByAmount(DUE_TODAY, "USD")).rejects.toThrow();

      expect(await upgrade(store)).toBe(true);
      expect(depositedAmounts()).toEqual([DUE_TODAY]);
    });

    it("tops up again when nothing arrived and no top-up is processing", async () => {
      server.depositReplies = ["fail", "ok"];
      // A payment that needs the payer does not go through on its own.
      server.get.mockResolvedValue({
        data: {
          response: {
            deposits: [
              { status: "ActionRequired", amount: 15, currency: "USD" },
            ],
          },
        },
      });
      const store = await createStore(0);

      expect(await upgrade(store)).toBe(false);
      expect(await upgrade(store)).toBe(true);

      expect(depositedAmounts()).toEqual([DUE_TODAY, DUE_TODAY]);
    });
  });

  it.each([
    ["old", { subAccounts: [{ amount: 0, currency: "USD" }] }],
    ["unknown", null],
  ])(
    "retries the purchase without a charge while the balance after an accepted top-up is %s",
    async (_, balance) => {
      server.updateReplies = ["fail", "ok", "ok"];
      const store = await createStore(0);
      const emptyWallet = await server.getCustomerBalance();
      server.getCustomerBalance
        .mockResolvedValueOnce(emptyWallet)
        .mockResolvedValue({ data: { response: balance } });

      expect(await upgrade(store)).toBe(false);
      expect(await upgrade(store)).toBe(true);
      expect(depositedAmounts()).toEqual([DUE_TODAY]);

      // The purchase spent the top-up, so the next one is paid for again.
      server.getCustomerBalance.mockResolvedValue(emptyWallet);
      expect(await upgrade(store)).toBe(true);
      expect(depositedAmounts()).toEqual([DUE_TODAY, DUE_TODAY]);
    },
  );

  describe("when the stored balance is out of date", () => {
    it("charges only what the real balance lacks", async () => {
      const store = await createStore(0);
      server.balance = 5;

      expect(await upgrade(store)).toBe(true);
      expect(depositedAmounts()).toEqual([DUE_TODAY - 5]);
    });

    it("does not charge more than was shown before the payer sees the new amount", async () => {
      const store = await createStore(10);
      server.balance = 4;

      expect(await upgrade(store)).toBe(false);
      expect(server.topUpDeposit).not.toHaveBeenCalled();
      expect(server.updateWalletPayment).not.toHaveBeenCalled();
      expect(store.walletBalance).toBe(4);

      expect(await upgrade(store)).toBe(true);
      expect(depositedAmounts()).toEqual([DUE_TODAY - 4]);
    });

    it("does not take money that was there before for an unconfirmed top-up", async () => {
      server.depositReplies = ["fail"];
      const store = await createStore(0);
      server.balance = 5;
      server.get.mockRejectedValue(new Error());

      expect(await upgrade(store)).toBe(false);
      expect(await upgrade(store)).toBe(false);

      expect(depositedAmounts()).toEqual([DUE_TODAY - 5]);
    });

    it("compares a manual top-up with the real balance", async () => {
      server.depositReplies = ["fail"];
      const store = await createStore(0);
      server.balance = 5;
      server.get.mockRejectedValue(new Error());

      await expect(store.topUpByAmount(10, "USD")).rejects.toThrow();
      expect(await upgrade(store)).toBe(false);

      expect(depositedAmounts()).toEqual([10]);
    });

    it.each([
      ["fails", () => server.getCustomerBalance.mockRejectedValue(new Error())],
      [
        "is empty",
        () =>
          server.getCustomerBalance.mockResolvedValue({
            data: { response: null },
          }),
      ],
    ])("charges nothing when its read %s", async (_, breakBalance) => {
      const store = await createStore(0);
      breakBalance();

      expect(await upgrade(store)).toBe(false);

      expect(server.topUpDeposit).not.toHaveBeenCalled();
      expect(server.updateWalletPayment).not.toHaveBeenCalled();
      expect(toastr.error).toHaveBeenCalledWith(
        new Error("InsufficientFundsCheckCredits"),
      );
    });
  });

  it("charges nothing and shows nothing when the store is disposed during the balance read", async () => {
    const store = await createStore(0);
    server.getCustomerBalance.mockRejectedValueOnce(
      Object.assign(new Error("canceled"), { name: "CanceledError" }),
    );

    expect(await upgrade(store)).toBe(false);

    expect(server.getCustomerBalance.mock.calls[0][1].signal).toBeInstanceOf(
      AbortSignal,
    );
    expect(server.topUpDeposit).not.toHaveBeenCalled();
    expect(server.updateWalletPayment).not.toHaveBeenCalled();
    expect(toastr.error).not.toHaveBeenCalled();
  });

  it("charges a portal that has no wallet yet", async () => {
    server.getCustomerBalance.mockResolvedValue({ data: { response: null } });
    const store = await createStore(0);

    expect(await upgrade(store)).toBe(true);
    expect(depositedAmounts()).toEqual([DUE_TODAY]);
  });

  it("asks the billing service about an accepted top-up that stays missing for five minutes", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(0);
    try {
      server.updateReplies = ["fail", "fail", "ok"];
      const store = await createStore(0);
      server.getCustomerBalance.mockResolvedValue({
        data: { response: { subAccounts: [{ amount: 0, currency: "USD" }] } },
      });

      expect(await upgrade(store)).toBe(false);
      now.mockReturnValue(5 * 60 * 1000 - 1);
      expect(await upgrade(store)).toBe(false);
      expect(server.get).not.toHaveBeenCalled();
      expect(depositedAmounts()).toEqual([DUE_TODAY]);

      now.mockReturnValue(5 * 60 * 1000);
      expect(await upgrade(store)).toBe(true);
      expect(server.get).toHaveBeenCalledTimes(1);
      expect(depositedAmounts()).toEqual([DUE_TODAY, DUE_TODAY]);
    } finally {
      now.mockRestore();
    }
  });

  it("tops up once and reads the balance once before the charge and once after the purchase", async () => {
    const store = await createStore(0);

    expect(await upgrade(store)).toBe(true);

    expect(depositedAmounts()).toEqual([DUE_TODAY]);
    expect(server.getCustomerBalance).toHaveBeenCalledTimes(2);
  });

  it("does not top up when the balance already covers the upgrade", async () => {
    const store = await createStore(100);

    expect(await upgrade(store)).toBe(true);

    expect(server.topUpDeposit).not.toHaveBeenCalled();
    expect(server.updateWalletPayment).toHaveBeenCalledTimes(1);
  });

  describe("with a fractional amount due today", () => {
    const tWithValues = (key: string, params?: Record<string, unknown>) =>
      params?.amount ? `${key}: ${params.amount}` : key;

    it("upgrades without a top-up when the balance covers the exact amount", async () => {
      const store = await createStore(10.5, 10.2);

      expect(store.getConfirmButtonLabel(tWithValues)).toBe(
        "PayAndUpgrade: $10.20",
      );
      expect(await upgrade(store)).toBe(true);

      expect(server.topUpDeposit).not.toHaveBeenCalled();
      expect(server.updateWalletPayment).toHaveBeenCalledTimes(1);
    });

    it("rounds only the top-up up to a whole unit", async () => {
      const store = await createStore(10, 10.2);

      expect(store.getConfirmButtonLabel(tWithValues)).toBe("TopUpAndUpgrade");
      expect(await upgrade(store)).toBe(true);

      expect(depositedAmounts()).toEqual([1]);
    });

    it("formats whole amounts without and fractional amounts with cents", async () => {
      const store = await createStore(0);

      expect(store.formatDueTodayAmount(15)).toBe("$15");
      expect(store.formatDueTodayAmount(10.2)).toBe("$10.20");
      expect(store.formatDueTodayAmount(14.74)).toBe("$14.74");
    });
  });
});
