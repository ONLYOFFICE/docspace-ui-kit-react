import { makeAutoObservable, runInAction } from "mobx";
import type { AxiosInstance } from "axios";
import { DateTime } from "luxon";

import type PaymentStore from "./PaymentStore";
import type { TServiceUsage } from "../types";
import { getAppTimezone } from "../../utils/date";

import {
  createServiceLimit,
  deleteServiceLimit,
  getGlobalServiceLimit,
  getTotalServiceLimit,
  updateServiceLimit,
} from "../shared/service-limits/common/api";
import type {
  TServiceLimit,
  TServiceLimitPeriod,
  TServiceLimitScope,
} from "../shared/service-limits/common/types";
import { toZonedIso } from "../shared/service-limits/common/utils";

class ServiceLimitStore {
  #api: AxiosInstance;

  #paymentStore: PaymentStore;

  portalLimit: TServiceLimit | null = null;

  userLimit: TServiceLimit | null = null;

  portalLimitUsage: TServiceUsage[] = [];

  isLoading = false;

  isInit = false;

  isPortalSaving = false;

  isUserSaving = false;

  constructor(api: AxiosInstance, paymentStore: PaymentStore) {
    this.#api = api;
    this.#paymentStore = paymentStore;

    makeAutoObservable(this);
  }

  fetchAll = async () => {
    this.isLoading = true;

    const { balance, fetchBalance, tariff } = this.#paymentStore;

    const requests: Promise<unknown>[] = [
      this.fetchPortalLimit(),
      this.fetchUserLimit(),
      tariff.fetchCustomerInfo(),
    ];

    if (!balance) requests.push(fetchBalance());

    try {
      await Promise.all(requests);
    } finally {
      runInAction(() => {
        this.isLoading = false;
        this.isInit = true;
      });
    }
  };

  fetchPortalLimit = async () => {
    const limit = await getTotalServiceLimit(this.#api);

    runInAction(() => {
      this.portalLimit = limit;
    });
  };

  fetchOverviewLimits = async () => {
    await Promise.all([this.fetchPortalLimit(), this.fetchUserLimit()]);
    await this.fetchPortalLimitUsage();
  };

  fetchPortalLimitUsage = async () => {
    const limit = this.portalLimit;
    const usage = limit?.enabled ? limit.usage : null;

    if (!usage?.periodStart) {
      runInAction(() => {
        this.portalLimitUsage = [];
      });
      return;
    }

    const timezone = getAppTimezone();
    const from = DateTime.fromISO(toZonedIso(usage.periodStart)).setZone(
      timezone,
    );
    const to = usage.periodEnd
      ? DateTime.fromISO(toZonedIso(usage.periodEnd)).setZone(timezone)
      : DateTime.now().setZone(timezone);

    const { data } = await this.#api.get(
      "api/2.0/portal/payment/customer/usage",
      {
        params: {
          offset: 0,
          limit: 25,
          StartDate: this.#paymentStore.formatDate(from),
          EndDate: this.#paymentStore.formatDate(to),
          mergeByok: true,
        },
      },
    );

    runInAction(() => {
      this.portalLimitUsage = (data?.response?.collection ??
        []) as TServiceUsage[];
    });
  };

  fetchUserLimit = async () => {
    const limit = await getGlobalServiceLimit(this.#api);

    runInAction(() => {
      this.userLimit = limit;
    });
  };

  savePortalLimit = async (amount: number, period: TServiceLimitPeriod) => {
    this.isPortalSaving = true;

    try {
      await this.#applyLimit("Total", this.portalLimit, amount, period);
    } finally {
      await this.fetchPortalLimit().catch(() => {});
      runInAction(() => {
        this.isPortalSaving = false;
      });
    }
  };

  saveUserLimit = async (amount: number, period: TServiceLimitPeriod) => {
    this.isUserSaving = true;

    try {
      await this.#applyLimit("Global", this.userLimit, amount, period);
    } finally {
      await this.fetchUserLimit().catch(() => {});
      runInAction(() => {
        this.isUserSaving = false;
      });
    }
  };

  setPortalLimitEnabled = async (enabled: boolean) => {
    if (!this.portalLimit) return;
    this.isPortalSaving = true;

    try {
      await updateServiceLimit(this.#api, { id: this.portalLimit.id, enabled });
      await this.fetchPortalLimit();
    } finally {
      runInAction(() => {
        this.isPortalSaving = false;
      });
    }
  };

  setUserLimitEnabled = async (enabled: boolean) => {
    if (!this.userLimit) return;
    this.isUserSaving = true;

    try {
      await updateServiceLimit(this.#api, { id: this.userLimit.id, enabled });
      await this.fetchUserLimit();
    } finally {
      runInAction(() => {
        this.isUserSaving = false;
      });
    }
  };

  #applyLimit = async (
    scope: TServiceLimitScope,
    current: TServiceLimit | null,
    amount: number,
    period: TServiceLimitPeriod,
  ) => {
    if (current && current.period === period) {
      await updateServiceLimit(this.#api, {
        id: current.id,
        amountValue: amount,
        enabled: true,
      });

      return;
    }

    if (current) await deleteServiceLimit(this.#api, current.id);

    await createServiceLimit(this.#api, { scope, amountValue: amount, period });
  };
}

export default ServiceLimitStore;
