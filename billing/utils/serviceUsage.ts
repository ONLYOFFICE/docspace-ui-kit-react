import type { TTranslation } from "../../utils/common";
import type {
  OperationSource,
  TServiceUsage,
  TServiceUsageMonthly,
} from "../types";
import {
  ADMIN,
  AI_TOOLS,
  BACKUP_SERVICE,
  DISK_STORAGE,
  MANAGER,
  STORAGE_ENUM,
} from "../constants";
import { isDocsConnectServiceName } from "./docs-connect";
import { formatCompactNumber, sumAmounts } from "./common";

/**
 * Localized per-unit price label for a service, e.g. "$12.00/user". The unit
 * word is translated per service so each language localizes it correctly.
 * Returns an empty string for services without a defined unit rate.
 */
export const getServiceUnitRate = (
  t: TTranslation,
  service: string,
  price: string,
): string => {
  if (isDocsConnectServiceName(service))
    return t("Common:SpendRatePerUser", { price });

  switch (service) {
    case ADMIN:
    case MANAGER:
      return t("Common:SpendRatePerAdmin", { price });
    case DISK_STORAGE:
    case STORAGE_ENUM:
      return t("Common:SpendRatePerGB", { price });
    default:
      return "";
  }
};

/**
 * Human-readable usage summary for a single service, e.g. "Admins: 50",
 * "Tokens: 14.28M" or "Billed backups: 18".
 */
export const getServiceUsageSubLabel = (
  t: TTranslation,
  item: TServiceUsage,
  language?: string,
): string => {
  if (item.service === BACKUP_SERVICE)
    return t("Common:BilledBackups", { count: item.totalQuantity });

  if (item.service === AI_TOOLS)
    return t("Common:UnitCount", {
      unit: item.serviceUnit,
      count: formatCompactNumber(item.totalQuantity, language),
    });

  if (!item.serviceUnit) return "—";

  return t("Common:UnitCount", {
    unit: item.serviceUnit,
    count: item.totalQuantity,
  });
};

type TSpendRow = Pick<
  TServiceUsageMonthly,
  "currency" | "totalAmount" | "accountAmount" | "accountCurrency"
>;

// Rows come per currency of the operations; the wallet paid them all in its account currency.
const mergeSpend = <T extends TSpendRow>(
  rows: T[],
  getKey: (row: T) => string | number,
  merge: (into: T, row: T) => Partial<T>,
): T[] => {
  const merged = new Map<string, T>();

  rows.forEach((source) => {
    const row =
      source.accountAmount != null && source.accountCurrency
        ? {
            ...source,
            totalAmount: source.accountAmount,
            currency: source.accountCurrency,
          }
        : source;
    const key = `${getKey(row)}|${row.currency}`;
    const into = merged.get(key);

    merged.set(
      key,
      into
        ? {
            ...into,
            ...merge(into, row),
            totalAmount: sumAmounts([into.totalAmount, row.totalAmount]),
            accountAmount:
              into.accountAmount != null && row.accountAmount != null
                ? sumAmounts([into.accountAmount, row.accountAmount])
                : undefined,
          }
        : row,
    );
  });

  return [...merged.values()];
};

const mergeSources = (sources: OperationSource[]) => {
  const merged = new Map<string, OperationSource>();

  sources.forEach((source) => {
    const key = `${source.subAccount}|${source.isBonus}`;
    const into = merged.get(key);

    merged.set(
      key,
      into
        ? { ...into, amount: sumAmounts([into.amount, source.amount]) }
        : source,
    );
  });

  return [...merged.values()];
};

export const mergeServiceUsage = (rows: TServiceUsage[]) =>
  mergeSpend(
    rows,
    (row) => row.service,
    (into, row) => ({
      totalQuantity: into.totalQuantity + row.totalQuantity,
      operationCount: into.operationCount + row.operationCount,
      sources:
        into.sources || row.sources
          ? mergeSources([...(into.sources ?? []), ...(row.sources ?? [])])
          : into.sources,
    }),
  );

export const mergeMonthlyUsage = (rows: TServiceUsageMonthly[]) =>
  mergeSpend(
    rows,
    (row) => `${row.year}-${row.month}`,
    (into, row) => ({
      operationCount: into.operationCount + row.operationCount,
    }),
  );
