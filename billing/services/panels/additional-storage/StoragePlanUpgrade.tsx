import React, { useState, useRef, useEffect, useCallback } from "react";
import { useCommonTranslation } from "../../../../utils/i18n";
import { CommonTrans } from "../../../../utils/i18n/CommonTrans";
import { observer } from "mobx-react";
import { ProductQuantityType } from "@onlyoffice/docspace-api-sdk";

import { Text } from "../../../../components/text";
import { TextInput, InputType } from "../../../../components/text-input";
import { FieldContainer } from "../../../../components/field-container";

import {
  ModalDialog,
  ModalDialogType,
} from "../../../../components/modal-dialog";
import { toastr } from "../../../../components/toast";
import { useApi } from "../../../../providers/api";
import { calculateTotalPrice, getConvertedSize } from "../../../utils/common";
import { isInsufficientFundsError } from "../../../utils/insufficientFunds";
import { localizeTopUpError } from "../../../utils/topUpWallet";
import {
  openStripeCheckout,
  waitForTopUpCompletion,
} from "../../../utils/stripe-flow";
import {
  DISK_STORAGE,
  STORAGE_DEACTIVATION_VISITED,
  STORAGE_TARIFF_DEACTIVATED,
} from "../../../constants";
import { useNavigate } from "react-router";

import styles from "../../styles/index.module.scss";

import { useServicesActions } from "../../hooks/useServicesActions";
import { PaymentProvider } from "../../context/PaymentContext";
import ButtonContainer from "./ButtonContainer";

import CurrentSubscription from "./CurrentSubscription";
import OrderSummary from "./OrderSummary";
import WalletContainer from "./WalletContainer";
import TopUpContainer from "./TopUpContainer";
import SimpleTopUpDialog from "../../../shared/top-up-balance/SimpleTopUpDialogWrapper";
import StorageWarning from "./StorageWarning";

import { usePaymentStore } from "../../../store/PaymentStoreProvider";
import { useServicesStore } from "../../../store/ServicesStoreProvider";
import SalesDepartmentRequestDialog from "../../../dialogs/SalesDepartmentRequestDialog";

type StorageDialogProps = {
  visible: boolean;
  onClose: () => void;
  previousValue?: string;
};

const MAX_ATTEMPTS = 30;
const MIN_VALUE = 100;

const StoragePlanUpgrade: React.FC<StorageDialogProps> = ({
  visible,
  onClose,
  previousValue = "",
}) => {
  const { paymentApi } = useApi();
  const paymentStore = usePaymentStore();
  const servicesStore = useServicesStore();

  const {
    hasStorageSubscription,
    currentStoragePlanSize = 0,
    hasScheduledStorageChange,
    fetchPortalTariff,
    fetchCustomerInfo,
    isDelayedPaymentMethod,
  } = paymentStore.tariff;

  const {
    fetchBalance,
    topUpForShortfall,
    resetAcceptedTopUp,
    refreshTransactionHistory,
    storageServiceName,
    storagePriceIncrement,
    formatWalletCurrency,
    walletBalance,
    availableCredits,
    walletCodeCurrency,
    isPayer,
    isStripeCheckoutRequired,
    language,
  } = paymentStore;

  const {
    isVisibleWalletSettings,
    partialUpgradeFee,
    featureCountData = 0,
    setPartialUpgradeFee,
  } = servicesStore;

  const t = useCommonTranslation();
  const [amount, setAmount] = useState<string>(
    isVisibleWalletSettings
      ? featureCountData.toString()
      : previousValue
        ? previousValue
        : "",
  );

  const [isLoading, setIsLoading] = useState(false);
  const [isWaiting, setIsWaiting] = useState(false);
  const [isVisibleContainer, setIsVisibleContainer] = useState(
    isVisibleWalletSettings,
  );
  const [isRequestDialog, setIsRequestDialog] = useState(false);
  const [isWalletTopUpVisible, setIsWalletTopUpVisible] = useState(false);
  const openWalletTopUp = () => setIsWalletTopUpVisible(true);
  const closeWalletTopUp = () => setIsWalletTopUpVisible(false);
  const [debouncedAmount, setDebouncedAmount] = useState(amount);

  const navigate = useNavigate();

  useEffect(() => {
    const timer = setTimeout(() => {
      (setDebouncedAmount(amount), setIsWaiting(false));
    }, 1000);
    return () => clearTimeout(timer);
  }, [amount]);

  const {
    isExceedingPlanLimit,
    isCurrentPlan,
    calculateDifferenceBetweenPlan,
    isWalletBalanceInsufficient,
    isPlanUpgrade,
    isPlanDowngrade,
  } = useServicesActions();

  const isExceedingStorageLimit = isExceedingPlanLimit(+debouncedAmount);
  const isCurrentStoragePlan = isCurrentPlan(+debouncedAmount);
  const totalPrice = calculateTotalPrice(
    +debouncedAmount,
    storagePriceIncrement,
  );

  const isUpgradeStoragePlan = isPlanUpgrade(+debouncedAmount);
  const isDowngradeStoragePlan = isPlanDowngrade(+debouncedAmount);
  const hasMinError = +debouncedAmount > 0 && +debouncedAmount < MIN_VALUE;
  const newStorageSizeOnUpgrade =
    isUpgradeStoragePlan && currentStoragePlanSize! > 0;

  const isPaymentBlockedByBalance =
    isDowngradeStoragePlan || isExceedingStorageLimit
      ? false
      : newStorageSizeOnUpgrade
        ? isWalletBalanceInsufficient(partialUpgradeFee)
        : isWalletBalanceInsufficient(totalPrice);

  const isPaymentBlocked =
    (!hasScheduledStorageChange && +amount < MIN_VALUE && amount === "") ||
    +amount < MIN_VALUE;

  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const isWaitingRef = useRef(false);

  const dueAmount =
    hasStorageSubscription && isUpgradeStoragePlan
      ? partialUpgradeFee
      : totalPrice;
  const recommendedAmount = isPaymentBlockedByBalance
    ? Math.ceil(dueAmount - availableCredits)
    : 0;

  const isBalanceInsufficient =
    !isCurrentStoragePlan &&
    isPaymentBlockedByBalance &&
    !isLoading &&
    !isDowngradeStoragePlan &&
    !isExceedingStorageLimit &&
    !hasMinError;

  const amountRef = useRef(amount);
  useEffect(() => {
    amountRef.current = amount;
  }, [amount]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      setPartialUpgradeFee(0);
    };
  }, []);

  const onCloseDialog = useCallback(() => {
    onClose();
  }, []);

  const resetIntervalSuccess = async (isCancellation: boolean) => {
    if (isUpgradeStoragePlan) onCloseDialog();

    if (isCancellation || !isUpgradeStoragePlan)
      setAmount(String(currentStoragePlanSize ?? ""));

    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    toastr.success(t("StorageCapacityUpdated"));

    if (localStorage.getItem(STORAGE_TARIFF_DEACTIVATED) !== null) {
      localStorage.removeItem(STORAGE_TARIFF_DEACTIVATED);
    }

    if (localStorage.getItem(STORAGE_DEACTIVATION_VISITED) !== null) {
      localStorage.removeItem(STORAGE_DEACTIVATION_VISITED);
    }

    paymentStore.resetPreviousStorageSubscription();

    setIsLoading(false);
  };

  const isUpdatedTariff = (
    walletQuotas: { quantity?: number; nextQuantity?: number | null }[],
    isCancellation: boolean,
  ) => {
    const walletQuantity =
      isUpgradeStoragePlan || isCancellation
        ? walletQuotas[0]?.quantity
        : walletQuotas[0]?.nextQuantity;

    const updated = isCancellation
      ? !walletQuotas[0]?.nextQuantity
      : walletQuantity === +amountRef.current;

    return updated;
  };

  const waitingForTariff = useCallback(
    (isCancellation: boolean) => {
      isWaitingRef.current = false;
      let requestsCount = 0;

      intervalRef.current = setInterval(async () => {
        try {
          if (requestsCount === MAX_ATTEMPTS) {
            setIsLoading(false);
            toastr.error(t("ErrorNotification"));
            clearInterval(intervalRef.current!);
            intervalRef.current = null;
            return;
          }

          requestsCount++;

          if (isWaitingRef.current) return;
          isWaitingRef.current = true;

          const tariff = await fetchPortalTariff!(true);
          const quotas = tariff?.quotas ?? [];

          if (isUpdatedTariff(quotas, isCancellation)) {
            resetIntervalSuccess(isCancellation);
          }
        } catch (e) {
          setIsLoading(false);
          toastr.error(e as unknown as string);
          clearInterval(intervalRef.current!);
          intervalRef.current = null;
        } finally {
          isWaitingRef.current = false;
        }
      }, 2000);
    },
    [isUpgradeStoragePlan],
  );

  const handleStoragePlanChange = async (isCancellation: boolean = false) => {
    if (isLoading) return;

    setIsLoading(true);

    const amountValue = +amountRef.current;
    const difference = calculateDifferenceBetweenPlan(amountValue);
    const productType =
      isUpgradeStoragePlan && !isCancellation
        ? ProductQuantityType.Add
        : ProductQuantityType.Set;
    const quantity = isUpgradeStoragePlan ? difference : amountValue;
    const value = isCancellation ? null : quantity;

    const isNewSubscription = !hasStorageSubscription;

    try {
      if (
        !isCancellation &&
        !isDelayedPaymentMethod &&
        isBalanceInsufficient &&
        recommendedAmount > 0
      ) {
        await topUpForShortfall(dueAmount);
      }

      const walletRes = await paymentApi.updateWalletPayment({
        walletQuantityRequestDto: {
          // One service per request. A null count drops the change scheduled
          // for the next period; cancelling the plan itself sends 0.
          quantity: { storage: value },
          productQuantityType: productType,
        },
      });
      const res = walletRes?.data?.response;

      if (res === false) {
        throw new Error(t("UnexpectedError"));
      }

      if (productType === ProductQuantityType.Add) resetAcceptedTopUp();

      if (isNewSubscription) {
        await fetchPortalTariff!(true);

        if (!window.location.pathname.includes("/disk-storage")) {
          const targetPath = `${paymentStore.routes.diskStorage}?complete=true`;
          navigate(targetPath);
          return;
        }

        fetchBalance(true).catch(console.error);
        refreshTransactionHistory(storageServiceName ?? DISK_STORAGE);
        onClose();
        return;
      }

      if (isUpgradeStoragePlan) {
        fetchBalance(true).catch(console.error);
        refreshTransactionHistory(storageServiceName ?? DISK_STORAGE);
      }
      const tariff = await fetchPortalTariff!(true);
      const quotas = tariff?.quotas ?? [];

      if (isUpdatedTariff(quotas, isCancellation)) {
        resetIntervalSuccess(isCancellation);
      } else {
        waitingForTariff(isCancellation);
      }

      onClose();
    } catch (e) {
      if (isInsufficientFundsError(e)) {
        toastr.error(
          isPayer
            ? t("InsufficientFundsCheckCredits")
            : t("InsufficientFundsContactPayerShort"),
          t("InsufficientFunds"),
        );
      } else if (!(e instanceof Error && e.name === "CanceledError")) {
        toastr.error(localizeTopUpError(e, t));
      }
      // The wallet may have been topped up before the purchase failed: a retry
      // must count from the new balance.
      if (!isCancellation) await fetchBalance(true).catch(console.error);
      setIsLoading(false);
    }
  };

  const stripeAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      stripeAbortRef.current?.abort();
    };
  }, []);

  const fetchCardLinkedForCheckout = (backUrl?: string, successUrl?: string) =>
    paymentStore.fetchCardLinked(backUrl, successUrl, false);

  const fetchBalanceValue = async (isRefresh?: boolean) => {
    await fetchBalance(isRefresh);
    return paymentStore.walletBalance ?? 0;
  };

  const onStripeBuy = async () => {
    if (isLoading) return;

    const controller = new AbortController();
    stripeAbortRef.current = controller;
    const { signal } = controller;

    setIsLoading(true);

    const amountValue = +debouncedAmount;
    const isNewSubscription = !hasStorageSubscription;

    try {
      const chargeAmount =
        recommendedAmount > 0 ? recommendedAmount : Math.ceil(totalPrice);

      await openStripeCheckout(
        {
          walletCodeCurrency: walletCodeCurrency ?? "",
          language: language ?? "en",
          fetchCardLinked: fetchCardLinkedForCheckout,
        },
        String(chargeAmount),
        storageServiceName ?? DISK_STORAGE,
        {
          storage: getConvertedSize(t, amountValue * 1024 ** 3),
          storageQuantity: String(
            isUpgradeStoragePlan
              ? calculateDifferenceBetweenPlan(amountValue)
              : amountValue,
          ),
          storageType: String(
            isUpgradeStoragePlan
              ? ProductQuantityType.Add
              : ProductQuantityType.Set,
          ),
          price: String(totalPrice),
        },
      );

      const isStoragePurchased = async () => {
        await fetchPortalTariff!(true);
        return paymentStore.tariff.currentStoragePlanSize === amountValue;
      };

      const completion = await waitForTopUpCompletion(
        {
          walletBalance: walletBalance ?? 0,
          fetchCustomerInfo,
          fetchBalance: fetchBalanceValue,
          isPurchaseCompleted: isStoragePurchased,
        },
        signal,
      );

      if (signal.aborted) return;

      if (completion.isDelayedPaymentMethod) {
        setIsLoading(false);
        onClose();
        return;
      }

      fetchBalance(true).catch(console.error);
      refreshTransactionHistory(storageServiceName ?? DISK_STORAGE);

      if (
        isNewSubscription &&
        !window.location.pathname.includes("/disk-storage")
      ) {
        navigate(`${paymentStore.routes.diskStorage}?complete=true`);
        return;
      }

      await resetIntervalSuccess(false);
      if (!isUpgradeStoragePlan) onClose();
    } catch (e) {
      console.error("[storage-topup] flow failed", e);
      if (!signal.aborted) {
        toastr.error(t("UnexpectedError"));
        setIsLoading(false);
        onClose();
      }
    }
  };

  const onBuy = () =>
    isStripeCheckoutRequired && isBalanceInsufficient
      ? onStripeBuy()
      : handleStoragePlanChange();

  const onSendRequest = useCallback(() => {
    setIsRequestDialog(true);
  }, []);

  const onChangeNumber = (value: string) => {
    setAmount(value);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value, validity } = e.target;

    if (!validity.valid) return;

    onChangeNumber(value);
    setIsWaiting(true);
  };

  const onCloseTopUpModal = () => {
    setIsVisibleContainer(false);
  };

  const container = isVisibleContainer ? (
    <TopUpContainer
      isVisibleContainer={isVisibleContainer}
      onCloseTopUpModal={onCloseTopUpModal}
      amount={+amount}
      initialAmount={recommendedAmount}
    />
  ) : null;

  if (isRequestDialog) {
    return (
      <SalesDepartmentRequestDialog
        visible={isRequestDialog}
        onClose={() => setIsRequestDialog(false)}
      />
    );
  }

  return (
    <PaymentProvider>
      <ModalDialog
        visible={visible && !isWalletTopUpVisible}
        hideContent={isWalletTopUpVisible}
        onClose={onClose}
        displayType={ModalDialogType.aside}
        containerVisible={isVisibleContainer}
        withBodyScroll
      >
        <ModalDialog.Container>{container}</ModalDialog.Container>
        <ModalDialog.Header>
          {hasStorageSubscription
            ? t("EditSubscription")
            : t("AdditionalDiskStorage")}
        </ModalDialog.Header>
        <ModalDialog.Body>
          <div className={styles.dialogBody}>
            <Text className={styles.dialogDescription} fontSize="12px">
              {t("AdjustStorageToExactAmount")}
            </Text>

            <WalletContainer isBalanceInsufficient={isBalanceInsufficient} />

            <div className={styles.inputSection}>
              <Text fontWeight={600}>
                {!hasStorageSubscription
                  ? t("AmoutWithStorageUnit", {
                      storageUnit: t("Gigabyte"),
                    })
                  : t("NewTotalStorage", {
                      storageUnit: t("Gigabyte"),
                    })}
              </Text>
              <FieldContainer
                isVertical
                errorMessage={
                  hasMinError
                    ? t("MinCurrency", {
                        currency: `${MIN_VALUE} ${t("Gigabyte")}`,
                      })
                    : ""
                }
                hasError={hasMinError}
                removeMargin
              >
                <TextInput
                  className={styles.storageInput}
                  value={amount}
                  type={InputType.text}
                  onChange={handleInputChange}
                  onFocus={(e) => e.target.select()}
                  isDisabled={!!hasScheduledStorageChange || isLoading}
                  isAutoFocussed
                  hasError={hasMinError}
                  pattern="^(?!^0(?:\.\d{0,2})?$)\d+(?:\.\d{0,2})?$"
                  scale
                />
              </FieldContainer>
              {!hasMinError ? (
                <Text className={styles.perStorageInfo} fontSize="12px">
                  <CommonTrans
                    i18nKey="PerStorageWitnMinValue"
                    values={{
                      currency: formatWalletCurrency(storagePriceIncrement, 2),
                      amount: `1 ${t("Gigabyte")}`,
                      minValue: MIN_VALUE,
                      storageUnit: t("Gigabyte"),
                    }}
                    components={{
                      1: <Text as="span" fontSize="12px" fontWeight={600} />,
                    }}
                  />
                </Text>
              ) : null}
            </div>
            <div className={styles.dialogBodyContent}>
              {hasStorageSubscription && currentStoragePlanSize ? (
                <CurrentSubscription />
              ) : null}
              {(!isCurrentStoragePlan && debouncedAmount && !hasMinError) ||
              !hasStorageSubscription ? (
                <OrderSummary
                  amount={+debouncedAmount}
                  totalPrice={totalPrice}
                  isUpgradeStoragePlan={isUpgradeStoragePlan}
                  isDowngradeStoragePlan={isDowngradeStoragePlan}
                  recommendedAmount={recommendedAmount}
                  hasMinError={hasMinError}
                  isExceedingStorageLimit={isExceedingStorageLimit}
                />
              ) : null}
            </div>
            {isDowngradeStoragePlan && debouncedAmount && !hasMinError ? (
              <div className={styles.warningContainer}>
                <StorageWarning />
              </div>
            ) : null}
          </div>
        </ModalDialog.Body>
        <ModalDialog.Footer>
          <ButtonContainer
            isDowngradeStoragePlan={isDowngradeStoragePlan}
            totalPrice={totalPrice}
            isCurrentStoragePlan={isCurrentStoragePlan}
            isExceedingStorageLimit={isExceedingStorageLimit}
            onClose={onCloseDialog}
            isLoading={isLoading}
            onBuy={onBuy}
            onSendRequest={onSendRequest}
            onTopUpWallet={openWalletTopUp}
            isPaymentBlockedByBalance={isPaymentBlockedByBalance}
            isBalanceInsufficient={isBalanceInsufficient}
            recommendedAmount={recommendedAmount}
            isPaymentBlocked={isPaymentBlocked}
            isDisabled={isWaiting}
          />
        </ModalDialog.Footer>
      </ModalDialog>

      {isWalletTopUpVisible ? (
        <SimpleTopUpDialog
          visible={isWalletTopUpVisible}
          onClose={closeWalletTopUp}
          minValue={recommendedAmount > 0 ? `${recommendedAmount}` : undefined}
          serviceName={storageServiceName ?? DISK_STORAGE}
        />
      ) : null}
    </PaymentProvider>
  );
};

export default observer(StoragePlanUpgrade);
