import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";

import SimpleTopUpDialogWrapper from "./SimpleTopUpDialogWrapper";
import TopUpModal from "./TopUpModal";

const mocks = vi.hoisted(() => ({
  topUp: vi.fn(),
  dialogProps: vi.fn(),
  buttonsProps: vi.fn(),
}));

vi.mock("../../store/PaymentStoreProvider", () => ({
  usePaymentStore: () => ({
    topUpByAmount: mocks.topUp,
    tariff: {},
    formatWalletCurrency: () => "$0",
    setVisibleWalletSetting: vi.fn(),
  }),
}));
vi.mock("../../../providers/api", () => ({
  useApi: () => ({ paymentApi: {}, rawApiClient: {} }),
}));
vi.mock("./SimpleTopUpDialog", () => ({
  default: (props: object) => {
    mocks.dialogProps(props);
    return null;
  },
}));
vi.mock("./sub-components/TopUpButtons", () => ({
  default: (props: object) => {
    mocks.buttonsProps(props);
    return null;
  },
}));
vi.mock("./sub-components/PaymentMethod", () => ({ default: () => null }));
vi.mock("./sub-components/Amount", () => ({ default: () => null }));
vi.mock("./sub-components/AutoPayments", () => ({ default: () => null }));

describe("manual top-ups go through the billing store", () => {
  it("in the top-up dialog", () => {
    render(<SimpleTopUpDialogWrapper visible onClose={vi.fn()} />);

    expect(mocks.dialogProps).toHaveBeenCalledWith(
      expect.objectContaining({ topUp: mocks.topUp }),
    );
  });

  it("in the top-up panel", () => {
    render(<TopUpModal visible onClose={vi.fn()} />);

    expect(mocks.buttonsProps).toHaveBeenCalledWith(
      expect.objectContaining({ onTopUpBalance: mocks.topUp }),
    );
  });
});
