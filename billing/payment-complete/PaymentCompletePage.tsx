import React from "react";

import {
  PaymentMethodStatus,
  ProductQuantityType,
  type PaymentApi,
} from "@onlyoffice/docspace-api-sdk";

import { useCommonTranslation } from "../../utils/i18n";
import { Text } from "../../components/text";
import { Loader, LoaderTypes } from "../../components/loader";
import { useApi } from "../../providers/api";

import {
  ADMIN_WALLET,
  ADMIN_WALLET_YEAR,
  AI_PAYWALL_START_AMOUNT,
  DOCS_CONNECT_PRODUCT,
  DOCS_CONNECT_DEVPACK_PRODUCT,
} from "../constants";
import {
  formatCurrencyValue,
  getCurrencyName,
  getCurrencySymbol,
} from "../utils/common";
import {
  isDeclinedTopUp,
  isUnconfirmedTopUp,
  localizeTopUpError,
  topUpWallet,
} from "../utils/topUpWallet";
import { getAccountCurrency } from "../utils/paymentSelectors";
import type { TBalance, TCustomerInfo } from "../types";

import styles from "./PaymentCompletePage.module.scss";
import { toastr } from "../../components/toast";
import { AnalyticsEvents } from "../../enums";
import {
  getDelayedContent,
  getFlavorContent,
  resolveDocsConnectParams,
  resolveFlavor,
  resolveWalletServicesToActivate,
  WALLET_REDIRECT_URL,
} from "./PaymentCompletePage.utils";
import ProcessingCard from "./sub-components/ProcessingCard";
import DelayedCard from "./sub-components/DelayedCard";
import SuccessCard from "./sub-components/SuccessCard";
import ErrorCard from "./sub-components/ErrorCard";

type Status =
  "loading" | "processing" | "delayed" | "success" | "error" | "pricesChanged";

const CUSTOMER_INFO_RETRY_ATTEMPTS = 10;
const CUSTOMER_INFO_RETRY_DELAY_MS = 3000;

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const waitForCustomerPaymentMethod = async (
  paymentApi: PaymentApi,
): Promise<TCustomerInfo | undefined> => {
  for (let i = 0; i < CUSTOMER_INFO_RETRY_ATTEMPTS; i += 1) {
    try {
      const res = await paymentApi.getCustomerInfo({ refresh: true });
      const info = res?.data?.response as unknown as TCustomerInfo | undefined;

      if (info?.paymentMethodStatus === PaymentMethodStatus.Set) return info;
    } catch (error) {
      console.error("[paywall callback] customer info fetch failed", error);
    }

    if (i < CUSTOMER_INFO_RETRY_ATTEMPTS - 1)
      await sleep(CUSTOMER_INFO_RETRY_DELAY_MS);
  }

  return undefined;
};

// A failed read throws: without the currency nothing may be charged.
const fetchAccountCurrency = async (paymentApi: PaymentApi) => {
  const res = await paymentApi.getCustomerBalance({ refresh: true });

  return getAccountCurrency(res?.data?.response as unknown as TBalance);
};

type PaymentCompletePageProps = {
  docsConnectUrl?: string;
};

const PaymentCompletePage = ({ docsConnectUrl }: PaymentCompletePageProps) => {
  const t = useCommonTranslation();
  const { paymentApi } = useApi();

  const [status, setStatus] = React.useState<Status>("loading");
  const [stepIndex, setStepIndex] = React.useState(1);
  const [isActivationError, setIsActivationError] = React.useState(false);
  const [isTopUpUnconfirmed, setIsTopUpUnconfirmed] = React.useState(false);
  const [isTopUpDeclined, setIsTopUpDeclined] = React.useState(false);
  const [isDelayed, setIsDelayed] = React.useState(false);
  const [accountCurrency, setAccountCurrency] = React.useState("");

  const {
    hasPaymentParams,
    currency,
    amount,
    language,
    service,
    admins,
    product,
    storage,
    storageQuantity,
    storageType,
    plan,
    price,
    users,
    add,
    devpack,
    skipAiSearch,
  } = React.useMemo(() => {
    if (typeof window === "undefined") {
      return {
        hasPaymentParams: false,
        currency: "USD",
        amount: AI_PAYWALL_START_AMOUNT,
        type: "",
        language: "en",
        service: "",
        admins: "",
        product: "",
        storage: "",
        storageQuantity: "",
        storageType: "",
        plan: "",
        price: "",
        users: "",
        add: "",
        devpack: "",
        skipAiSearch: "",
      };
    }

    const urlParams = new URLSearchParams(window.location.search);
    const parsedAmount = Number(urlParams.get("amount"));

    return {
      hasPaymentParams:
        urlParams.has("amount") &&
        (urlParams.has("type") || urlParams.has("service")),
      currency: urlParams.get("currency") || "USD",
      amount: parsedAmount > 0 ? parsedAmount : AI_PAYWALL_START_AMOUNT,
      type: urlParams.get("type") || "",
      language: urlParams.get("language") || "en",
      service: urlParams.get("service") || "",
      admins: urlParams.get("admins") || "",
      product: urlParams.get("product") || "",
      storage: urlParams.get("storage") || "",
      storageQuantity: urlParams.get("storageQuantity") || "",
      storageType: urlParams.get("storageType") || "",
      plan: urlParams.get("plan") || "",
      price: urlParams.get("price") || "",
      users: urlParams.get("users") || "",
      add: urlParams.get("add") || "",
      devpack: urlParams.get("devpack") || "",
      skipAiSearch: urlParams.get("skipAiSearch") || "",
    };
  }, []);

  const { isDocsConnect, docsConnectUsers, docsConnectAddUsers, withDevPack } =
    resolveDocsConnectParams({ service, users, add, devpack });

  const flavor = resolveFlavor(service, admins);
  const pageContent = getFlavorContent(t, flavor, { plan, service, storage });
  const delayedContent = getDelayedContent(t);

  const formattedAmount = formatCurrencyValue(language, amount, currency, 2);
  const formattedMonthlyPrice = formatCurrencyValue(
    language,
    Number(price) || 0,
    currency,
    2,
  );

  const hasStartedRef = React.useRef(false);

  React.useEffect(() => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;

    if (!hasPaymentParams) {
      window.location.replace(WALLET_REDIRECT_URL);
      return;
    }

    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname,
    );

    const run = async () => {
      window.dataLayer = window.dataLayer || [];

      window.dataLayer.push({
        event: AnalyticsEvents.AddPaymentMethod,
      });

      let isDelayedPaymentMethod = false;

      try {
        const customerInfo = await waitForCustomerPaymentMethod(paymentApi);

        const actualCurrency = await fetchAccountCurrency(paymentApi);

        if (
          actualCurrency &&
          actualCurrency.toUpperCase() !== currency.toUpperCase()
        ) {
          setAccountCurrency(actualCurrency);
          setStatus("pricesChanged");
          return;
        }

        isDelayedPaymentMethod = customerInfo?.isDelayedPaymentMethod === true;
        setIsDelayed(isDelayedPaymentMethod);
        setStatus("processing");

        await topUpWallet(paymentApi, amount, currency);
      } catch (e) {
        console.error("[paywall callback] top-up failed", e);
        // The card itself says that the payment is unconfirmed or declined.
        if (isUnconfirmedTopUp(e)) setIsTopUpUnconfirmed(true);
        else if (isDeclinedTopUp(e)) setIsTopUpDeclined(true);
        else toastr.error(localizeTopUpError(e, t));
        setStatus("error");
        return;
      }

      window.dataLayer.push({
        event: AnalyticsEvents.WalletTopUp,
      });

      if (isDelayedPaymentMethod) {
        setStatus("delayed");
        return;
      }

      setStepIndex(2);

      try {
        const walletServicesToActivate = resolveWalletServicesToActivate(
          service,
          skipAiSearch === "1" || skipAiSearch === "true",
        );

        for (const walletService of walletServicesToActivate) {
          await paymentApi.changeTenantWalletServiceState({
            changeWalletServiceStateRequestDto: {
              service: walletService,
              enabled: true,
            },
          });
        }

        if (walletServicesToActivate.length > 0) setStepIndex(3);

        if (admins) {
          const adminsRes = await paymentApi.updateWalletPayment({
            walletQuantityRequestDto: {
              quantity: { [product || ADMIN_WALLET]: Number(admins) },
              productQuantityType: ProductQuantityType.Add,
            },
          });

          if (adminsRes?.data?.response === false)
            throw new Error(t("UnexpectedError"));

          setStepIndex(3);
        }

        if (Number(storageQuantity) > 0) {
          const storageRes = await paymentApi.updateWalletPayment({
            walletQuantityRequestDto: {
              quantity: { storage: Number(storageQuantity) },
              productQuantityType:
                Number(storageType) === ProductQuantityType.Add
                  ? ProductQuantityType.Add
                  : ProductQuantityType.Set,
            },
          });

          if (storageRes?.data?.response === false)
            throw new Error(t("UnexpectedError"));

          setStepIndex(3);
        }

        if (isDocsConnect && docsConnectAddUsers > 0) {
          const docsConnectRes = await paymentApi.updateWalletPayment({
            walletQuantityRequestDto: {
              quantity: {
                [withDevPack
                  ? DOCS_CONNECT_DEVPACK_PRODUCT
                  : DOCS_CONNECT_PRODUCT]: docsConnectAddUsers,
              },
              productQuantityType: ProductQuantityType.Add,
            },
          });

          if (docsConnectRes?.data?.response === false)
            throw new Error(t("UnexpectedError"));

          setStepIndex(3);
        }
      } catch (e) {
        console.error("[paywall callback] activation failed", e);
        toastr.error(e as Error);
        setIsActivationError(true);
        setStatus("error");
        return;
      }

      await sleep(700);

      setStatus("success");
    };

    run();
  }, []);

  const isBusy = status === "loading" || status === "processing";

  React.useEffect(() => {
    if (!isBusy || !hasPaymentParams) return undefined;

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isBusy, hasPaymentParams]);

  const onSuccessRedirectClick = () => {
    window.location.href = pageContent.redirectUrl;
  };

  const onErrorRedirectClick = () => {
    window.location.href =
      pageContent.errorRedirectUrl ?? pageContent.redirectUrl;
  };

  const onCheckWalletClick = () => {
    window.location.href = WALLET_REDIRECT_URL;
  };

  const onBackToBillingClick = () => {
    window.location.href = delayedContent.redirectUrl;
  };

  if (!hasPaymentParams || status === "loading") {
    return (
      <div className={styles.page}>
        <div className={styles.bgCover} aria-hidden="true" />
        <Loader type={LoaderTypes.track} size="40px" />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.bgCover} aria-hidden="true" />

      <div className={styles.card} data-status={status}>
        {status === "processing" && !isDelayed ? (
          <ProcessingCard
            title={pageContent.processingTitle}
            hint={pageContent.processingHint}
            stepIndex={stepIndex}
            topUpPrice={formattedAmount}
            activateStepLabel={pageContent.activateStepLabel}
            tariffActivation={
              admins && storage ? { plan, admins, storage } : undefined
            }
          />
        ) : null}

        {(status === "processing" && isDelayed) || status === "delayed" ? (
          <DelayedCard
            content={delayedContent}
            isProcessing={status === "processing"}
            onGoToBillingClick={onBackToBillingClick}
          />
        ) : null}

        {status === "success" ? (
          <SuccessCard
            flavor={flavor}
            title={pageContent.successTitle}
            hint={pageContent.successHint}
            buttonLabel={pageContent.successButtonLabel}
            onGoToServiceClick={onSuccessRedirectClick}
            amount={amount}
            currency={currency}
            language={language}
            admins={admins}
            storage={storage}
            price={price}
            isYearTariff={product === ADMIN_WALLET_YEAR}
            docsConnectUsers={docsConnectUsers}
            formattedMonthlyPrice={formattedMonthlyPrice}
            docsConnectUrl={docsConnectUrl}
          />
        ) : null}

        {status === "pricesChanged" ? (
          <ErrorCard
            title={t("PricesChanged")}
            lead={t("WalletTopUpPaymentMethodSaved")}
            isWarning
            hint={t("PricesChangedHint", {
              currency: getCurrencyName(accountCurrency, language),
              sign: getCurrencySymbol(accountCurrency, language),
            })}
            buttonLabel={t("ReviewPrices")}
            onGoToServiceClick={onErrorRedirectClick}
          />
        ) : null}

        {status === "error" ? (
          isActivationError ? (
            <ErrorCard
              title={t("AddonActivationFailed")}
              hint={t("AddonActivationFailedHint")}
              buttonLabel={t("TryAgainInAddon")}
              onGoToServiceClick={onErrorRedirectClick}
            />
          ) : isTopUpUnconfirmed ? (
            <ErrorCard
              title={t("Warning")}
              hint={t("TopUpUnconfirmed")}
              buttonLabel={t("WalletTopUpGoToWallet")}
              onGoToServiceClick={onCheckWalletClick}
            />
          ) : (
            <ErrorCard
              title={pageContent.errorTitle ?? t("WalletTopUpErrorTitle")}
              lead={
                isTopUpDeclined ? t("WalletTopUpPaymentMethodSaved") : undefined
              }
              hint={
                isTopUpDeclined
                  ? t("TopUpDeclinedTopUpAgain")
                  : (pageContent.errorHint ?? t("WalletTopUpCallbackErrorHint"))
              }
              buttonLabel={t("WalletTopUpErrorRetry")}
              onGoToServiceClick={onErrorRedirectClick}
            />
          )
        ) : null}
      </div>
    </div>
  );
};

export default PaymentCompletePage;
