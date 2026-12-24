import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  screen,
  render,
  fireEvent,
  waitFor,
  act,
} from "@testing-library/react";
import { PaymentApi } from "@onlyoffice/docspace-api-sdk";

import { TopUpError } from "../../utils/topUpWallet";

import SimpleTopUpDialog, {
  type SimpleTopUpDialogProps,
} from "./SimpleTopUpDialog";
import type { TOpenDeposit } from "./openDeposits";

const mocks = vi.hoisted(() => ({
  openStripeCheckout: vi.fn(),
  waitForTopUpCompletion: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../../utils/stripe-flow", () => ({
  openStripeCheckout: mocks.openStripeCheckout,
  waitForTopUpCompletion: mocks.waitForTopUpCompletion,
}));

vi.mock("../../../components/toast", () => ({
  toastr: { error: mocks.toastError, success: vi.fn() },
}));

vi.mock("./sub-components/Amount", () => ({ default: () => null }));

const renderDialog = (isPurchaseCompleted?: () => Promise<boolean>) => {
  const onClose = vi.fn();
  const onConfirm = vi.fn();

  render(
    <SimpleTopUpDialog
      visible
      onClose={onClose}
      onConfirm={onConfirm}
      minValue="80"
      isPurchaseCompleted={isPurchaseCompleted}
      paymentApi={new PaymentApi()}
      formatWalletCurrency={() => "$0"}
      walletCodeCurrency="USD"
      fetchBalance={vi.fn().mockResolvedValue(0)}
      walletCustomerStatusNotActive
      isDelayedPaymentMethod={false}
      isStripeCheckoutRequired
      language="en"
      fetchCardLinked={vi.fn()}
      walletBalance={0}
      fetchCustomerInfo={vi.fn()}
    />,
  );

  fireEvent.click(screen.getByTestId("first_topup_continue_to_stripe"));

  return { onClose, onConfirm };
};

describe("<SimpleTopUpDialog /> open top-ups", () => {
  const renderWithOpenDeposits = (
    fetchOpenDeposits: SimpleTopUpDialogProps["fetchOpenDeposits"],
    isDelayedPaymentMethod = false,
  ) =>
    render(
      <SimpleTopUpDialog
        visible
        onClose={vi.fn()}
        paymentApi={new PaymentApi()}
        formatWalletCurrency={() => "$0"}
        walletCodeCurrency="USD"
        fetchBalance={vi.fn().mockResolvedValue(0)}
        walletCustomerStatusNotActive={false}
        isDelayedPaymentMethod={isDelayedPaymentMethod}
        isStripeCheckoutRequired={false}
        language="en"
        fetchCardLinked={vi.fn()}
        walletBalance={0}
        fetchCustomerInfo={vi.fn()}
        fetchOpenDeposits={fetchOpenDeposits}
      />,
    );

  const processing = {
    status: "Processing" as const,
    amount: 50,
    currency: "USD",
    created: "2026-12-14T08:13:20Z",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("names the amount and the date of a single processing top-up", async () => {
    renderWithOpenDeposits(vi.fn().mockResolvedValue([processing]));

    expect(
      await screen.findByText(
        "Your $50 top-up from December 14 is still processing",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Credits will be added to your wallet once the payment is complete. Wait for it, or top up again only if you need more credits.",
      ),
    ).toBeInTheDocument();
  });

  it("counts several processing top-ups and gives their total", async () => {
    renderWithOpenDeposits(
      vi
        .fn()
        .mockResolvedValue([
          processing,
          { ...processing, amount: 70 },
          { ...processing, amount: 30 },
        ]),
    );

    expect(
      await screen.findByText(
        "Your top-ups for $150 in total are still processing",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Credits will be added to your wallet once the payments are complete. Wait for them, or top up again only if you need more credits.",
      ),
    ).toBeInTheDocument();
  });

  it("speaks of several top-ups when a single one has no readable date", async () => {
    renderWithOpenDeposits(
      vi.fn().mockResolvedValue([{ ...processing, created: "" }]),
    );

    expect(
      await screen.findByText(
        "Your top-ups for $50 in total are still processing",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Credits will be added to your wallet once the payments are complete. Wait for them, or top up again only if you need more credits.",
      ),
    ).toBeInTheDocument();
  });

  it("merges the bank transfer warning into the notice instead of stacking the two", async () => {
    renderWithOpenDeposits(vi.fn().mockResolvedValue([processing]), true);

    expect(
      await screen.findByText(
        "Bank transfers may take several business days. Credits will be added to your wallet once the payment is complete. Wait for it, or top up again only if you need more credits.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("top_up_delayed_payment_method_warning"),
    ).not.toBeInTheDocument();
  });

  it("keeps the bank transfer warning on its own when nothing is processing", async () => {
    const noDeposits = vi.fn().mockResolvedValue([]);
    renderWithOpenDeposits(noDeposits, true);

    await waitFor(() => expect(noDeposits).toHaveBeenCalledTimes(1));
    expect(
      screen.getByTestId("top_up_delayed_payment_method_warning"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("top_up_processing_notice"),
    ).not.toBeInTheDocument();
  });

  it("asks once per opening, however often the caller re-renders", async () => {
    const getOpenDeposits = vi.fn().mockResolvedValue([]);
    const dialog = (visible: boolean) => (
      <SimpleTopUpDialog
        visible={visible}
        onClose={vi.fn()}
        paymentApi={new PaymentApi()}
        formatWalletCurrency={() => "$0"}
        walletCodeCurrency="USD"
        fetchBalance={vi.fn().mockResolvedValue(0)}
        walletCustomerStatusNotActive={false}
        isDelayedPaymentMethod={false}
        isStripeCheckoutRequired={false}
        language="en"
        fetchCardLinked={vi.fn()}
        walletBalance={0}
        fetchCustomerInfo={vi.fn()}
        // A new function on every render, as the wrappers pass it.
        fetchOpenDeposits={() => getOpenDeposits()}
      />
    );

    const { rerender } = render(dialog(true));
    rerender(dialog(true));
    rerender(dialog(true));
    await waitFor(() => expect(getOpenDeposits).toHaveBeenCalledTimes(1));

    rerender(dialog(false));
    rerender(dialog(true));
    await waitFor(() => expect(getOpenDeposits).toHaveBeenCalledTimes(2));
  });

  it("shows no notice when nothing is processing or the check fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const noDeposits = vi.fn().mockResolvedValue([]);
    const { unmount } = renderWithOpenDeposits(noDeposits);

    await waitFor(() => expect(noDeposits).toHaveBeenCalledTimes(1));
    expect(
      screen.queryByTestId("top_up_processing_notice"),
    ).not.toBeInTheDocument();
    unmount();

    const failing = vi.fn().mockRejectedValue(new Error("402"));
    renderWithOpenDeposits(failing);

    await waitFor(() => expect(failing).toHaveBeenCalledTimes(1));
    expect(
      screen.queryByTestId("top_up_processing_notice"),
    ).not.toBeInTheDocument();
  });
});

describe("<SimpleTopUpDialog /> waiting for the open top-up check", () => {
  const renderChecking = (
    fetchOpenDeposits: SimpleTopUpDialogProps["fetchOpenDeposits"],
  ) =>
    render(
      <SimpleTopUpDialog
        visible
        onClose={vi.fn()}
        minValue="80"
        paymentApi={new PaymentApi()}
        formatWalletCurrency={() => "$0"}
        walletCodeCurrency="USD"
        fetchBalance={vi.fn().mockResolvedValue(0)}
        walletCustomerStatusNotActive
        isDelayedPaymentMethod={false}
        isStripeCheckoutRequired
        language="en"
        fetchCardLinked={vi.fn()}
        walletBalance={0}
        fetchCustomerInfo={vi.fn()}
        fetchOpenDeposits={fetchOpenDeposits}
      />,
    );

  const clickTopUp = () =>
    fireEvent.click(screen.getByTestId("first_topup_continue_to_stripe"));

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.openStripeCheckout.mockReturnValue(new Promise(() => {}));
  });

  it("does not pay before the check answers", async () => {
    let answer: (deposits: TOpenDeposit[]) => void = () => {};
    renderChecking(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );

    clickTopUp();
    expect(mocks.openStripeCheckout).not.toHaveBeenCalled();

    await act(async () => answer([]));
    clickTopUp();
    expect(mocks.openStripeCheckout).toHaveBeenCalledTimes(1);
  });

  it("shows the spinner on Top up only when the check is slow", () => {
    vi.useFakeTimers();
    try {
      renderChecking(() => new Promise(() => {}));
      const topUp = screen.getByTestId("first_topup_continue_to_stripe");

      expect(topUp).not.toHaveAttribute("aria-busy");

      act(() => vi.advanceTimersByTime(400));
      expect(topUp).toHaveAttribute("aria-busy", "true");
    } finally {
      vi.useRealTimers();
    }
  });

  it("stops waiting for a check that does not answer", () => {
    vi.useFakeTimers();
    try {
      renderChecking(() => new Promise(() => {}));

      clickTopUp();
      expect(mocks.openStripeCheckout).not.toHaveBeenCalled();

      act(() => vi.advanceTimersByTime(1500));
      clickTopUp();
      expect(mocks.openStripeCheckout).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("<SimpleTopUpDialog /> Stripe flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.openStripeCheckout.mockResolvedValue(undefined);
  });

  it("passes the purchase check to the completion wait and closes once it is applied", async () => {
    const isPurchaseCompleted = vi.fn();
    mocks.waitForTopUpCompletion.mockResolvedValue({
      isDelayedPaymentMethod: false,
    });

    const { onClose } = renderDialog(isPurchaseCompleted);

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(mocks.waitForTopUpCompletion).toHaveBeenCalledWith(
      expect.objectContaining({ isPurchaseCompleted }),
      expect.anything(),
    );
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  it("closes instead of offering another top-up when the purchase wait fails", async () => {
    mocks.waitForTopUpCompletion.mockRejectedValue(
      new Error("Polling timeout"),
    );

    const { onClose, onConfirm } = renderDialog(vi.fn());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(mocks.toastError).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("stays open after a failed plain top-up so it can be retried", async () => {
    mocks.waitForTopUpCompletion.mockRejectedValue(
      new Error("Polling timeout"),
    );

    const { onClose } = renderDialog();

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(1));
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("<SimpleTopUpDialog /> top-up with a linked card", () => {
  const topUp = (
    topUpDeposit: () => Promise<unknown>,
    props: Partial<SimpleTopUpDialogProps> = {},
  ) => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    const fetchBalance = vi.fn().mockResolvedValue(0);
    const paymentApi = new PaymentApi();
    vi.spyOn(paymentApi, "topUpDeposit").mockImplementation(
      topUpDeposit as unknown as PaymentApi["topUpDeposit"],
    );

    render(
      <SimpleTopUpDialog
        visible
        onClose={onClose}
        onConfirm={onConfirm}
        minValue="80"
        paymentApi={paymentApi}
        formatWalletCurrency={() => "$0"}
        walletCodeCurrency="USD"
        fetchBalance={fetchBalance}
        walletCustomerStatusNotActive={false}
        isDelayedPaymentMethod={false}
        isStripeCheckoutRequired={false}
        language="en"
        fetchCardLinked={vi.fn()}
        walletBalance={0}
        fetchCustomerInfo={vi.fn()}
        {...props}
      />,
    );
    fireEvent.click(screen.getByTestId("first_topup_continue_to_stripe"));

    return { onClose, onConfirm, fetchBalance };
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("stays open and names a declined payment", async () => {
    const { onClose, onConfirm } = topUp(async () => ({
      data: { response: false },
    }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(1));
    expect(mocks.toastError.mock.calls[0][0].message).toContain(
      "Your payment was declined",
    );
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("asks to check the balance and refreshes it when the payment is unconfirmed", async () => {
    const { onClose, onConfirm, fetchBalance } = topUp(async () => {
      throw Object.assign(new Error("402"), { response: { status: 402 } });
    });

    await waitFor(() => expect(fetchBalance).toHaveBeenCalledWith(true));
    expect(mocks.toastError.mock.calls[0][0].message).toContain(
      "We could not confirm your payment",
    );
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("asks for open top-ups again after an unconfirmed payment", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const processing = {
      status: "Processing" as const,
      amount: 80,
      currency: "USD",
      created: "2026-12-14T08:13:20Z",
    };
    const fetchOpenDeposits = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValue([processing]);
    const charge = vi.fn().mockRejectedValue(new TopUpError("unconfirmed"));
    const topUpDeposit = vi.fn();
    topUp(topUpDeposit, { fetchOpenDeposits, topUp: charge });

    const button = screen.getByTestId("first_topup_continue_to_stripe");
    await waitFor(() => {
      fireEvent.click(button);
      expect(charge).toHaveBeenCalled();
    });

    expect(
      await screen.findByTestId("top_up_processing_notice"),
    ).toBeInTheDocument();
    expect(charge).toHaveBeenCalledTimes(1);
    expect(charge).toHaveBeenCalledWith(80, "USD");
    expect(fetchOpenDeposits).toHaveBeenCalledTimes(2);
    expect(topUpDeposit).not.toHaveBeenCalled();
  });
});
