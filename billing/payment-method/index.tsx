import React, { useEffect, useState } from "react";
import { useCommonTranslation } from "../../utils/i18n";
import { observer } from "mobx-react";

import { Text } from "../../components/text";
import { Button, ButtonSize } from "../../components/button";
import { toastr } from "../../components/toast";
import ExternalLinkIcon from "../../assets/external.link.svg";

import { usePaymentStore } from "../store/PaymentStoreProvider";
import { toAbsoluteUrl } from "../utils/url";
import { finishRefreshingWithMinCycle } from "../utils/refreshing";

import styles from "./PaymentMethod.module.scss";
import PaymentMethodLoader from "./PaymentMethodLoader";
import PayerInformation from "../shared/payer-information";
import { CardInformation } from "../shared/card-information";
import RefreshIconButton from "../shared/refresh-icon-button";
import StorageTariffDeactivated from "../dialogs/StorageTariffDeactivated";

interface PaymentMethodProps {
  showPortalSettingsLoader?: boolean;
  integrationUrl?: string;
}

const PaymentMethod: React.FC<PaymentMethodProps> = ({
  showPortalSettingsLoader,
  integrationUrl,
}) => {
  const t = useCommonTranslation();
  const paymentStore = usePaymentStore();

  const { paymentMethodInit } = paymentStore;

  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    paymentMethodInit(t, integrationUrl);
  }, []);

  const {
    accountLink,
    isAlreadyPaid,
    isPayer,
    isStripePortalAvailable,
    cardLinked,
    isPaymentMethodInit,
    isShowStorageTariffDeactivatedModal,
  } = paymentStore;

  const { fetchCardLinked } = paymentStore;

  const {
    walletCustomerStatusNotActive,
    walletCustomerEmail,
    walletCustomerInfo,
    fetchCustomerInfo,
    fetchPortalTariff,
    isNotPaidPeriod,
  } = paymentStore.tariff;

  if (!isPaymentMethodInit || showPortalSettingsLoader)
    return <PaymentMethodLoader />;

  const goToStripePortal = () => {
    accountLink
      ? window.open(toAbsoluteUrl(accountLink), "_blank")
      : toastr.error(t("UnexpectedError"));
  };

  const goLinkCard = () => {
    cardLinked
      ? window.open(toAbsoluteUrl(cardLinked), "_top")
      : toastr.error(t("UnexpectedError"));
  };

  const onRefreshPaymentMethod = async () => {
    if (isRefreshing) return;

    setIsRefreshing(true);

    const startTime = Date.now();

    try {
      await Promise.all([fetchCustomerInfo(true), fetchPortalTariff(true)]);

      if (paymentStore.tariff.walletCustomerStatusNotActive) {
        await fetchCardLinked(integrationUrl);
      }
    } catch (e) {
      toastr.error(e as Error);
    } finally {
      finishRefreshingWithMinCycle({
        startTime,
        setRefreshing: setIsRefreshing,
      });
    }
  };

  const paymentMethod = (
    <>
      <div className={styles.payerInfoHeader}>
        <Text fontSize="16px" fontWeight={700} lineHeight="22px">
          {t("Payer")}
        </Text>
        <RefreshIconButton
          onRefresh={onRefreshPaymentMethod}
          isRefreshing={isRefreshing}
        />
      </div>
      <Text className={styles.description} lineHeight="20px">
        {t("PayerResponsibleForBilling")}
      </Text>

      <PayerInformation />

      {walletCustomerInfo && isStripePortalAvailable ? (
        <Text
          className={styles.handOverHint}
          fontSize="12px"
          lineHeight="16px"
          dataTestId="payer_hand_over_hint"
        >
          {t("PayerHandOverHint")}
        </Text>
      ) : null}

      <div className={styles.header}>
        <Text fontSize="16px" fontWeight={700} lineHeight="22px">
          {t("PaymentMethod")}
        </Text>
      </div>

      <Text className={styles.description} lineHeight="20px">
        {t("PaymentMethodDesc")}
      </Text>

      <CardInformation />

      {!isNotPaidPeriod && walletCustomerStatusNotActive && isPayer ? (
        <Text className={styles.linkNewCardDescription} lineHeight="20px">
          {t("LinkNewCardDesc")}
        </Text>
      ) : null}

      {isAlreadyPaid && isStripePortalAvailable ? (
        <div className={styles.buttonWrapper}>
          {walletCustomerStatusNotActive && isPayer ? (
            <Button
              label={t("AddPaymentMethod")}
              size={ButtonSize.small}
              primary
              onClick={goLinkCard}
              testId="go_to_stripe_button"
            />
          ) : (
            <Button
              size={ButtonSize.small}
              primary
              onClick={goToStripePortal}
              testId="go_to_stripe_button"
            >
              <span className={styles.externalLabel}>
                {t("ManageInStripe")}
                <ExternalLinkIcon className={styles.externalIcon} aria-hidden />
              </span>
            </Button>
          )}
        </div>
      ) : walletCustomerStatusNotActive ? (
        <Text className={styles.reachOutPayer}>
          {t("ReachedOutPayerForPayment")}
        </Text>
      ) : null}
    </>
  );

  const noPaymnetMethod = (
    <div>
      <Text fontSize="16px" fontWeight={700}>
        {t("NoPaymentMethod")}
      </Text>
      <Text className={styles.noPaymentDescription}>
        {t("NoPaymentMethodDesc")}
      </Text>
      <div className={styles.buttonWrapper}>
        <Button
          label={t("AddPaymentMethod")}
          size={ButtonSize.small}
          primary
          onClick={goLinkCard}
          testId="go_to_stripe_button"
        />
      </div>
    </div>
  );

  return (
    <div className={styles.container}>
      {walletCustomerEmail ? paymentMethod : noPaymnetMethod}
      {isShowStorageTariffDeactivatedModal ? (
        <StorageTariffDeactivated
          visible={isShowStorageTariffDeactivatedModal}
        />
      ) : null}
    </div>
  );
};

export default observer(PaymentMethod);
