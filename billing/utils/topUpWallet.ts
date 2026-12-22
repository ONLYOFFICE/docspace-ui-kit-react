import type { PaymentApi } from "@onlyoffice/docspace-api-sdk";

import type { TTranslation } from "../../utils/common";

/**
 * Why the wallet was not topped up: the payment was declined, nobody knows
 * whether it went through, or it was not made because the balance is unknown or
 * lower than shown.
 */
export type TTopUpFailure = "declined" | "unconfirmed" | "notCharged";

export class TopUpError extends Error {
  failure: TTopUpFailure;

  constructor(failure: TTopUpFailure, options?: ErrorOptions) {
    super(`Wallet top-up ${failure}`, options);
    this.name = "TopUpError";
    this.failure = failure;
  }
}

/**
 * A request that got no answer, a failure of the billing service (402) and a
 * server error say nothing about the charge: it may have been made. The other
 * answers (400, 403, 404, 429) come before it.
 */
const isChargeUnknown = (error: unknown) => {
  const status = (error as { response?: { status?: number } } | null)?.response
    ?.status;

  return status === undefined || status === 402 || status >= 500;
};

/**
 * Charges the payment method and adds the amount to the wallet. Resolves only
 * when the payment was accepted. After a {@link TopUpError} with the failure
 * `unconfirmed` another top-up can charge the payer twice.
 */
export const topUpWallet = async (
  paymentApi: PaymentApi,
  amount: number,
  currency: string,
) => {
  let accepted: unknown;

  try {
    const res = await paymentApi.topUpDeposit({
      topUpDepositRequestDto: { amount, currency },
    });
    accepted = res?.data?.response;
  } catch (error) {
    if (isChargeUnknown(error))
      throw new TopUpError("unconfirmed", { cause: error });

    throw error;
  }

  if (accepted === false) throw new TopUpError("declined");
  if (!accepted) throw new TopUpError("unconfirmed");
};

export const isUnconfirmedTopUp = (error: unknown) =>
  error instanceof TopUpError && error.failure === "unconfirmed";

export const isDeclinedTopUp = (error: unknown) =>
  error instanceof TopUpError && error.failure === "declined";

/** The error to show for a failed top-up, in the user's language. */
export const localizeTopUpError = (error: unknown, t: TTranslation) => {
  if (!(error instanceof TopUpError)) return error as Error;

  const messages: Record<TTopUpFailure, string> = {
    declined: t("TopUpDeclined"),
    unconfirmed: t("TopUpUnconfirmed"),
    notCharged: t("InsufficientFundsCheckCredits"),
  };

  return new Error(messages[error.failure], { cause: error });
};
