import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, render, fireEvent, waitFor } from "@testing-library/react";

import { TopUpError } from "../../../utils/topUpWallet";

import TopUpButtons from "./TopUpButtons";

const mocks = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));

vi.mock("../../../../components/toast", () => ({ toastr: mocks }));
vi.mock("../../../store/PaymentStoreProvider", () => ({
  usePaymentStore: () => ({ isAlreadyPaid: true, logoText: "" }),
}));
vi.mock("../../../wallet/context", () => ({
  useAmountValue: () => ({
    amount: "80",
    isBalanceInsufficient: false,
    hasError: false,
  }),
}));

const topUp = (onTopUpBalance: () => Promise<void>) => {
  const fetchBalance = vi.fn().mockResolvedValue(undefined);
  const onClose = vi.fn();

  render(
    <TopUpButtons
      currency="USD"
      setIsLoading={vi.fn()}
      isLoading={false}
      fetchBalance={fetchBalance}
      fetchTransactionHistory={vi.fn()}
      onClose={onClose}
      onTopUpBalance={onTopUpBalance}
    />,
  );
  fireEvent.click(screen.getByTestId("top_up_button"));

  return { fetchBalance, onClose };
};

describe("<TopUpButtons />", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reports success and closes once the payment is accepted", async () => {
    const { onClose } = topUp(async () => {});

    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true));
    expect(mocks.success).toHaveBeenCalledTimes(1);
    expect(mocks.error).not.toHaveBeenCalled();
  });

  it("names a declined payment and stays open", async () => {
    const { onClose } = topUp(async () => {
      throw new TopUpError("declined");
    });

    await waitFor(() => expect(mocks.error).toHaveBeenCalledTimes(1));
    expect(mocks.error.mock.calls[0][0].message).toContain(
      "Your payment was declined",
    );
    expect(mocks.success).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("reads the balance again after an unconfirmed payment", async () => {
    const { fetchBalance, onClose } = topUp(async () => {
      throw new TopUpError("unconfirmed");
    });

    await waitFor(() => expect(fetchBalance).toHaveBeenCalledWith(true));
    expect(mocks.error.mock.calls[0][0].message).toContain(
      "We could not confirm your payment",
    );
    expect(onClose).not.toHaveBeenCalled();
  });
});
