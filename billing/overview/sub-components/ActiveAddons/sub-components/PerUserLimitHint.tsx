import { observer } from "mobx-react";

import { Link } from "../../../../../components/link";
import { CommonTrans } from "../../../../../utils/i18n/CommonTrans";

import { usePaymentStore } from "../../../../store/PaymentStoreProvider";
import type { TServiceLimitPeriod } from "../../../../shared/service-limits/common/types";

import type { TActiveLimit } from "../utils";
import { Caption } from "./AddonRow";

type PerUserLimitHintProps = {
  limit: TActiveLimit;
  onOpenContacts?: () => void;
};

export const PerUserLimitHint = observer(
  ({ limit, onOpenContacts }: PerUserLimitHintProps) => {
    const { walletCodeCurrency, formatWalletCurrency } = usePaymentStore();

    const values = {
      amount: formatWalletCurrency(
        limit.amountValue,
        2,
        limit.currency || walletCodeCurrency,
      ),
    };
    const components = {
      1: onOpenContacts ? (
        <Link
          fontSize="12px"
          fontWeight={600}
          color="accent"
          onClick={onOpenContacts}
          dataTestId="overview_addons_contacts_link"
        />
      ) : (
        <span />
      ),
    };

    const sentence = (period: TServiceLimitPeriod) => {
      switch (period) {
        case "Week":
          return (
            <CommonTrans
              i18nKey="AddonPerUserLimitWeek"
              values={values}
              components={components}
            />
          );
        case "Month":
          return (
            <CommonTrans
              i18nKey="AddonPerUserLimitMonth"
              values={values}
              components={components}
            />
          );
        case "Lifetime":
          return (
            <CommonTrans
              i18nKey="AddonPerUserLimitLifetime"
              values={values}
              components={components}
            />
          );
        default:
          return (
            <CommonTrans
              i18nKey="AddonPerUserLimitDay"
              values={values}
              components={components}
            />
          );
      }
    };

    return <Caption>{sentence(limit.period)}</Caption>;
  },
);
