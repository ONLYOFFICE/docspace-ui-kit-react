import { observer } from "mobx-react";

import { Text } from "../../../../../components/text";
import { useCommonTranslation } from "../../../../../utils/i18n";

import { usePaymentStore } from "../../../../store/PaymentStoreProvider";
import { useServiceLimitStore } from "../../../../store/ServiceLimitStoreProvider";
import { getCurrencySymbol } from "../../../../utils/common";
import SpendAmount from "../../../../shared/spend-amount";
import type { TActiveService } from "../../../../types";
import type { TServiceLimitUsage } from "../../../../shared/service-limits/common/types";
import {
  formatPeriodEnd,
  getLimitUsagePercent,
} from "../../../../shared/service-limits/common/utils";

import { findUsage, getAiTitle } from "../utils";
import type { TActiveLimit } from "../utils";
import { AddonRow, Caption, Muted } from "./AddonRow";
import { UsageBar, getBarClass } from "./UsageBar";
import type { BarSegment } from "./UsageBar";
import styles from "../ActiveAddons.module.scss";

const LEGEND_SEPARATOR = "·";

type AiPortalLimitRowProps = {
  services: TActiveService[];
  limit: TActiveLimit;
  usage: TServiceLimitUsage;
};

export const AiPortalLimitRow = observer(
  ({ services, limit, usage }: AiPortalLimitRowProps) => {
    const t = useCommonTranslation();
    const { walletCodeCurrency, formatWalletCurrency, language } =
      usePaymentStore();
    const { portalLimitUsage } = useServiceLimitStore();

    const currency = limit.currency || walletCodeCurrency;
    const toPercent = (amount: number) =>
      getLimitUsagePercent(amount, limit.amountValue);

    const spentByService = services.map((item) => ({
      item,
      amount: findUsage(portalLimitUsage, item.service)?.totalAmount ?? 0,
    }));
    const hasPerServiceSpending = spentByService.some(
      (entry) => entry.amount > 0,
    );

    const segments: BarSegment[] = hasPerServiceSpending
      ? spentByService.map(({ item, amount }) => ({
          key: item.service,
          className: getBarClass(item.service),
          percent: toPercent(amount),
        }))
      : [
          {
            key: "total",
            className: styles.addonBarAiTools,
            percent: toPercent(usage.amountConsumed),
          },
        ];

    const resetText =
      limit.period === "Lifetime"
        ? t("AddonLimitLifetime")
        : t("LimitResets", {
            date: formatPeriodEnd(usage.periodEnd, language),
          });

    return (
      <AddonRow
        title={getAiTitle(t, services)}
        unit={getCurrencySymbol(currency, language)}
        value={
          <>
            <SpendAmount
              amount={usage.amountConsumed}
              currency={currency}
              tooltipId="addon-spend-ai-limit"
              exactInTooltip
            />
            <Muted>
              {` / ${formatWalletCurrency(limit.amountValue, 2, currency)}`}
            </Muted>
          </>
        }
      >
        <UsageBar segments={segments} />
        {hasPerServiceSpending && services.length > 1 ? (
          <Text fontSize="12px" className={styles.addonLegend}>
            {spentByService.map(({ item, amount }, index) => (
              <span key={item.service} className={styles.addonLegendItem}>
                {index > 0 ? <span>{LEGEND_SEPARATOR}</span> : null}
                <span
                  className={`${styles.addonLegendDot} ${getBarClass(item.service)}`}
                />
                {`${item.title}:`}
                <SpendAmount
                  amount={amount}
                  currency={currency}
                  fontSize="12px"
                  className={styles.addonLegendAmount}
                  tooltipId={`addon-legend-${item.service}`}
                  exactInTooltip
                />
              </span>
            ))}
          </Text>
        ) : null}
        <Caption>{resetText}</Caption>
      </AddonRow>
    );
  },
);
