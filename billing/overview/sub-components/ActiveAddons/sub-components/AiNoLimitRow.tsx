import { observer } from "mobx-react";

import { useCommonTranslation } from "../../../../../utils/i18n";

import { usePaymentStore } from "../../../../store/PaymentStoreProvider";
import { useServicesStore } from "../../../../store/ServicesStoreProvider";
import { getCurrencySymbol } from "../../../../utils/common";
import SpendAmount from "../../../../shared/spend-amount";
import type { TActiveService } from "../../../../types";

import { findUsage } from "../utils";
import { AddonRow, Muted } from "./AddonRow";

export const AiNoLimitRow = observer(({ item }: { item: TActiveService }) => {
  const t = useCommonTranslation();
  const { walletCodeCurrency, language } = usePaymentStore();
  const { serviceUsage } = useServicesStore();

  const usage = findUsage(serviceUsage, item.service);
  const currency = usage?.currency || walletCodeCurrency;

  return (
    <AddonRow
      title={item.title}
      unit={getCurrencySymbol(currency, language)}
      value={
        <>
          <SpendAmount
            amount={usage?.totalAmount ?? 0}
            currency={currency}
            tooltipId={`addon-spend-${item.service}`}
          />
          <Muted>{` / ${t("NoLimit")}`}</Muted>
        </>
      }
    />
  );
});
