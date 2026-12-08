import { observer } from "mobx-react";

import { useServiceLimitStore } from "../../../../store/ServiceLimitStoreProvider";
import type { TActiveService } from "../../../../types";

import { isLimitActive } from "../utils";
import { AiNoLimitRow } from "./AiNoLimitRow";
import { AiPortalLimitRow } from "./AiPortalLimitRow";
import { AiUserLimitRow } from "./AiUserLimitRow";

type AiSpendingProps = {
  services: TActiveService[];
  onOpenContacts?: () => void;
};

export const AiSpending = observer(
  ({ services, onOpenContacts }: AiSpendingProps) => {
    const { portalLimit, userLimit } = useServiceLimitStore();

    if (isLimitActive(portalLimit) && portalLimit.usage)
      return (
        <AiPortalLimitRow
          services={services}
          limit={portalLimit}
          usage={portalLimit.usage}
        />
      );

    if (isLimitActive(userLimit))
      return (
        <AiUserLimitRow
          services={services}
          limit={userLimit}
          onOpenContacts={onOpenContacts}
        />
      );

    return services.map((item) => (
      <AiNoLimitRow key={item.service} item={item} />
    ));
  },
);
