import type { TBalance } from "../types";
import type { DateTime } from "luxon";
import { formatDate as formatDateUtil } from "../../utils/date";

/**
 * Pure derivations for payment card / wallet state.
 *
 * Single source of truth shared by every payment store (ui-kit billing store
 * and the client PaymentStore) so the logic is defined exactly once. The
 * functions take primitives only and have no store/context dependency.
 */

export type TCardStatusInput = {
  isNonProfit?: boolean;
  isFreeTariff?: boolean;
  walletCustomerEmail?: string | null;
  walletCustomerStatusNotActive?: boolean;
};

export const getCardLinkedOnFreeTariff = (
  isFreeTariff?: boolean,
  walletCustomerEmail?: string | null,
): boolean => !!isFreeTariff && !!walletCustomerEmail;

export const getCardLinkedOnNonProfit = (
  isNonProfit?: boolean,
  walletCustomerEmail?: string | null,
): boolean => {
  if (!isNonProfit) return false;
  if (!walletCustomerEmail) return false;

  return true;
};

export const getIsCardLinkedToPortal = ({
  isNonProfit,
  isFreeTariff,
  walletCustomerEmail,
}: TCardStatusInput): boolean =>
  getCardLinkedOnNonProfit(isNonProfit, walletCustomerEmail) ||
  getCardLinkedOnFreeTariff(isFreeTariff, walletCustomerEmail) ||
  (!isNonProfit && !isFreeTariff);

export const getIsCardMissingOrInactive = ({
  walletCustomerStatusNotActive,
  ...cardStatus
}: TCardStatusInput): boolean =>
  !getIsCardLinkedToPortal(cardStatus) || !!walletCustomerStatusNotActive;

export const getIsPayer = (
  userEmail?: string | null,
  walletCustomerEmail?: string | null,
): boolean => {
  if (!userEmail || !walletCustomerEmail) return false;

  return userEmail.toLowerCase() === walletCustomerEmail.toLowerCase();
};

export const getIsStripePortalAvailable = (
  isOwner?: boolean,
  isPayer?: boolean,
): boolean => !!isOwner || !!isPayer;

export const formatPaymentDate = (
  date: DateTime,
  timeType?: "start" | "end",
): string => {
  if (!timeType) {
    return formatDateUtil(date, "yyyy-MM-dd'T'HH:mm:ss", { locale: "en" });
  }

  const dateStr = formatDateUtil(date, "yyyy-MM-dd", { locale: "en" });
  const timeTypeValue = timeType === "start" ? "00:00:00" : "23:59:59";

  return `${dateStr}T${timeTypeValue}`;
};

export const getAccountCurrency = (data: TBalance): string | undefined => {
  const balance = data && typeof data !== "number" ? data : null;

  return balance?.accountCurrency || undefined;
};

// Without accountCurrency (an older server) the first sub-account is the wallet.
const getAccountSubAccount = (data: TBalance) => {
  const balance = data && typeof data !== "number" ? data : null;
  const accountCurrency = getAccountCurrency(data);
  if (!accountCurrency) return balance?.subAccounts?.[0];

  return balance?.subAccounts?.find((sub) => sub.currency === accountCurrency);
};

export const getWalletBalanceAmount = (data: TBalance): number =>
  getAccountSubAccount(data)?.amount ?? 0;

export const getWalletBalanceCurrency = (
  data: TBalance,
  defaultCurrency = "USD",
): string =>
  getAccountCurrency(data) ??
  getAccountSubAccount(data)?.currency ??
  defaultCurrency;

type TPriced = { price?: { isoCurrencySymbol?: string | null } | null };

export const getWalletServicesCurrency = (services: Iterable<unknown>) => {
  for (const service of services) {
    const currency = (service as TPriced | undefined)?.price?.isoCurrencySymbol;
    if (currency) return currency;
  }

  return "";
};

export const isPricedInOtherCurrency = (
  priced: unknown,
  walletCurrency: string,
) => {
  const currency = (priced as TPriced | undefined)?.price?.isoCurrencySymbol;

  return !!currency && currency !== walletCurrency;
};
