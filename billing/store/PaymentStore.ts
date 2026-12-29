import { makeAutoObservable, runInAction } from "mobx";
import { ProductQuantityType } from "@onlyoffice/docspace-api-sdk";
import type {
  PaymentApi,
  PaymentUrlRequestDto,
  ProfilesApi,
  PortalQuotaApi,
  CommonSettingsApi,
  TenantQuotaFeatureDto,
  QuotaDto,
  TenantWalletSettings,
  TenantWalletService,
  OperationDto,
} from "@onlyoffice/docspace-api-sdk";

export type TransactionSourceType =
  "Agent" | "File" | "Folder" | "Room" | "Form" | "KnowledgeBase";

export type OperationTokenUsage = {
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  cacheWriteTokens: number;
  reasoningTokens: number;
  imageTokens: number;
};

export type WalletOperationDto = Omit<
  OperationDto,
  "date" | "agentId" | "agentTitle"
> & {
  date?: string;
  sourceId?: string | null;
  sourceTitle?: string | null;
  sourceType?: TransactionSourceType | null;
  tokenUsage?: OperationTokenUsage | null;
  sources?: OperationSource[] | null;
  cost?: number | null;
  byok?: boolean;
  provider?: string | null;
};

import { toastr } from "../../components/toast";
import type { TData } from "../../components/toast";
import type {
  OperationSource,
  TAccountingPrice,
  TActiveService,
  TBalance,
  TGoodwill,
  TGoodwillLot,
  TInvoice,
  TInvoiceInitiatorFilter,
  TPromoCodeResult,
  TInvoicesPage,
  TServiceUsage,
  TUsagePeriodKey,
} from "../types";
import {
  daysUntil,
  formatCurrencyValue,
  formatPercentValue,
  sumAmounts,
} from "../utils/common";
import {
  getCardLinkedOnFreeTariff,
  getCardLinkedOnNonProfit,
  getIsCardLinkedToPortal,
  getIsCardMissingOrInactive,
  getIsPayer,
  getIsStripePortalAvailable,
  getWalletBalanceAmount,
  getWalletBalanceCurrency,
  getWalletServicesCurrency,
  isPricedInOtherCurrency,
  formatPaymentDate,
} from "../utils/paymentSelectors";
import {
  applyServiceQuotaToMap,
  parseServicesQuotasMap,
} from "../utils/parsers";
import { getUsageRange } from "../usage/utils";
import { getServiceRoute } from "../utils/url";
import { mergeServiceUsage } from "../utils/serviceUsage";
import { openLoadingTab } from "../utils/loadingTab";
import {
  isUnconfirmedTopUp,
  localizeTopUpError,
  TopUpError,
  topUpWallet,
} from "../utils/topUpWallet";
import { getOpenDeposits } from "../shared/top-up-balance/openDeposits";
import { isDocsConnectServiceName } from "../utils/docs-connect";
import { combineUrl } from "../../utils/combineUrl";
import { getCookie } from "../../utils/cookie";
import { LANGUAGE } from "../../constants";
import { AnalyticsEvents } from "../../enums";
import {
  AI_ENUM,
  AI_SEARCH,
  AI_SEARCH_ENUM,
  AI_TOOLS,
  AI_TOOLS_BYOK,
  BACKUP_SERVICE,
  STORAGE_TARIFF_DEACTIVATED,
  STORAGE_DEACTIVATION_VISITED,
  STORAGE_PREVIOUS_SUBSCRIPTION_REMOVED,
  WEB_SEARCH,
  DOCS_CONNECT_SERVICE,
  DOCS_CONNECT_DEVPACK_SERVICE,
  DOCS_CONNECT_PRODUCT,
  DOCS_CONNECT_DEVPACK_PRODUCT,
  ADMIN_WALLET,
  ADMIN_WALLET_YEAR,
} from "../constants";
import type { TTranslation } from "../../utils/common";
import {
  now,
  subtractFromDate,
  formatDate as formatDateUtil,
  formatDateLocalized,
  getAppTimezone,
  isSameDay,
} from "../../utils/date";
import { DateTime } from "luxon";
import type {
  TPaymentConfig,
  TPaymentRoutes,
  TServiceFeatureWithPrice,
  TUpcomingPayment,
  TUpcomingPaymentResponse,
  TWalletServiceQuota,
} from "../types";
import type { TApiClient } from "../../providers/api/ApiProvider";
import {
  clearPromoCodeReturn,
  isPromoCodeReturn,
} from "../shared/promo-code/promoCodeReturn";
import CurrentTariffStatusStore from "./CurrentTariffStatusStore";
import CurrentQuotasStore from "./CurrentQuotasStore";
import PaymentQuotasStore from "./PaymentQuotasStore";

export const TOTAL_SIZE = "total_size";

const INVOICES_PAGE_SIZE = 25;
const INVOICES_LOADER_DELAY = 500;

export type TTransactionFilterContact = {
  id: string;
  displayName?: string;
};

const PROMO_EXPIRY_WARNING_DAYS = 7;

const getTransactionType = (key: string) => ({
  isCredit: key !== "debit",
  isDebit: key !== "credit",
});

// The billing pages live under the portal settings, which only admins and the
// owner can open, so everyone who reaches this store is an admin. A reading
// such as "an ordinary user sees the payer's data here" or "a guest triggers
// a billing request from this page" does not apply: there is no such user on
// these pages. The flags that matter here are `isOwner` and `isPayer`, which
// tell admins apart from each other.
// Spending can hide an accepted top-up that did arrive, so after this wait the billing service is asked.
const ACCEPTED_TOP_UP_WAIT_MS = 5 * 60 * 1000;

class PaymentStore {
  private paymentApi: PaymentApi;

  private profilesApi: ProfilesApi;

  private commonSettingsApi: CommonSettingsApi;

  #rawApiClient: TApiClient;

  // The last top-up the balance does not show yet.
  #pendingTopUp: {
    balanceBefore: number;
    at: number;
    isAccepted: boolean;
  } | null = null;

  #openingInvoiceIds = new Set<number>();

  #invoicesRequestId = 0;

  #invoicesLoaderTimerId: ReturnType<typeof setTimeout> | null = null;

  #isFetchingInvoices = false;

  private abortControllers: AbortController[] = [];

  private _currentUserEmail = "";

  readonly tariff: CurrentTariffStatusStore;

  readonly quotas: CurrentQuotasStore;

  readonly paymentQuotas: PaymentQuotasStore;

  language = "en";

  userId = "";

  isOwner = false;

  walletHelpUrl = "";

  logoText = "";

  openOnNewPage = true;

  onServicesInit: (() => Promise<unknown>) | undefined = undefined;

  utcOffset = "";

  /** Accounting service fee percents by wallet service name. */
  serviceFeePercents = new Map<string, number>();

  get aiToolsFeePercent() {
    return this.formatServiceFeePercent(AI_TOOLS);
  }

  get aiSearchFeePercent() {
    return this.formatServiceFeePercent(AI_SEARCH);
  }

  formatServiceFeePercent = (serviceName: string) => {
    const value = this.serviceFeePercents.get(serviceName);
    if (value === undefined) return;

    return formatPercentValue(this.language, value);
  };

  routes: TPaymentRoutes = {
    portalPayments: "",
    services: "",
    aiServices: "",
    aiSearch: "",
    backup: "",
    diskStorage: "",
    docsConnect: "",
    wallet: "",
    paymentMethod: "",
  };

  licenseQuota: Record<string, unknown> | null = null;

  salesEmail = "";

  buyUrl = "";

  standaloneMode = true;

  currentLicense = {
    expiresDate: new Date(),
    trialMode: true,
  };

  paymentLink = "";

  accountLink = "";

  isLoading = false;

  isUpdatingBasicSettings = false;

  totalPrice = 30;

  futureTotalPrice = 0;

  tariffDueTodayAmount: number | null = null;

  isTariffDueTodayCalculating = false;

  managersCount = 1;

  maxAvailableManagersCount = 999;

  stepByQuotaForManager = 1;

  minAvailableManagersValue = 1;

  stepByQuotaForTotalSize = 107374182400;

  minAvailableTotalSizeValue = 107374182400;

  isInitPaymentPage = false;

  isLicenseCorrect = false;

  isInitWalletPage = false;

  isInitOverviewPage = false;

  isPaymentMethodInit = false;

  serviceUsage: TServiceUsage[] = [];

  balance: TBalance = 0;

  previousBalance: TBalance = 0;

  defaultWalletCurrency = "";

  goodwill: TGoodwill | null = null;

  cardLinked = "";

  transactionHistory: WalletOperationDto[] = [];

  isTransactionHistoryExist = false;

  upcomingPaymentsData: TUpcomingPaymentResponse[] = [];

  invoices: TInvoice[] = [];

  invoicesTotal = 0;

  isInitInvoices = false;

  isLoadingMoreInvoices = false;

  isInvoicesLoading = false;

  invoiceFilterInitiator: TInvoiceInitiatorFilter = "all";

  defaultInvoiceFilterStartDate: DateTime = (
    subtractFromDate(now(), 6, "months") ?? now()
  ).setLocale(getCookie(LANGUAGE) ?? "en");

  invoiceFilterStartDate: DateTime = this.defaultInvoiceFilterStartDate;

  invoiceFilterEndDate: DateTime = now().setLocale(getCookie(LANGUAGE) ?? "en");

  activeServices: TActiveService[] = [];

  autoPayments: TenantWalletSettings | null = null;

  minBalance: string = "";

  upToBalance: string = "";

  isAutomaticPaymentsEnabled: boolean = false;

  isVisibleWalletSettings = false;

  topUpDialogTab: "purchase" | "promo" = "purchase";

  upToBalanceError = false;

  minBalanceError = false;

  servicesQuotasFeatures: Map<
    string,
    TenantQuotaFeatureDto | TServiceFeatureWithPrice
  > = new Map();

  servicesQuotas: QuotaDto | null = null;

  isShowStorageTariffDeactivatedModal = false;

  isStorageDeactivationVisited = false;

  isPreviousStorageSubscriptionRemoved = false;

  filterSelectedTypeKey = "allTransactions";

  filterStartDate: DateTime = (
    subtractFromDate(now(), 4, "weeks") ?? now()
  ).setLocale(getCookie(LANGUAGE) ?? "en");

  filterEndDate: DateTime = now().setLocale(getCookie(LANGUAGE) ?? "en");

  filterContact: TTransactionFilterContact | null = null;

  savedUsagePeriod: TUsagePeriodKey | null = null;

  isTransactionLoading = false;

  lastTransactionServiceName: string | undefined = undefined;

  defaultFilterStartDate: DateTime = (
    subtractFromDate(now(), 4, "weeks") ?? now()
  ).setLocale(getCookie(LANGUAGE) ?? "en");

  defaultFilterEndDate: DateTime = now().setLocale(getCookie(LANGUAGE) ?? "en");

  private _transactionTimerId: ReturnType<typeof setTimeout> | null = null;

  recommendedAmount = "";

  mobileBreakpoint?: number;

  desktopBreakpoint?: number;

  constructor(
    paymentApi: PaymentApi,
    profilesApi: ProfilesApi,
    portalQuotaApi: PortalQuotaApi,
    commonSettingsApi: CommonSettingsApi,
    rawApiClient: TApiClient,
  ) {
    this.paymentApi = paymentApi;
    this.profilesApi = profilesApi;
    this.commonSettingsApi = commonSettingsApi;
    this.#rawApiClient = rawApiClient;

    this.tariff = new CurrentTariffStatusStore(portalQuotaApi, paymentApi);
    this.quotas = new CurrentQuotasStore(paymentApi);
    this.paymentQuotas = new PaymentQuotasStore(paymentApi);
    this.paymentQuotas.setCurrentQuotasStore(this.quotas);

    if (typeof window !== "undefined") {
      this.isPreviousStorageSubscriptionRemoved =
        localStorage.getItem(STORAGE_PREVIOUS_SUBSCRIPTION_REMOVED) === "true";
    }

    makeAutoObservable(this);
  }

  configure = (config: TPaymentConfig) => {
    this.language = config.language;

    if (config.logoText !== undefined) this.logoText = config.logoText;
    if (config.walletHelpUrl !== undefined)
      this.walletHelpUrl = config.walletHelpUrl;
    if (config.routes) this.routes = config.routes;
    if (config.user) {
      this._currentUserEmail = config.user.email ?? "";
      this.userId = config.user.id ?? "";
      this.isOwner = config.user.isOwner ?? false;
    }
    if (config.openOnNewPage !== undefined)
      this.openOnNewPage = config.openOnNewPage;
    if (config.mobileBreakpoint !== undefined)
      this.mobileBreakpoint = config.mobileBreakpoint;
    if (config.desktopBreakpoint !== undefined)
      this.desktopBreakpoint = config.desktopBreakpoint;
    if (config.onServicesInit !== undefined)
      this.onServicesInit = config.onServicesInit;
  };

  private addAbortController(controller: AbortController) {
    this.abortControllers.push(controller);
  }

  dispose = () => {
    this.tariff.dispose();
    this.quotas.dispose();
    this.paymentQuotas.dispose();
    for (const controller of this.abortControllers) {
      controller.abort();
    }
    this.abortControllers = [];

    if (this._transactionTimerId) {
      clearTimeout(this._transactionTimerId);
      this._transactionTimerId = null;
    }

    this.#clearInvoicesLoaderTimer();
  };

  get isAlreadyPaid() {
    return !!this.tariff.walletCustomerEmail || !this.quotas.isFreeTariff;
  }

  get isNeedRequest() {
    return this.managersCount > this.maxAvailableManagersCount;
  }

  get isLessCountThanAcceptable() {
    return this.managersCount < this.minAvailableManagersValue;
  }

  get isPayer() {
    return getIsPayer(this._currentUserEmail, this.tariff.walletCustomerEmail);
  }

  get isServiceActionDisabled() {
    return false;
  }

  get isStripePortalAvailable() {
    return getIsStripePortalAvailable(this.isOwner, this.isPayer);
  }

  get canUpdateTariff() {
    if (this.quotas.isNonProfit) {
      if (!this.tariff.walletCustomerEmail) return true;
      return this.isPayer;
    }

    if (!this.isAlreadyPaid && !this.cardLinkedOnFreeTariff) return true;

    return this.isPayer;
  }

  get canPayTariff() {
    return this.managersCount >= this.quotas.addedManagersCount;
  }

  get canDowngradeTariff() {
    if (this.quotas.addedManagersCount > this.managersCount) return false;
    if (this.quotas.usedTotalStorageSizeCount > this.allowedStorageSizeByQuota)
      return false;

    return true;
  }

  get isCardLinkedToPortal() {
    return getIsCardLinkedToPortal({
      isNonProfit: this.quotas.isNonProfit,
      isFreeTariff: this.quotas.isFreeTariff,
      walletCustomerEmail: this.tariff.walletCustomerEmail,
    });
  }

  get isAutoPaymentExist() {
    return this.autoPayments?.enabled;
  }

  get isCardMissingOrInactive() {
    return getIsCardMissingOrInactive({
      isNonProfit: this.quotas.isNonProfit,
      isFreeTariff: this.quotas.isFreeTariff,
      walletCustomerEmail: this.tariff.walletCustomerEmail,
      walletCustomerStatusNotActive: this.tariff.walletCustomerStatusNotActive,
    });
  }

  get isStripeCheckoutRequired() {
    return this.isCardMissingOrInactive;
  }

  get showUnlinkedCardBanner() {
    return (
      !this.tariff.isNotPaidPeriod &&
      !!this.tariff.walletCustomerStatusNotActive
    );
  }

  get tariffWalletProduct() {
    return this.quotas.isYearTariff ? ADMIN_WALLET_YEAR : ADMIN_WALLET;
  }

  get needsWalletMigration() {
    return (
      !this.quotas.isFreeTariff && !this.tariff.hasTariffWalletSubscription
    );
  }

  get isAutoTopUpInProgress() {
    if (!this.isAutoPaymentExist) return false;

    const minBalance = this.autoPayments?.minBalance;
    if (minBalance === undefined || minBalance === null) return false;

    return this.walletBalance < minBalance;
  }

  private get balanceData() {
    if (this.balance && typeof this.balance !== "number") return this.balance;
    return null;
  }

  get walletCodeCurrency(): string {
    return getWalletBalanceCurrency(
      this.balance,
      this.walletServicesCurrency || this.defaultWalletCurrency || undefined,
    );
  }
  get walletServicesCurrency() {
    return getWalletServicesCurrency(this.servicesQuotasFeatures.values());
  }

  get isPlanPricedInOtherCurrency() {
    return isPricedInOtherCurrency(
      this.paymentQuotas.portalPaymentQuotas,
      this.walletCodeCurrency,
    );
  }
  get tariffDueToday() {
    return (
      this.tariffDueTodayAmount ??
      (this.isPlanPricedInOtherCurrency ? null : this.totalPrice)
    );
  }
  get isStoragePricedInOtherCurrency() {
    return isPricedInOtherCurrency(
      this.servicesQuotasFeatures.get(TOTAL_SIZE),
      this.walletCodeCurrency,
    );
  }

  get walletBalance(): number {
    return getWalletBalanceAmount(this.balance);
  }

  get promoLots(): TGoodwillLot[] {
    return this.goodwill?.lots ?? [];
  }

  get hasPromoCredits() {
    return this.promoLots.length > 0;
  }

  get promoBalance(): number {
    return sumAmounts(this.promoLots.map((lot) => lot.remaining));
  }

  get promoGranted(): number {
    return sumAmounts(this.promoLots.map((lot) => lot.amount));
  }

  get promoDaysLeft(): number {
    const lot = this.nextExpiringPromoLot;
    if (!lot?.expiresAt) return 0;

    return Math.max(0, daysUntil(lot.expiresAt));
  }

  get nextExpiringPromoLot(): TGoodwillLot | null {
    let next: TGoodwillLot | null = null;

    for (const lot of this.promoLots) {
      if (!lot.expiresAt) continue;
      if (!next || Date.parse(lot.expiresAt) < Date.parse(next.expiresAt!))
        next = lot;
    }

    return next;
  }

  get isPromoExpiringSoon() {
    if (!this.nextExpiringPromoLot) return false;

    return this.promoDaysLeft <= PROMO_EXPIRY_WARNING_DAYS;
  }

  get availableCredits(): number {
    return sumAmounts([this.walletBalance, this.promoBalance]);
  }

  get isLowWalletBalance() {
    if (!this.isCardLinkedToPortal) return false;

    if (!this.isAiToolsServiceOn) return false;

    return this.availableCredits < 1;
  }

  get wasFirstTopUp() {
    return typeof this.balance !== "number";
  }

  get wasChangeBalance() {
    const balance = this.balanceData;
    return (
      this.previousBalance === 0 &&
      !!balance &&
      (balance.subAccounts?.length ?? 0) > 0
    );
  }

  get cardLinkedOnFreeTariff() {
    return getCardLinkedOnFreeTariff(
      this.quotas.isFreeTariff,
      this.tariff.walletCustomerEmail,
    );
  }

  get cardLinkedOnNonProfit() {
    return getCardLinkedOnNonProfit(
      this.quotas.isNonProfit,
      this.tariff.walletCustomerEmail,
    );
  }

  get storageSizeIncrement() {
    return (
      (this.servicesQuotasFeatures.get(TOTAL_SIZE) as TServiceFeatureWithPrice)
        ?.value || 0
    );
  }

  get storagePriceIncrement() {
    return (
      (this.servicesQuotasFeatures.get(TOTAL_SIZE) as TServiceFeatureWithPrice)
        ?.price?.value || 0
    );
  }

  get storageServiceName() {
    return (
      this.servicesQuotasFeatures.get(TOTAL_SIZE) as TServiceFeatureWithPrice
    )?.serviceName;
  }

  get docsConnectServiceNames(): string[] {
    const resolve = (product: string, fallback: string) =>
      (this.servicesQuotasFeatures.get(product) as TServiceFeatureWithPrice)
        ?.serviceName ?? fallback;

    return [
      resolve(DOCS_CONNECT_PRODUCT, DOCS_CONNECT_SERVICE),
      resolve(DOCS_CONNECT_DEVPACK_PRODUCT, DOCS_CONNECT_DEVPACK_SERVICE),
    ];
  }

  getTransactionServiceNames = (
    serviceName?: string,
  ): string | string[] | undefined => {
    if (isDocsConnectServiceName(serviceName))
      return this.docsConnectServiceNames;

    if (serviceName === AI_TOOLS) return [AI_TOOLS, AI_TOOLS_BYOK];

    return serviceName;
  };

  get backupServicePrice() {
    return (
      (
        this.servicesQuotasFeatures.get(
          BACKUP_SERVICE,
        ) as TServiceFeatureWithPrice
      )?.price?.value || 0
    );
  }

  get webSearchPrice() {
    return (
      (this.servicesQuotasFeatures.get(WEB_SEARCH) as TServiceFeatureWithPrice)
        ?.price?.value || 0
    );
  }

  get isBackupServiceOn() {
    return this.servicesQuotasFeatures.get(BACKUP_SERVICE)?.value;
  }

  get isAiToolsServiceOn() {
    return this.servicesQuotasFeatures.get(AI_ENUM)?.value;
  }

  get isAiSearchServiceOn() {
    return this.servicesQuotasFeatures.get(AI_SEARCH_ENUM)?.value;
  }

  get availableBackupsCount() {
    if (this.backupServicePrice === 0) return 0;
    if (this.availableCredits === 0) return 0;
    return Math.floor(this.availableCredits / this.backupServicePrice);
  }

  get allowedStorageSizeByQuota() {
    if (this.managersCount > this.maxAvailableManagersCount)
      return this.maxAvailableManagersCount * this.stepByQuotaForTotalSize;

    return this.managersCount * this.stepByQuotaForTotalSize;
  }

  setIsInitPaymentPage = (value: boolean) => {
    this.isInitPaymentPage = value;
  };

  setServiceFeePercent = (serviceName: string, value: number) => {
    this.serviceFeePercents.set(serviceName, value);
  };

  setMinBalance = (value: string) => {
    this.minBalance = value;
  };

  setUpToBalance = (value: string) => {
    this.upToBalance = value;
  };

  setUpToBalanceError = (value: boolean) => {
    this.upToBalanceError = value;
  };

  setMinBalanceError = (value: boolean) => {
    this.minBalanceError = value;
  };

  setIsAutomaticPaymentsEnabled = (value: boolean) => {
    this.isAutomaticPaymentsEnabled = value;
  };

  setIsUpdatingBasicSettings = (isUpdatingBasicSettings: boolean) => {
    this.isUpdatingBasicSettings = isUpdatingBasicSettings;
  };

  setIsInitWalletPage = (value: boolean) => {
    this.isInitWalletPage = value;
  };

  setIsInitOverviewPage = (value: boolean) => {
    this.isInitOverviewPage = value;
  };

  setPaymentMethodInit = (value: boolean) => {
    this.isPaymentMethodInit = value;
  };

  setVisibleWalletSetting = (isVisibleWalletSettings: boolean) => {
    this.isVisibleWalletSettings = isVisibleWalletSettings;
  };

  setTopUpDialogTab = (tab: "purchase" | "promo") => {
    this.topUpDialogTab = tab;
  };

  applyPromoCodeReturn = () => {
    if (!isPromoCodeReturn()) return;

    this.setTopUpDialogTab("promo");
    this.setVisibleWalletSetting(true);
    clearPromoCodeReturn();
  };

  setIsShowTariffDeactivatedModal = (value: boolean) => {
    this.isShowStorageTariffDeactivatedModal = value;
  };

  setStorageDeactivationVisited = (value: boolean) => {
    this.isStorageDeactivationVisited = value;
    localStorage.setItem(STORAGE_DEACTIVATION_VISITED, "true");
  };

  removePreviousStorageSubscription = () => {
    this.isPreviousStorageSubscriptionRemoved = true;
    localStorage.setItem(STORAGE_PREVIOUS_SUBSCRIPTION_REMOVED, "true");
  };

  resetPreviousStorageSubscription = () => {
    this.isPreviousStorageSubscriptionRemoved = false;
    localStorage.removeItem(STORAGE_PREVIOUS_SUBSCRIPTION_REMOVED);
  };

  setPaymentLink = (link: string) => {
    this.paymentLink = link;
  };

  setIsLoading = (isLoading: boolean) => {
    this.isLoading = isLoading;
  };

  setRecommendedAmount = (amount: string) => {
    this.recommendedAmount = amount;
  };

  updatePreviousBalance = () => {
    this.previousBalance = this.balance;
  };

  fetchUpcomingPayments = async () => {
    const abortController = new AbortController();
    this.addAbortController(abortController);

    try {
      const { data } = await this.#rawApiClient.instance.get(
        "api/2.0/portal/tariff/upcoming",
        { signal: abortController.signal },
      );

      runInAction(() => {
        this.upcomingPaymentsData =
          (data?.response as TUpcomingPaymentResponse[]) ?? [];
      });
    } catch (error: unknown) {
      if (error instanceof Error && error.name === "CanceledError") return;
      console.error(error);
    }
  };

  get hasMoreInvoices() {
    return this.invoices.length < this.invoicesTotal;
  }

  #requestInvoices = async (offset: number) => {
    const abortController = new AbortController();
    this.addAbortController(abortController);

    const { data } = await this.#rawApiClient.instance.get(
      "api/2.0/portal/payment/customer/deposits",
      {
        params: {
          status: "Completed",
          startDate: this.formatDate(this.invoiceFilterStartDate, "start"),
          endDate: this.formatDate(this.invoiceFilterEndDate, "end"),
          initiator:
            this.invoiceFilterInitiator === "all"
              ? undefined
              : this.invoiceFilterInitiator,
          offset,
          limit: INVOICES_PAGE_SIZE,
        },
        signal: abortController.signal,
      },
    );

    const page = data?.response as TInvoicesPage | null | undefined;
    const collection = page?.collection ?? [];

    return {
      collection,
      total: page?.totalQuantity ?? offset + collection.length,
    };
  };

  #clearInvoicesLoaderTimer = () => {
    if (this.#invoicesLoaderTimerId === null) return;

    clearTimeout(this.#invoicesLoaderTimerId);
    this.#invoicesLoaderTimerId = null;
  };

  fetchInvoices = async () => {
    const requestId = ++this.#invoicesRequestId;

    this.#isFetchingInvoices = true;
    this.#clearInvoicesLoaderTimer();
    this.#invoicesLoaderTimerId = setTimeout(() => {
      runInAction(() => {
        if (requestId !== this.#invoicesRequestId) return;
        this.#invoicesLoaderTimerId = null;
        this.isInvoicesLoading = true;
      });
    }, INVOICES_LOADER_DELAY);

    try {
      const { collection, total } = await this.#requestInvoices(0);

      if (requestId !== this.#invoicesRequestId) return;

      runInAction(() => {
        this.invoices = collection;
        this.invoicesTotal = total;
      });
    } catch (error: unknown) {
      if (requestId !== this.#invoicesRequestId) return;
      if (error instanceof Error && error.name === "CanceledError") return;
      toastr.error(error as Error);
    }

    this.#clearInvoicesLoaderTimer();
    this.#isFetchingInvoices = false;

    runInAction(() => {
      this.isInitInvoices = true;
      this.isInvoicesLoading = false;
    });
  };

  invoiceHistoryInit = async () => {
    await this.fetchInvoices();
  };

  get isInvoiceFilterModified(): boolean {
    return (
      this.invoiceFilterInitiator !== "all" ||
      !isSameDay(
        this.invoiceFilterStartDate,
        this.defaultInvoiceFilterStartDate,
      ) ||
      !isSameDay(this.invoiceFilterEndDate, this.defaultFilterEndDate)
    );
  }

  setInvoiceFilterInitiator = (initiator: TInvoiceInitiatorFilter) => {
    this.invoiceFilterInitiator = initiator;
  };

  setInvoiceFilterStartDate = (date: DateTime) => {
    this.invoiceFilterStartDate = date;
  };

  setInvoiceFilterEndDate = (date: DateTime) => {
    this.invoiceFilterEndDate = date;
  };

  resetInvoiceFilter = () => {
    this.invoiceFilterInitiator = "all";
    this.invoiceFilterStartDate = this.defaultInvoiceFilterStartDate;
    this.invoiceFilterEndDate = this.defaultFilterEndDate;
  };

  fetchMoreInvoices = async () => {
    if (
      this.isLoadingMoreInvoices ||
      this.#isFetchingInvoices ||
      !this.hasMoreInvoices
    )
      return;

    const requestId = this.#invoicesRequestId;

    this.isLoadingMoreInvoices = true;

    try {
      const { collection, total } = await this.#requestInvoices(
        this.invoices.length,
      );

      if (requestId !== this.#invoicesRequestId) return;

      runInAction(() => {
        this.invoices = [...this.invoices, ...collection];
        this.invoicesTotal = collection.length ? total : this.invoices.length;
      });
    } catch (error: unknown) {
      if (error instanceof Error && error.name === "CanceledError") return;
      toastr.error(error as Error);
    } finally {
      runInAction(() => {
        this.isLoadingMoreInvoices = false;
      });
    }
  };

  openInvoice = async (id: number, t: TTranslation) => {
    if (this.#openingInvoiceIds.has(id)) return;

    const tab = openLoadingTab(t("Common:LoadingProcessing"));

    if (!tab) {
      toastr.error(t("Common:UnexpectedError"));
      return;
    }

    this.#openingInvoiceIds.add(id);

    try {
      const { data } = await this.#rawApiClient.instance.get(
        `api/2.0/portal/payment/customer/deposits/${id}/invoice`,
      );

      const url = data?.response as string | undefined;

      if (!url) {
        tab.close();
        toastr.error(t("Common:UnexpectedError"));
        return;
      }

      tab.location.href = url;
    } catch (error: unknown) {
      tab.close();
      toastr.error(error as Error);
    } finally {
      this.#openingInvoiceIds.delete(id);
    }
  };

  fetchActiveServices = async () => {
    const abortController = new AbortController();
    this.addAbortController(abortController);

    try {
      const { data } = await this.#rawApiClient.instance.get(
        "api/2.0/portal/payment/activeservices",
        { signal: abortController.signal },
      );

      runInAction(() => {
        this.activeServices = (data?.response as TActiveService[]) ?? [];
      });
    } catch (error: unknown) {
      if (error instanceof Error && error.name === "CanceledError") return;
      console.error(error);
    }
  };

  fetchServiceFeePercent = async (serviceName: string) => {
    const abortController = new AbortController();
    this.addAbortController(abortController);

    try {
      const { data } = await this.#rawApiClient.instance.get(
        `api/2.0/portal/payment/accounting/prices/${serviceName}`,
        { params: { active: true }, signal: abortController.signal },
      );

      const prices = data?.response as TAccountingPrice[] | undefined;
      const percent = prices?.[0]?.extraCharge;
      if (percent !== undefined)
        this.setServiceFeePercent(serviceName, percent);
    } catch (error: unknown) {
      if (error instanceof Error && error.name === "CanceledError") return;
      console.error(error);
    }
  };

  /** Upcoming payments in chronological order (the API does not sort them). */
  get upcomingPayments(): TUpcomingPayment[] {
    return [...this.upcomingPaymentsData]
      .sort((a, b) => Date.parse(a.dueDate) - Date.parse(b.dueDate))
      .map((item): TUpcomingPayment => {
        const serviceRoute = item.wallet
          ? getServiceRoute(this.routes, item.name)
          : undefined;

        return {
          id: String(item.id),
          renewalDate: formatDateLocalized(item.dueDate, "DATE_FULL", {
            locale: this.language,
            timezone: getAppTimezone(),
          }),
          renewalDateShort: formatDateLocalized(
            item.dueDate,
            "DATE_MONTH_DAY",
            {
              locale: this.language,
              timezone: getAppTimezone(),
            },
          ),
          dueDate: item.dueDate,
          title: item.title,
          quantity: item.quantity,
          unitOfMeasure: item.unitOfMeasure,
          amount: item.amount,
          actionType: serviceRoute ? "edit-subscription" : "edit-plan",
          actionRoute: serviceRoute ?? this.routes.portalPayments,
        };
      });
  }

  formatWalletCurrency = (
    item: number | null = null,
    fractionDigits: number = 2,
    currency?: string,
  ) => {
    const amount = item ?? this.availableCredits;

    return formatCurrencyValue(
      this.language,
      amount,
      currency || this.walletCodeCurrency,
      fractionDigits,
    );
  };

  formatPaymentCurrency = (item?: number, fractionDigits: number = 0) => {
    const amount = item ?? this.availableCredits;
    const { isoCurrencySymbol } = this.paymentQuotas.planCost;

    return formatCurrencyValue(
      this.language,
      amount,
      isoCurrencySymbol || "USD",
      fractionDigits,
    );
  };

  formatDueTodayAmount = (amount: number) =>
    this.formatPaymentCurrency(amount, Number.isInteger(amount) ? 0 : 2);

  formatFuturePaymentCurrency = (item?: number, fractionDigits: number = 0) => {
    const amount = item ?? this.availableCredits;
    const { isoCurrencySymbol } = this.paymentQuotas.futurePlanCost;

    return formatCurrencyValue(
      this.language,
      amount,
      isoCurrencySymbol || "USD",
      fractionDigits,
    );
  };

  fetchBalance = async (isRefresh?: boolean) => {
    const abortController = new AbortController();
    this.addAbortController(abortController);

    try {
      const res = await this.paymentApi.getCustomerBalance(
        {
          refresh: isRefresh || undefined,
        },
        {
          signal: abortController.signal,
        },
      );

      if (!res?.data?.response) {
        if (!this.walletServicesCurrency)
          await this.fetchDefaultWalletCurrency();
        return;
      }

      this.#setBalance(res.data.response as unknown as TBalance);
    } catch (e: unknown) {
      if (e instanceof Error && e.name === "CanceledError") return;
      throw e;
    }
  };

  fetchDefaultWalletCurrency = async () => {
    if (this.defaultWalletCurrency) return;

    try {
      const { data } = await this.#rawApiClient.instance.get(
        "api/2.0/portal/payment/accounting/currencies",
      );
      const code = (data?.response as { code?: string }[] | null)?.[0]?.code;

      runInAction(() => {
        this.defaultWalletCurrency = code ?? "";
      });
    } catch {
      // keeps USD
    }
  };

  #setBalance = (balance: TBalance) => {
    runInAction(() => {
      this.balance = balance;
    });

    if (
      this.#pendingTopUp &&
      this.walletBalance > this.#pendingTopUp.balanceBefore
    )
      this.#pendingTopUp = null;
  };

  #deposit = async (amount: number, currency: string) => {
    const charged = { balanceBefore: this.walletBalance, at: Date.now() };

    try {
      await topUpWallet(this.paymentApi, amount, currency);
      this.#pendingTopUp = { ...charged, isAccepted: true };
    } catch (error) {
      if (isUnconfirmedTopUp(error))
        this.#pendingTopUp = { ...charged, isAccepted: false };
      throw error;
    }
  };

  topUpByAmount = async (amount: number, currency: string) => {
    // The payer chose the amount, so a failed balance read does not stop the charge.
    await this.fetchBalance(true).catch(() => undefined);
    await this.#deposit(amount, currency);
  };

  // False: an accepted top-up is on its way. Throws: the balance is unknown or an unconfirmed top-up may still arrive.
  #resolvePendingTopUp = async () => {
    const pending = this.#pendingTopUp;
    const isOnItsWay =
      pending?.isAccepted === true &&
      Date.now() - pending.at < ACCEPTED_TOP_UP_WAIT_MS;

    const abortController = new AbortController();
    this.addAbortController(abortController);
    const { signal } = abortController;

    try {
      const res = await this.paymentApi.getCustomerBalance(
        { refresh: true },
        { signal },
      );
      const balance = res?.data?.response as unknown as TBalance | undefined;

      if (balance) this.#setBalance(balance);
      else if (pending || this.balance)
        throw new Error("Wallet balance is unknown");

      if (!this.#pendingTopUp) return true;
      if (isOnItsWay) return false;

      const openDeposits = await getOpenDeposits(
        this.#rawApiClient.instance,
        signal,
      );
      if (openDeposits.some(({ status }) => status === "Processing"))
        throw new Error("A top-up is still processing");
    } catch (error) {
      if (error instanceof Error && error.name === "CanceledError") throw error;
      if (isOnItsWay) return false;
      throw new TopUpError(pending ? "unconfirmed" : "notCharged", {
        cause: error,
      });
    }

    this.#pendingTopUp = null;
    return true;
  };

  // Never charges more than the payer was shown: the screens count from the stored balance.
  topUpForShortfall = async (dueAmount: number) => {
    if (dueAmount <= this.availableCredits) return;

    const shownAmount = Math.ceil(dueAmount - this.availableCredits);
    if (!(await this.#resolvePendingTopUp())) return;

    const amount = Math.ceil(dueAmount - this.availableCredits);
    if (amount > shownAmount) throw new TopUpError("notCharged");
    if (amount > 0)
      await this.#deposit(amount, this.walletCodeCurrency || "USD");
  };

  resetAcceptedTopUp = () => {
    if (this.#pendingTopUp?.isAccepted) this.#pendingTopUp = null;
  };

  fetchGoodwill = async () => {
    const abortController = new AbortController();
    this.addAbortController(abortController);

    try {
      const { data } = await this.#rawApiClient.instance.get(
        "api/2.0/portal/payment/customer/goodwill",
        { signal: abortController.signal },
      );

      const goodwill = (data?.response as TGoodwill | null) ?? null;

      runInAction(() => {
        this.goodwill = goodwill;
      });
    } catch (error: unknown) {
      if (error instanceof Error && error.name === "CanceledError") return;
      runInAction(() => {
        this.goodwill = null;
      });
      console.error(error);
    }
  };

  refreshBalance = async () => {
    await Promise.all([
      this.fetchBalance(true),
      this.fetchGoodwill(),
      this.tariff.fetchCustomerInfo(true),
    ]);
  };

  applyPromoCode = async (promoCode: string): Promise<TPromoCodeResult> => {
    try {
      const { data } = await this.#rawApiClient.instance.post(
        "api/2.0/portal/payment/promoCode",
        { promoCode },
      );

      const response = data?.response as
        | {
            status?: string;
            amount?: number;
            currency?: string;
            expiresAt?: string | null;
          }
        | undefined;

      const isPending = response?.status === "Pending";

      await Promise.all([
        isPending ? Promise.resolve() : this.fetchGoodwill(),
        this.refreshTransactionHistory(),
      ]);

      return {
        status: isPending ? "pending" : "applied",
        amount: response?.amount ?? 0,
        currency: response?.currency ?? this.walletCodeCurrency,
        expiresAt: response?.expiresAt ?? null,
      };
    } catch (error: unknown) {
      const response = (
        error as {
          response?: {
            status?: number;
            data?: { error?: { message?: string } };
          };
        }
      )?.response;

      if (response?.status === 400)
        return {
          status: "refused",
          reason: response.data?.error?.message?.trim().toLowerCase() ?? "",
        };
      if (response?.status === 402) {
        await this.fetchGoodwill().catch(() => undefined);
        return { status: "unconfirmed" };
      }
      if (response?.status === 429) return { status: "rateLimited" };

      console.error(error);
      return { status: "failed" };
    }
  };

  fetchUsageCollection = async ({
    serviceName,
    startDate,
    endDate,
    participantName,
    signal,
    mergeByok,
  }: {
    serviceName?: string;
    startDate?: string;
    endDate?: string;
    participantName?: string;
    signal?: AbortSignal;
    mergeByok?: boolean;
  } = {}): Promise<TServiceUsage[]> => {
    const abortController = new AbortController();
    this.addAbortController(abortController);
    signal?.addEventListener("abort", () => abortController.abort(), {
      once: true,
    });

    const { data } = await this.#rawApiClient.instance.get(
      "api/2.0/portal/payment/customer/usage",
      {
        signal: abortController.signal,
        params: {
          offset: 0,
          limit: 25,
          ServiceName: serviceName,
          StartDate: startDate,
          EndDate: endDate,
          ParticipantName: participantName,
          mergeByok: mergeByok || undefined,
        },
      },
    );

    return mergeServiceUsage(
      (data?.response?.collection ?? []) as TServiceUsage[],
    );
  };

  fetchWalletUsage = async ({
    serviceName,
    from,
    to,
    participantName,
    signal,
    mergeByok,
  }: {
    serviceName?: string;
    from?: DateTime;
    to?: DateTime;
    participantName?: string;
    signal?: AbortSignal;
    mergeByok?: boolean;
  } = {}) => {
    try {
      const collection = await this.fetchUsageCollection({
        serviceName,
        startDate: from ? this.formatDate(from, "start") : undefined,
        endDate: to ? this.formatDate(to, "end") : undefined,
        participantName,
        signal,
        mergeByok,
      });

      runInAction(() => {
        this.serviceUsage = collection;
      });
    } catch (error: unknown) {
      if (error instanceof Error && error.name === "CanceledError") return;
      console.error(error);
    }
  };

  get isTransactionFilterModified(): boolean {
    return (
      this.filterSelectedTypeKey !== "allTransactions" ||
      !isSameDay(this.filterStartDate, this.defaultFilterStartDate) ||
      !isSameDay(this.filterEndDate, this.defaultFilterEndDate) ||
      this.filterContact !== null
    );
  }

  setFilterSelectedTypeKey = (key: string) => {
    this.filterSelectedTypeKey = key;
  };

  setFilterStartDate = (date: DateTime) => {
    this.filterStartDate = date;
  };

  setFilterEndDate = (date: DateTime) => {
    this.filterEndDate = date;
  };

  setFilterContact = (contact: TTransactionFilterContact | null) => {
    this.filterContact = contact;
  };

  setSavedUsagePeriod = (period: TUsagePeriodKey | null) => {
    this.savedUsagePeriod = period;
  };

  resetTransactionFilter = () => {
    this.filterStartDate = this.defaultFilterStartDate;
    this.filterEndDate = this.defaultFilterEndDate;
    this.filterSelectedTypeKey = "allTransactions";
    this.filterContact = null;
  };

  resetTransactionHistory = () => {
    this.transactionHistory = [];
    this.isTransactionHistoryExist = false;
    this.isTransactionLoading = true;
  };

  getEndTransactionDate = (format = "yyyy-MM-dd'T'HH:mm:ss") => {
    return formatDateUtil(now(), format);
  };

  getStartTransactionDate = (format = "yyyy-MM-dd'T'HH:mm:ss") => {
    const date = subtractFromDate(now(), 4, "weeks");
    return date ? formatDateUtil(date, format) : "";
  };

  formatDate = (date: DateTime, timeType?: "start" | "end") =>
    formatPaymentDate(date, timeType);

  fetchTransactionHistory = async (
    serviceName?: string,
    from?: DateTime,
    to?: DateTime,
    silent = false,
  ) => {
    const abortController = new AbortController();
    this.addAbortController(abortController);

    if (!silent) {
      this._transactionTimerId = setTimeout(() => {
        runInAction(() => {
          if (this._transactionTimerId !== null) {
            this.isTransactionLoading = true;
          }
        });
      }, 500);
    }

    const { isCredit, isDebit } = getTransactionType(
      this.filterSelectedTypeKey,
    );

    const serviceNames = this.getTransactionServiceNames(serviceName);

    try {
      const res = await this.paymentApi.getCustomerOperations(
        {
          offset: 0,
          limit: 25,
          // TODO: remove the cast once the SDK types serviceName as
          // string | string[] — the API accepts a repeated ServiceName param.
          serviceName: serviceNames as string,
          startDate: this.formatDate(from ?? this.filterStartDate, "start"),
          endDate: this.formatDate(to ?? this.filterEndDate, "end"),
          credit: isCredit,
          debit: isDebit,
          participantName: this.filterContact?.id,
        },
        { signal: abortController.signal },
      );

      if (!res?.data?.response) return;

      const data = res.data.response as unknown as {
        collection: WalletOperationDto[];
      };
      runInAction(() => {
        this.transactionHistory = data.collection;
        this.isTransactionHistoryExist = data.collection.length > 0;
      });
    } catch (error: unknown) {
      if (error instanceof Error && error.name === "CanceledError") return;
      // A silent refresh runs in the background after an action that has
      // already reported its own result (a top-up's success toast); an error
      // toast after it would make the action look failed.
      if (silent) {
        console.error(error);
        return;
      }
      toastr.error(error as Error);
    } finally {
      if (!silent) {
        runInAction(() => {
          if (this._transactionTimerId) {
            clearTimeout(this._transactionTimerId);
            this._transactionTimerId = null;
          }

          this.isTransactionLoading = false;
        });
      }
    }
  };

  refreshTransactionHistory = (serviceName?: string) =>
    this.fetchTransactionHistory(serviceName, undefined, undefined, true);

  fetchAutoPayments = async () => {
    const abortController = new AbortController();
    this.addAbortController(abortController);

    try {
      const res = await this.paymentApi.getTenantWalletSettings({
        signal: abortController.signal,
      });

      if (!res) return;

      const data = (res?.data as unknown as { response?: TenantWalletSettings })
        ?.response;

      if (!data) return;
      runInAction(() => {
        this.autoPayments = data;
        this.isAutomaticPaymentsEnabled = data.enabled ?? false;

        if (data.enabled) {
          this.setMinBalance((data.minBalance ?? 0).toString());
          this.setUpToBalance((data.upToBalance ?? 0).toString());
        }
      });
    } catch (error: unknown) {
      if (error instanceof Error && error.name === "CanceledError") return;
      console.error(error);
    }
  };

  fetchCardLinked = async (
    url?: string,
    successUrl?: string,
    persist: boolean = true,
  ) => {
    const abortController = new AbortController();
    this.addAbortController(abortController);

    const backUrl = url || `${window.location.href}`;
    const resolvedSuccessUrl =
      successUrl ||
      combineUrl(
        window.location.origin,
        "/billing/wallet?complete=true&type=wallet",
      );
    try {
      const res = await this.paymentApi.getCheckoutSetupUrl(
        { backUrl, successUrl: resolvedSuccessUrl },
        { signal: abortController.signal },
      );

      if (!res?.data?.response) return "";

      const linkUrl = res.data.response as unknown as string;

      // The top-up flow passes persist=false so its checkout URL (built with a
      // top-up successUrl) is only returned, not written to the shared
      // this.cardLinked that UnlinkedCardBanner and other consumers rely on.
      if (persist)
        runInAction(() => {
          this.cardLinked = linkUrl;
        });

      return linkUrl;
    } catch (error: unknown) {
      if (error instanceof Error && error.name === "CanceledError") return "";
      console.error(error);
    }

    return "";
  };

  updateAutoPayments = async () => {
    try {
      const res = await this.paymentApi.setTenantWalletSettings({
        tenantWalletSettingsWrapper: {
          settings: {
            enabled: this.isAutomaticPaymentsEnabled,
            minBalance: +this.minBalance,
            upToBalance: +this.upToBalance,
            currency: this.walletCodeCurrency || "",
          },
        },
      });

      const data = res?.data as unknown as { response?: TenantWalletSettings };

      const settings = data?.response;
      if (!settings) {
        throw new Error();
      }

      runInAction(() => {
        this.autoPayments = settings;
      });
    } catch (error) {
      toastr.error(error as string);
    }
  };

  handleServicesQuotas = async () => {
    const abortController = new AbortController();
    this.addAbortController(abortController);

    const res = await this.paymentApi.getWalletServices({
      signal: abortController.signal,
    });

    if (!res?.data?.response) return;

    const services = res.data.response as unknown as TWalletServiceQuota[];

    const quotas = services.map((service) => {
      const feature = service.features?.[0];
      return {
        ...feature,
        price: service.price,
        serviceName: service.serviceName,
      };
    });

    runInAction(() => {
      this.servicesQuotasFeatures = new Map(
        quotas.map((feature) => [feature.id ?? "", feature]),
      ) as Map<string, TenantQuotaFeatureDto | TServiceFeatureWithPrice>;
    });

    return services;
  };

  changeServiceState = async (service: string) => {
    const feature = this.servicesQuotasFeatures.get(service);

    if (!feature) return;

    this.servicesQuotasFeatures.set(service, {
      ...feature,
      value: !feature.value,
    });
  };

  isShowStorageTariffDeactivated = () => {
    if (!this.tariff.previousStoragePlanSize) return false;
    if (this.isPreviousStorageSubscriptionRemoved) return false;

    return localStorage.getItem(STORAGE_TARIFF_DEACTIVATED) !== "true";
  };

  get isShowPreviousStoragePlan() {
    return (
      !this.tariff.hasStorageSubscription &&
      !!this.tariff.previousStoragePlanSize &&
      !this.isPreviousStorageSubscriptionRemoved
    );
  }

  setPaymentAccount = async () => {
    const abortController = new AbortController();
    this.addAbortController(abortController);

    try {
      const res = await this.paymentApi.getPaymentAccount(undefined, {
        signal: abortController.signal,
      });

      if (!res?.data?.response) return;

      const link = res.data.response as unknown as string;
      if (link.indexOf("error") === -1) {
        runInAction(() => {
          this.accountLink = link;
        });
      } else {
        console.error(link);
      }
    } catch (error: unknown) {
      if (error instanceof Error && error.name === "CanceledError") return;
      console.error(error);
    }
  };

  initWalletPayerAndBalance = async (isRefresh: boolean) => {
    const requests: Promise<unknown>[] = [
      this.tariff.fetchCustomerInfo(isRefresh),
      this.fetchBalance(isRefresh),
      this.fetchGoodwill(),
    ];

    if (!this.quotas.isLoaded)
      requests.push(this.quotas.fetchPortalQuota(isRefresh));

    await Promise.all(requests);
  };

  setServiceQuota = async (serviceName = BACKUP_SERVICE) => {
    const abortController = new AbortController();
    this.addAbortController(abortController);

    const res = await this.paymentApi.getWalletService(
      {
        service: serviceName as unknown as TenantWalletService,
      },
      { signal: abortController.signal },
    );

    if (!res?.data?.response) return;

    const service = res.data.response as unknown as TWalletServiceQuota;

    applyServiceQuotaToMap(service, this.servicesQuotasFeatures);

    return service.serviceName;
  };

  getBasicPaymentLink = async (managersCount: number) => {
    const backUrl = combineUrl(
      window.location.origin,
      "/billing/tariff-plan?cancel=true&type=tariff",
    );
    const successUrl = combineUrl(
      window.location.origin,
      "/billing/tariff-plan?complete=true&type=tariff",
    );

    const abortController = new AbortController();
    this.addAbortController(abortController);

    try {
      const res = await this.paymentApi.getPaymentUrl(
        {
          paymentUrlRequestDto: {
            quantity: { admin: managersCount },
            backUrl,
            successUrl,
          } as PaymentUrlRequestDto & { successUrl: string },
        },
        { signal: abortController.signal },
      );

      if (!res?.data?.response) return;
      this.setPaymentLink(res.data.response as unknown as string);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "CanceledError") return;
      console.error(err);
    }
  };

  getPaymentLink = async (token?: AbortSignal) => {
    const backUrl = combineUrl(
      window.location.origin,
      "/billing/tariff-plan?cancel=true&type=tariff",
    );
    const successUrl = combineUrl(
      window.location.origin,
      "/billing/tariff-plan?complete=true&type=tariff",
    );

    try {
      const res = await this.paymentApi.getPaymentUrl(
        {
          paymentUrlRequestDto: {
            quantity: { admin: this.managersCount },
            backUrl,
            successUrl,
          } as PaymentUrlRequestDto & { successUrl: string },
        },
        token ? { signal: token } : undefined,
      );

      if (!res?.data?.response) return;
      this.setPaymentLink(res.data.response as unknown as string);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "CanceledError") {
        console.log("Request canceled", err.message);
      } else {
        console.error(err);
        if (this.isInitPaymentPage) toastr.error(err as TData);
      }
    }
  };

  basicSettings = async () => {
    this.setIsUpdatingBasicSettings(true);

    const requests: Promise<unknown>[] = [];

    if (this.tariff.isGracePeriod || this.tariff.isNotPaidPeriod) {
      requests.push(this.getBasicPaymentLink(this.quotas.addedManagersCount));
    }

    if (this.isAlreadyPaid && this.isStripePortalAvailable) {
      requests.push(this.setPaymentAccount());

      if (this.isPayer && this.tariff.walletCustomerStatusNotActive) {
        requests.push(this.fetchCardLinked());
      }

      if (this.isShowStorageTariffDeactivated() && this.isPayer) {
        this.setIsShowTariffDeactivatedModal(true);
        await this.handleServicesQuotas();
      }
    } else {
      requests.push(this.getBasicPaymentLink(this.quotas.addedManagersCount));
    }

    requests.push(
      this.tariff.fetchPortalTariff(),
      this.fetchBalance(),
      this.fetchGoodwill(),
    );

    try {
      await Promise.all(requests);
      this.setBasicTariffContainer();
    } catch (error) {
      console.error(error);
    }

    this.setIsUpdatingBasicSettings(false);
  };

  init = async (t: TTranslation) => {
    const url = window.location.href;
    const isRefresh = url.includes("complete=true");

    if (isRefresh && url.includes("type=tariff")) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({
        event: AnalyticsEvents.Purchase,
        ecommerce: {
          items: [{ item_name: "DocSpace Business" }],
        },
      });
    }

    await this.tariff.fetchCustomerInfo(isRefresh);

    if (this.isInitPaymentPage) {
      await this.basicSettings();
      return;
    }

    const requests: Promise<unknown>[] = [];

    await this.tariff.fetchPortalTariff(isRefresh);

    requests.push(
      this.getSettingsPayment(),
      this.paymentQuotas.fetchPaymentQuotas(),
      this.fetchBalance(isRefresh),
      this.fetchGoodwill(),
    );

    if (this.isAlreadyPaid && this.isStripePortalAvailable) {
      if (this.tariff.isGracePeriod || this.tariff.isNotPaidPeriod) {
        requests.push(this.getBasicPaymentLink(this.quotas.addedManagersCount));
      }

      if (
        !this.tariff.isNotPaidPeriod &&
        this.isPayer &&
        this.tariff.walletCustomerStatusNotActive
      ) {
        requests.push(this.fetchCardLinked());
      }
    } else {
      requests.push(this.getBasicPaymentLink(this.quotas.addedManagersCount));
    }

    if (this.isShowStorageTariffDeactivated() && this.isPayer) {
      this.setIsShowTariffDeactivatedModal(true);
      requests.push(this.handleServicesQuotas());
    }

    try {
      await Promise.all(requests);
      this.setRangeStepByQuota();
      this.setBasicTariffContainer();
    } catch (error) {
      toastr.error(t("Common:UnexpectedError"));
      console.error(error);
      return;
    }

    this.applyPromoCodeReturn();
    this.setIsInitPaymentPage(true);
  };

  paymentMethodInit = async (t: TTranslation, integrationUrl?: string) => {
    const url = window.location.href;
    const isRefresh = url.includes("complete=true");

    if (isRefresh && url.includes("type=wallet")) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({
        event: AnalyticsEvents.AddPaymentMethod,
      });
    }

    try {
      const requests: Promise<unknown>[] = [];

      await this.initWalletPayerAndBalance(isRefresh);

      if (this.isCardLinkedToPortal) {
        if (this.isStripePortalAvailable) {
          requests.push(this.setPaymentAccount());

          if (this.isPayer && this.tariff.walletCustomerStatusNotActive) {
            requests.push(this.fetchCardLinked(integrationUrl));
          }
        }
      } else {
        requests.push(this.fetchCardLinked(integrationUrl));
      }

      if (this.isShowStorageTariffDeactivated() && this.isPayer) {
        this.setIsShowTariffDeactivatedModal(true);
        requests.push(this.handleServicesQuotas());
      }

      requests.push(this.tariff.fetchPortalTariff());

      await Promise.all(requests);

      this.setPaymentMethodInit(true);

      if (isRefresh) {
        window.history.replaceState(
          {},
          document.title,
          window.location.pathname,
        );
      }
    } catch (error) {
      if (error instanceof Error && error.name === "CanceledError") return;
      toastr.error(t("Common:UnexpectedError"));
      console.error(error);
    }
  };

  walletInit = async (
    t: TTranslation,
    integrationUrl?: string,
    onInit?: () => Promise<void> | void,
  ) => {
    const isRefresh = window.location.href.includes("complete=true");

    if (!isRefresh) {
      if (this.isVisibleWalletSettings) this.setVisibleWalletSetting(false);
    }

    this.resetTransactionHistory();

    const requests: Promise<unknown>[] = [];
    try {
      await Promise.all([this.initWalletPayerAndBalance(isRefresh)]);
      runInAction(() => {
        this.previousBalance = this.balance;
      });

      if (this.isCardLinkedToPortal) {
        if (this.isStripePortalAvailable) {
          requests.push(this.setPaymentAccount());

          if (this.isPayer && this.tariff.walletCustomerStatusNotActive) {
            requests.push(this.fetchCardLinked(integrationUrl));
          }
        }

        requests.push(this.fetchAutoPayments(), this.fetchTransactionHistory());

        // An unpaid portal reaches the wallet only to top up; the accounting
        // service is not asked for AI fee rates there.
        if (!this.tariff.isNotPaidPeriod) {
          requests.push(
            this.fetchServiceFeePercent(AI_TOOLS),
            this.fetchServiceFeePercent(AI_SEARCH),
            this.fetchServiceFeePercent(AI_TOOLS_BYOK),
          );
        }
      } else {
        requests.push(this.fetchCardLinked(integrationUrl));
        runInAction(() => {
          this.isTransactionLoading = false;
        });
      }

      if (this.isShowStorageTariffDeactivated() && this.isPayer) {
        this.setIsShowTariffDeactivatedModal(true);
        requests.push(this.handleServicesQuotas());
      }

      requests.push(
        this.tariff.fetchPortalTariff(),
        this.fetchUpcomingPayments(),
        this.fetchWalletUsage({
          ...getUsageRange("thisMonth"),
          mergeByok: true,
        }),
      );

      if (onInit) requests.push(Promise.resolve(onInit()));

      await Promise.all(requests);

      this.setIsInitWalletPage(true);

      const url = new URL(window.location.href);
      const params = url.searchParams;

      const priceParam = params.get("price");

      if (priceParam) {
        const recommendedAmount = this.availableCredits - Number(priceParam);
        if (recommendedAmount < 0)
          this.setRecommendedAmount(
            Math.ceil(Math.abs(recommendedAmount)).toString(),
          );
      } else {
        this.setRecommendedAmount("");
      }

      this.applyPromoCodeReturn();

      if (
        window.location.href.includes("complete=true") ||
        window.location.href.includes("open=true")
      ) {
        window.history.replaceState(
          {},
          document.title,
          window.location.pathname,
        );
        this.setVisibleWalletSetting(true);
      }
    } catch (error) {
      if (error instanceof Error && error.name === "CanceledError") return;
      runInAction(() => {
        this.isTransactionLoading = false;
      });
      toastr.error(t("Common:UnexpectedError"));
      console.error(error);
    }
  };

  overviewInit = async (t: TTranslation, integrationUrl?: string) => {
    try {
      await Promise.all([
        this.walletInit(t, integrationUrl),
        this.handleServicesQuotas(),
        this.fetchActiveServices(),
        this.paymentQuotas.fetchPaymentQuotas(),
        this.quotas.fetchPortalQuota(),
      ]);
    } catch (error) {
      if (error instanceof Error && error.name === "CanceledError") return;
      console.error(error);
    } finally {
      this.setIsInitOverviewPage(true);
    }
  };

  getSettingsPayment = async () => {
    const abortController = new AbortController();
    this.addAbortController(abortController);

    try {
      const res = await this.commonSettingsApi.getPaymentSettings({
        signal: abortController.signal,
      });

      if (!res?.data.response) return;

      const newSettings = res.data.response;

      const {
        buyUrl,
        salesEmail,
        currentLicense,
        standalone: standaloneMode,
        max,
      } = newSettings;

      runInAction(() => {
        this.buyUrl = buyUrl ?? "";
        this.salesEmail = salesEmail ?? "";
        this.standaloneMode = standaloneMode;
        this.maxAvailableManagersCount = max;

        if (currentLicense) {
          if (currentLicense.dueDate)
            this.currentLicense.expiresDate = new Date(currentLicense.dueDate);

          if (currentLicense.trial)
            this.currentLicense.trialMode = currentLicense.trial;
        }
      });
    } catch (e: unknown) {
      if (e instanceof Error && e.name === "CanceledError") return;
      console.error(e);
    }
  };

  getTotalCostByFormula = (value: number) => {
    const costValuePerManager = this.paymentQuotas.planCost.value;
    if (costValuePerManager) return value * +costValuePerManager;
  };

  getFutureTotalCostByFormula = (value: number) => {
    const costValuePerManager = this.paymentQuotas.futurePlanCost.value;
    if (costValuePerManager) return value * +costValuePerManager;
  };

  get futureSubscriptionAmount() {
    return this.getFutureTotalCostByFormula(this.managersCount) ?? 0;
  }

  executeWalletUpdate = async (
    quantity: number,
    type: (typeof ProductQuantityType)[keyof typeof ProductQuantityType],
    t: TTranslation,
  ) => {
    this.setIsLoading(true);

    let isUpdated = false;

    try {
      const dueTodayAmount = this.tariffDueToday;

      if (
        dueTodayAmount !== null &&
        type === ProductQuantityType.Add &&
        !this.tariff.isDelayedPaymentMethod
      )
        await this.topUpForShortfall(dueTodayAmount);

      const updateRes = await this.paymentApi.updateWalletPayment({
        walletQuantityRequestDto: {
          quantity: { [this.tariffWalletProduct]: quantity },
          productQuantityType: type,
        },
      });

      if (updateRes?.data?.response === false) {
        toastr.error(t("ErrorNotification"));
        return false;
      }

      isUpdated = true;

      if (type === ProductQuantityType.Add) {
        this.resetAcceptedTopUp();
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({
          event: AnalyticsEvents.Purchase,
          ecommerce: { items: [{ item_name: "DocSpace Business" }] },
        });
      }

      await Promise.all([
        this.tariff.fetchPortalTariff(true),
        this.fetchBalance(true),
        this.quotas.fetchPortalQuota(true),
      ]);

      toastr.success(
        t("BusinessUpdated", { planName: this.quotas.currentTariffPlanTitle }),
      );

      return true;
    } catch (e) {
      if (e instanceof Error && e.name === "CanceledError") return false;
      console.error(e);
      toastr.error(
        e instanceof TopUpError
          ? localizeTopUpError(e, t)
          : t("ErrorNotification"),
      );
      return false;
    } finally {
      if (!isUpdated) await this.fetchBalance(true).catch(() => undefined);
      this.setIsLoading(false);
    }
  };

  getConfirmButtonLabel = (t: TTranslation) => {
    const { isFreeTariff, maxCountManagersByQuota } = this.quotas;
    const isDowngrade =
      !isFreeTariff && this.managersCount < maxCountManagersByQuota;
    if (isDowngrade) return t("ScheduleChange");

    const isTheSameCount =
      !isFreeTariff && this.managersCount === maxCountManagersByQuota;
    const dueTodayAmount = this.tariffDueToday;
    const isBalanceInsufficient =
      dueTodayAmount !== null && this.availableCredits < dueTodayAmount;

    if (this.isTariffDueTodayCalculating) return t("UpgradeNow");

    if (this.tariffDueTodayAmount !== null && !isTheSameCount) {
      if (isBalanceInsufficient)
        return this.tariff.isDelayedPaymentMethod
          ? t("TopUpWallet")
          : t("TopUpAndUpgrade");
      return t("PayAndUpgrade", {
        amount: this.formatDueTodayAmount(this.tariffDueTodayAmount),
      });
    }

    return t("UpgradeNow");
  };

  resetTariffContainerToBasic = () => {
    this.setBasicTariffContainer();
  };

  setBasicTariffContainer = () => {
    const currentTotalPrice = this.quotas.currentPlanCost.value;

    if (!this.quotas.isFreeTariff) {
      const countOnRequest =
        this.quotas.maxCountManagersByQuota > this.maxAvailableManagersCount;

      this.managersCount = countOnRequest
        ? this.maxAvailableManagersCount + 1
        : this.quotas.maxCountManagersByQuota;

      this.totalPrice = currentTotalPrice ? +currentTotalPrice : 0;

      return;
    }

    this.managersCount = this.quotas.addedManagersCount;
    const totalPrice = this.getTotalCostByFormula(
      this.quotas.addedManagersCount,
    );

    if (totalPrice) this.totalPrice = totalPrice;
  };

  setTotalPrice = (value: number) => {
    const price = this.getTotalCostByFormula(value);
    if (price !== this.totalPrice && price) this.totalPrice = price;
  };

  setFutureTotalPrice = (value: number) => {
    const price = this.getFutureTotalCostByFormula(value);
    if (price !== this.futureTotalPrice && price) this.futureTotalPrice = price;
  };

  setTariffDueTodayAmount = (value: number | null) => {
    this.tariffDueTodayAmount = value;
  };

  setIsTariffDueTodayCalculating = (value: boolean) => {
    this.isTariffDueTodayCalculating = value;
  };

  setManagersCount = (managers: number) => {
    if (managers > this.maxAvailableManagersCount)
      this.managersCount = this.maxAvailableManagersCount + 1;
    else this.managersCount = managers;
  };

  setRangeStepByQuota = () => {
    const stepManagers = this.paymentQuotas.stepAddingQuotaManagers;
    const stepSize = this.paymentQuotas.stepAddingQuotaTotalSize;

    if (stepManagers && typeof stepManagers === "number")
      this.stepByQuotaForManager = stepManagers;
    this.minAvailableManagersValue = this.stepByQuotaForManager;

    if (stepSize && typeof stepSize === "number")
      this.stepByQuotaForTotalSize = stepSize;
    this.minAvailableTotalSizeValue = this.stepByQuotaForManager;
  };

  fetchCurrentUser = async () => {
    const abortController = new AbortController();
    this.addAbortController(abortController);

    try {
      const res = await this.profilesApi.getSelfProfile({
        signal: abortController.signal,
      });

      if (!res?.data?.response) return;

      const user = res.data.response as unknown as {
        id: string;
        email: string;
        isOwner: boolean;
      };

      runInAction(() => {
        this._currentUserEmail = user.email ?? "";
        this.userId = user.id ?? "";
        this.isOwner = user.isOwner ?? false;
      });
    } catch (error: unknown) {
      if (error instanceof Error && error.name === "CanceledError") return;
      console.error(error);
    }
  };

  sendPaymentRequest = async (
    email: string,
    userName: string,
    message: string,
    t: TTranslation,
  ) => {
    try {
      await this.paymentApi.sendPaymentRequest({
        salesRequestsDto: {
          email,
          userName,
          message,
        },
      });
      toastr.success(t("Common:SuccessfullySentMessage"));
    } catch (e) {
      toastr.error(e as TData);
    }
  };
}

export default PaymentStore;
