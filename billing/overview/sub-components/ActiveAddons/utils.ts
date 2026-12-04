import type { TTranslation } from "../../../../utils/common";

import { AI_SEARCH, AI_TOOLS, AI_TOOLS_BYOK } from "../../../constants";
import type { TActiveService, TServiceUsage } from "../../../types";
import type { TServiceLimit } from "../../../shared/service-limits/common/types";

export type TActiveLimit = TServiceLimit & { amountValue: number };

const AI_SERVICES = [AI_TOOLS, AI_TOOLS_BYOK, AI_SEARCH];

export const isAiService = (item: TActiveService) =>
  AI_SERVICES.includes(item.service);

export const isLimitActive = (
  limit: TServiceLimit | null,
): limit is TActiveLimit =>
  Boolean(limit?.enabled && limit.amountValue !== null);

export const findUsage = (list: TServiceUsage[], service: string) =>
  list.find((usage) => usage.service === service) ??
  list.find(
    (usage) =>
      !!usage.service &&
      (service.includes(usage.service) || usage.service.includes(service)),
  );

export const getAiTitle = (t: TTranslation, services: TActiveService[]) =>
  services.length > 1 ? t("AIToolsAndSearch") : services[0].title;
