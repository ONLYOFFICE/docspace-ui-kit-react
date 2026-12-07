import { observer } from "mobx-react";

import { useCommonTranslation } from "../../../../../utils/i18n";
import { CommonTrans } from "../../../../../utils/i18n/CommonTrans";

import { usePaymentStore } from "../../../../store/PaymentStoreProvider";
import { useServicesStore } from "../../../../store/ServicesStoreProvider";
import { getCurrencySymbol } from "../../../../utils/common";
import SpendAmount from "../../../../shared/spend-amount";
import type { TActiveService } from "../../../../types";

import { findUsage, getAiTitle } from "../utils";
import type { TActiveLimit } from "../utils";
import { AddonRow, Muted } from "./AddonRow";
import { PerUserLimitHint } from "./PerUserLimitHint";
import styles from "../ActiveAddons.module.scss";

type AiUserLimitRowProps = {
  services: TActiveService[];
  limit: TActiveLimit;
  onOpenContacts?: () => void;
};

export const AiUserLimitRow = observer(
  ({ services, limit, onOpenContacts }: AiUserLimitRowProps) => {
    const t = useCommonTranslation();
    const { walletCodeCurrency, language } = usePaymentStore();
    const { serviceUsage } = useServicesStore();

    const usages = services.map((item) =>
      findUsage(serviceUsage, item.service),
    );
    const currency =
      usages.find((usage) => usage?.currency)?.currency || walletCodeCurrency;
    const totalSpent = usages.reduce(
      (sum, usage) => sum + (usage?.totalAmount ?? 0),
      0,
    );

    return (
      <AddonRow
        title={getAiTitle(t, services)}
        unit={getCurrencySymbol(currency, language)}
        className={styles.addonRowWithHint}
        value={
          <span className={styles.addonUsageGroup}>
            <CommonTrans
              i18nKey="SpentThisMonth"
              values={{
                amount: (
                  <SpendAmount
                    key="amount"
                    amount={totalSpent}
                    currency={currency}
                    tooltipId="addon-spend-ai-per-user"
                  />
                ),
              }}
              components={{ 1: <Muted /> }}
            />
          </span>
        }
      >
        <PerUserLimitHint limit={limit} onOpenContacts={onOpenContacts} />
      </AddonRow>
    );
  },
);
