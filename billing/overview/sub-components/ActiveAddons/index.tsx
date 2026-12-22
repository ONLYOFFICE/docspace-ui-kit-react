import { useEffect } from "react";
import { observer } from "mobx-react";

import { Text } from "../../../../components/text";
import { Link } from "../../../../components/link";
import { useCommonTranslation } from "../../../../utils/i18n";

import { usePaymentStore } from "../../../store/PaymentStoreProvider";
import { useServiceLimitStore } from "../../../store/ServiceLimitStoreProvider";

import { isAiService } from "./utils";
import { AddonGroup } from "./sub-components/AddonGroup";
import { QuotaRow } from "./sub-components/QuotaRow";
import { AiSpending } from "./sub-components/AiSpending";
import overviewStyles from "../../Overview.module.scss";
import styles from "./ActiveAddons.module.scss";

type ActiveAddonsProps = {
  onManageAddons?: () => void;
  onOpenContacts?: () => void;
};

const ActiveAddons = ({
  onManageAddons,
  onOpenContacts,
}: ActiveAddonsProps) => {
  const t = useCommonTranslation();
  const { activeServices } = usePaymentStore();
  const { fetchOverviewLimits } = useServiceLimitStore();

  useEffect(() => {
    fetchOverviewLimits().catch((e: unknown) => console.error(e));
  }, []);

  const subscriptions = activeServices.filter((item) => item.subscription);
  const payAsYouGo = activeServices.filter((item) => !item.subscription);
  const aiServices = payAsYouGo.filter(isAiService);
  const otherServices = payAsYouGo.filter((item) => !isAiService(item));

  return (
    <div className={overviewStyles.card} data-testid="overview_active_addons">
      <div className={overviewStyles.cardHeader}>
        <Text fontSize="14px" fontWeight={700}>
          {t("ActiveAddons")}
        </Text>
        {onManageAddons ? (
          <Link
            onClick={onManageAddons}
            textDecoration="underline"
            color="accent"
            fontWeight={600}
            dataTestId="overview_manage_addons_link"
          >
            {t("Manage")}
          </Link>
        ) : null}
      </div>

      <Text
        fontSize="18px"
        fontWeight={700}
        className={overviewStyles.cardValue}
      >
        {activeServices.length}
      </Text>

      {activeServices.length === 0 ? (
        <div className={overviewStyles.emptyState}>
          <div className={overviewStyles.emptyContent}>
            <Text
              fontSize="12px"
              fontWeight={600}
              className={overviewStyles.mutedTitle}
            >
              {t("NoActiveAddons")}
            </Text>
            <Text fontSize="12px" className={overviewStyles.mutedTitle}>
              {t("NoActiveAddonsDesc")}
            </Text>
          </div>
        </div>
      ) : (
        <div className={styles.addonsBody}>
          <div className={styles.addonsList}>
            <AddonGroup label={t("Subscriptions")}>
              {subscriptions.map((item) => (
                <QuotaRow key={item.service} item={item} />
              ))}
            </AddonGroup>
            <AddonGroup label={t("PayAsYouGo")}>
              {[
                ...otherServices.map((item) => (
                  <QuotaRow key={item.service} item={item} />
                )),
                ...(aiServices.length > 0
                  ? [
                      <AiSpending
                        key="ai"
                        services={aiServices}
                        onOpenContacts={onOpenContacts}
                      />,
                    ]
                  : []),
              ]}
            </AddonGroup>
          </div>
        </div>
      )}
    </div>
  );
};

export default observer(ActiveAddons);
