import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, render } from "@testing-library/react";
import { PaymentMethodStatus } from "@onlyoffice/docspace-api-sdk";

import PaymentCompletePage from "../../payment-complete/PaymentCompletePage";

const mocks = vi.hoisted(() => ({
  getCustomerInfo: vi.fn(),
  getCustomerBalance: vi.fn(),
  topUpDeposit: vi.fn(),
  changeTenantWalletServiceState: vi.fn(),
  updateWalletPayment: vi.fn(),
}));

vi.mock("../../../providers/api", () => ({
  useApi: () => ({ paymentApi: mocks }),
}));

vi.mock("../../../components/toast", () => ({
  toastr: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("../../payment-complete/sub-components/ProcessingCard", () => ({
  default: () => <div data-testid="processing" />,
}));
vi.mock("../../payment-complete/sub-components/SuccessCard", () => ({
  default: () => <div data-testid="success" />,
}));
vi.mock("../../payment-complete/sub-components/ErrorCard", () => ({
  default: ({
    title,
    lead,
    hint,
    buttonLabel,
  }: {
    title: string;
    lead?: string;
    hint: string;
    buttonLabel: string;
  }) => (
    <div data-testid="error">
      {title} {lead} {hint} {buttonLabel}
    </div>
  ),
}));

const EUR_CALLBACK =
  "/billing/payment-complete?currency=EUR&amount=14&type=wallet&language=en&service=disk-storage&storage=100%20GB&storageQuantity=100&price=14";

const openCallback = () => {
  window.history.pushState({}, "", EUR_CALLBACK);
  render(<PaymentCompletePage />);
};

const balance = (response: unknown) =>
  mocks.getCustomerBalance.mockResolvedValue({ data: { response } });

describe("<PaymentCompletePage /> account currency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});

    mocks.getCustomerInfo.mockResolvedValue({
      data: {
        response: {
          paymentMethodStatus: PaymentMethodStatus.Set,
          isDelayedPaymentMethod: false,
        },
      },
    });
    mocks.topUpDeposit.mockResolvedValue({ data: { response: true } });
    mocks.changeTenantWalletServiceState.mockResolvedValue({
      data: { response: true },
    });
    mocks.updateWalletPayment.mockResolvedValue({ data: { response: true } });
  });

  it("neither tops up nor buys when the account got another currency than the link", async () => {
    balance({ accountCurrency: "USD", subAccounts: [] });

    openCallback();

    const card = await screen.findByTestId("error");
    expect(card.textContent).toContain("Currency changed");
    expect(card.textContent).toContain(
      "Your payment method was saved successfully.",
    );
    expect(card.textContent).toContain(
      "Your account is now billed in $ (US Dollar), so the prices may have changed.",
    );
    expect(card.textContent).toContain("Review prices");
    expect(mocks.topUpDeposit).not.toHaveBeenCalled();
    expect(mocks.changeTenantWalletServiceState).not.toHaveBeenCalled();
    expect(mocks.updateWalletPayment).not.toHaveBeenCalled();
  });

  it("tops up and buys when the account is in the currency of the link", async () => {
    balance({ accountCurrency: "EUR", subAccounts: [] });

    openCallback();

    await screen.findByTestId("success");
    expect(mocks.topUpDeposit).toHaveBeenCalledWith({
      topUpDepositRequestDto: { amount: 14, currency: "EUR" },
    });
    expect(mocks.updateWalletPayment).toHaveBeenCalled();
  });

  it("goes on when the server names no account currency", async () => {
    balance({ subAccounts: [{ currency: "USD", amount: 0 }] });

    openCallback();

    await screen.findByTestId("success");
    expect(mocks.topUpDeposit).toHaveBeenCalled();
  });

  it("neither tops up nor buys when the balance cannot be read", async () => {
    mocks.getCustomerBalance.mockRejectedValue(new Error("down"));

    openCallback();

    await screen.findByTestId("error");
    expect(mocks.topUpDeposit).not.toHaveBeenCalled();
    expect(mocks.updateWalletPayment).not.toHaveBeenCalled();
  });
});
