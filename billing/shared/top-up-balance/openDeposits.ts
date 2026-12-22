import type { AxiosInstance } from "axios";

import { formatBillingDate, formatCurrencyValue } from "../../utils/common";

const OPEN_DEPOSITS_PATH = "api/2.0/portal/payment/deposit/open";

export type TOpenDepositStatus = "Processing" | "ActionRequired";

export type TOpenDeposit = {
  status: TOpenDepositStatus;
  /** What the top-up adds to the wallet, before tax. */
  amount: number;
  currency: string;
  created: string;
};

export type TProcessingDepositsSummary = {
  amount: string;
  /** Set only for a single top-up with a readable date. */
  date?: string;
};

/** Accepts "Processing", "processing" and "action_required" alike. */
const parseStatus = (value: unknown): TOpenDepositStatus | null => {
  const status = String(value ?? "")
    .replace(/_/g, "")
    .toLowerCase();

  if (status === "processing") return "Processing";
  if (status === "actionrequired") return "ActionRequired";
  return null;
};

const parseDeposit = (raw: Record<string, unknown>): TOpenDeposit | null => {
  const status = parseStatus(raw?.status);
  const currency = String(raw?.currency ?? "").toUpperCase();

  if (!status || !currency) return null;

  return {
    status,
    amount: Number(raw.amount ?? 0),
    currency,
    created: String(raw.created ?? ""),
  };
};

export const getOpenDeposits = async (
  api: AxiosInstance,
  signal?: AbortSignal,
): Promise<TOpenDeposit[]> => {
  const { data } = await api.get(OPEN_DEPOSITS_PATH, { signal });
  const rawDeposits: unknown = data?.response?.deposits;

  if (!Array.isArray(rawDeposits)) return [];

  return rawDeposits
    .map(parseDeposit)
    .filter((deposit): deposit is TOpenDeposit => deposit !== null);
};

const sumByCurrency = (deposits: TOpenDeposit[]) => {
  const totals = new Map<string, number>();

  deposits.forEach(({ currency, amount }) => {
    totals.set(currency, (totals.get(currency) ?? 0) + amount);
  });

  return totals;
};

const formatTotals = (totals: Map<string, number>, language: string) => {
  const amounts = [...totals].map(([currency, total]) => {
    const fractionDigits = Number.isInteger(total) ? 0 : 2;

    return formatCurrencyValue(language, total, currency, fractionDigits);
  });

  return new Intl.ListFormat(language, { type: "conjunction" }).format(amounts);
};

export const summarizeProcessingDeposits = (
  deposits: TOpenDeposit[],
  language: string,
): TProcessingDepositsSummary | null => {
  const processing = deposits.filter(
    (deposit) => deposit.status === "Processing",
  );

  if (!processing.length) return null;

  const amount = formatTotals(sumByCurrency(processing), language);

  if (processing.length > 1) return { amount };

  // An unreadable date comes back empty, and the notice then speaks of several top-ups.
  const date =
    formatBillingDate(processing[0].created, language, "DATE_MONTH_DAY") ||
    undefined;

  return { amount, date };
};
