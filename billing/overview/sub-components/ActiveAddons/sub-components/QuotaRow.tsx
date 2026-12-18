import { observer } from "mobx-react";

import { Text } from "../../../../../components/text";
import { useCommonTranslation } from "../../../../../utils/i18n";

import { useServicesStore } from "../../../../store/ServicesStoreProvider";
import { formatCompactNumber } from "../../../../utils/common";
import { BACKUP_SERVICE } from "../../../../constants";
import type { TActiveService } from "../../../../types";
import { getLimitUsagePercent } from "../../../../shared/service-limits/common/utils";

import { findUsage } from "../utils";
import { AddonRow, Muted } from "./AddonRow";
import { UsageBar } from "./UsageBar";
import styles from "../ActiveAddons.module.scss";

export const QuotaRow = observer(({ item }: { item: TActiveService }) => {
  const t = useCommonTranslation();
  const { serviceUsage } = useServicesStore();

  const unit =
    item.service === BACKUP_SERVICE ? t("BackupCopiesUnit") : item.serviceUnit;
  const used =
    item.used ?? findUsage(serviceUsage, item.service)?.totalQuantity ?? 0;
  const hasLimit = item.limit > 0;

  return (
    <AddonRow
      title={item.title}
      unit={unit}
      value={
        <>
          <Text fontSize="13px" fontWeight={600}>
            {formatCompactNumber(used)}
          </Text>
          <Muted>
            {hasLimit
              ? ` / ${formatCompactNumber(item.limit)}`
              : ` / ${t("NoLimit")}`}
          </Muted>
        </>
      }
    >
      {hasLimit ? (
        <UsageBar
          segments={[
            {
              key: item.service,
              className: styles.addonBarQuota,
              percent: getLimitUsagePercent(used, item.limit),
            },
          ]}
        />
      ) : null}
    </AddonRow>
  );
});
