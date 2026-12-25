import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  CommonSettingsApi,
  PaymentApi,
  PortalQuotaApi,
  ProfilesApi,
} from "@onlyoffice/docspace-api-sdk";

import { createApiClient } from "../../../providers/api/ApiProvider";

import PaymentStore from "../../store/PaymentStore";

const server = vi.hoisted(() => ({
  getCustomerBalance: vi.fn(),
  get: vi.fn(),
}));

vi.mock("@onlyoffice/docspace-api-sdk", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@onlyoffice/docspace-api-sdk")>();

  class MockPaymentApi {
    getCustomerBalance = server.getCustomerBalance;
  }

  class MockApi {}

  return {
    ...original,
    PaymentApi: MockPaymentApi,
    PortalQuotaApi: MockApi,
    ProfilesApi: MockApi,
    CommonSettingsApi: MockApi,
  };
});

const createStore = async () => {
  const apiClient = createApiClient("http://localhost", "");
  vi.spyOn(apiClient.instance, "get").mockImplementation(server.get);

  const store = new PaymentStore(
    new PaymentApi(),
    new ProfilesApi(),
    new PortalQuotaApi(),
    new CommonSettingsApi(),
    apiClient,
  );

  await store.fetchBalance();

  return store;
};

describe("PaymentStore.walletCodeCurrency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    server.getCustomerBalance.mockImplementation(async () => ({
      data: { response: null },
    }));
  });

  it("takes the currency new accounts open in when the portal has no wallet", async () => {
    server.get.mockResolvedValue({
      data: { response: [{ code: "EUR" }, { code: "USD" }] },
    });

    const store = await createStore();

    expect(store.walletCodeCurrency).toBe("EUR");
    expect(server.get).toHaveBeenCalledWith(
      "api/2.0/portal/payment/accounting/currencies",
    );
  });

  it("does not ask for it once the prices name a currency", async () => {
    const store = await createStore();
    store.servicesQuotasFeatures = new Map([
      ["total_size", { price: { value: 10, isoCurrencySymbol: "EUR" } }],
    ]) as unknown as PaymentStore["servicesQuotasFeatures"];
    server.get.mockClear();

    await store.fetchBalance();

    expect(server.get).not.toHaveBeenCalled();
    expect(store.walletCodeCurrency).toBe("EUR");
  });

  it("stays in USD when the currencies cannot be read", async () => {
    server.get.mockRejectedValue(new Error("Network Error"));

    const store = await createStore();

    expect(store.walletCodeCurrency).toBe("USD");
  });
});

describe("PaymentStore wallet service prices", () => {
  const withStoragePrice = async (isoCurrencySymbol: string) => {
    const store = await createStore();
    store.servicesQuotasFeatures = new Map([
      ["total_size", { price: { value: 10, isoCurrencySymbol } }],
    ]) as unknown as PaymentStore["servicesQuotasFeatures"];

    return store;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    server.get.mockResolvedValue({ data: { response: [{ code: "USD" }] } });
  });

  it("takes the currency of the prices when the portal has no wallet", async () => {
    server.getCustomerBalance.mockImplementation(async () => ({
      data: { response: null },
    }));

    const store = await withStoragePrice("EUR");

    expect(store.walletCodeCurrency).toBe("EUR");
    expect(store.isStoragePricedInOtherCurrency).toBe(false);
  });

  it("does not compare a price in another currency with the balance", async () => {
    server.getCustomerBalance.mockImplementation(async () => ({
      data: {
        response: { accountCurrency: "EUR", subAccounts: [] },
      },
    }));

    expect((await withStoragePrice("USD")).isStoragePricedInOtherCurrency).toBe(
      true,
    );
    expect((await withStoragePrice("EUR")).isStoragePricedInOtherCurrency).toBe(
      false,
    );
  });
});

describe("PaymentStore.tariffDueToday", () => {
  const withPlanPrice = async (isoCurrencySymbol: string) => {
    const store = await createStore();
    store.setTariffDueTodayAmount(null);
    store.totalPrice = 30;
    store.paymentQuotas.portalPaymentQuotas = {
      price: { value: 30, isoCurrencySymbol },
    } as PaymentStore["paymentQuotas"]["portalPaymentQuotas"];

    return store;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    server.getCustomerBalance.mockImplementation(async () => ({
      data: { response: { accountCurrency: "EUR", subAccounts: [] } },
    }));
  });

  it("takes the list price of a plan priced in the currency of the wallet", async () => {
    expect((await withPlanPrice("EUR")).tariffDueToday).toBe(30);
  });

  it("does not compare a list price in another currency with the balance", async () => {
    const store = await withPlanPrice("USD");

    expect(store.tariffDueToday).toBeNull();

    store.setTariffDueTodayAmount(12);
    expect(store.tariffDueToday).toBe(12);
  });
});
