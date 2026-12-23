import React, { useState } from "react";
import { observer } from "mobx-react";
import { CommonTrans } from "../../../utils/i18n/CommonTrans";

import { Button, ButtonSize } from "../../../components/button";
import styles from "./UpdatePlanButtonContainer.module.scss";
import { ModalDialog, ModalDialogType } from "../../../components/modal-dialog";
import { ProductQuantityType } from "@onlyoffice/docspace-api-sdk";
import { Text } from "../../../components/text";
import { Link } from "../../../components/link";

import DowngradePlanButtonContainer from "./DowngradePlanButtonContainer";
import ChangePricingPlanDialog from "../../dialogs/ChangePricingPlanDialog";
import MigrateToWalletDialog from "./MigrateToWalletDialog";
import SimpleTopUpDialog from "../../shared/top-up-balance/SimpleTopUpDialogWrapper";
import { getConvertedSize } from "../../utils/common";
import { usePaymentStore } from "../../store/PaymentStoreProvider";

type UpdatePlanButtonContainerProps = {
  isDisabled?: boolean;
  t: (key: string, options?: Record<string, unknown>) => string;
};

const UpdatePlanButtonContainer = ({
  isDisabled,
  t,
}: UpdatePlanButtonContainerProps) => {
  const store = usePaymentStore();

  const {
    managersCount,
    isLoading,
    isLessCountThanAcceptable,
    canPayTariff,
    totalPrice,
    formatPaymentCurrency,
    canDowngradeTariff,
    fetchBalance,
    availableCredits,
    tariffDueTodayAmount,
    isPlanPricedInOtherCurrency,
    isTariffDueTodayCalculating,
    isCardLinkedToPortal,
    allowedStorageSizeByQuota,
    isCardMissingOrInactive,
    needsWalletMigration,
    getConfirmButtonLabel,
    executeWalletUpdate,
    resetTariffContainerToBasic,
    tariffWalletProduct,
  } = store;
  const {
    maxCountManagersByQuota,
    currentTariffPlanTitle,
    fetchPortalQuota,
    isFreeTariff,
  } = store.quotas;
  const { tariffPlanTitle, fetchPaymentQuotas } = store.paymentQuotas;
  const {
    fetchPortalTariff,
    hasScheduledTariffAdminsChange,
    isGracePeriod,
    isNotPaidPeriod,
    isDelayedPaymentMethod,
  } = store.tariff;

  const isRepurchase = isFreeTariff || isGracePeriod || isNotPaidPeriod;

  const [isVisiblePaymentConfirm, setIsVisiblePaymentConfirm] = useState(false);
  const [isVisibleDowngradePlanDialog, setIsVisibleDowngradePlanDialog] =
    useState(false);
  const [isTopUpDialogVisible, setIsTopUpDialogVisible] = useState(false);
  const openTopUpDialog = () => setIsTopUpDialogVisible(true);
  const closeTopUpDialog = () => setIsTopUpDialogVisible(false);
  const [isMigrateDialogVisible, setIsMigrateDialogVisible] = useState(false);
  const openMigrateDialog = () => setIsMigrateDialogVisible(true);
  const closeMigrateDialog = () => setIsMigrateDialogVisible(false);

  const onClose = () => {
    setIsVisiblePaymentConfirm(false);
  };

  const refreshAfterUpdate = async () => {
    await Promise.all([
      fetchPortalTariff(true),
      fetchBalance(true),
      fetchPortalQuota(true),
      fetchPaymentQuotas(),
    ]);

    resetTariffContainerToBasic();
  };

  const refreshAfterPurchase = async () => {
    await Promise.all([fetchBalance(true), fetchPaymentQuotas()]);
    resetTariffContainerToBasic();
  };

  const purchasedManagersCount = isRepurchase
    ? managersCount
    : managersCount - maxCountManagersByQuota;

  const dueTodayAmount =
    tariffDueTodayAmount ?? (isPlanPricedInOtherCurrency ? null : totalPrice);
  const isBalanceInsufficient =
    dueTodayAmount !== null && availableCredits < dueTodayAmount;
  const topUpShortfall = isBalanceInsufficient
    ? Math.ceil(dueTodayAmount - availableCredits)
    : 0;
  const isDelayedPaymentTopUp = isDelayedPaymentMethod && isBalanceInsufficient;
  const isCardMissingTopUp = isCardMissingOrInactive && isBalanceInsufficient;

  const onUpdateTariff = () => {
    if (isVisiblePaymentConfirm) onClose();

    return executeWalletUpdate(
      managersCount - maxCountManagersByQuota,
      ProductQuantityType.Add,
      t,
    );
  };

  const isPassedByQuota = () => {
    return isCardLinkedToPortal ? canDowngradeTariff : canPayTariff;
  };

  const onDowngradeTariff = () => {
    if (isPassedByQuota()) {
      executeWalletUpdate(managersCount, ProductQuantityType.Set, t);
      return;
    }

    setIsVisibleDowngradePlanDialog(true);
  };

  const onCloseDowngradePlanDialog = () => {
    setIsVisibleDowngradePlanDialog(false);
  };

  const isTariffPurchased = async () => {
    await Promise.all([fetchPortalTariff(true), fetchPortalQuota(true)]);

    return (
      !store.quotas.isFreeTariff &&
      !store.tariff.isGracePeriod &&
      !store.tariff.isNotPaidPeriod &&
      store.quotas.maxCountManagersByQuota >= managersCount
    );
  };

  const onTopUpConfirm = async () => {
    closeTopUpDialog();

    await executeWalletUpdate(
      purchasedManagersCount,
      ProductQuantityType.Add,
      t,
    );
  };

  const getPayTariffLabel = () => {
    if (isDelayedPaymentTopUp) return t("TopUpWallet");
    if (isBalanceInsufficient) return t("TopUpAndUpgrade");
    return t("UpgradeNow");
  };

  const getUpdateTariffAction = () => {
    if (needsWalletMigration) return openMigrateDialog;
    if (isDelayedPaymentTopUp || isCardMissingTopUp) return openTopUpDialog;
    return onUpdateTariff;
  };

  const payTariffButton = () => {
    const buttonLabel = getPayTariffLabel();

    const onClick = () => {
      if (isDelayedPaymentTopUp) {
        openTopUpDialog();
        return;
      }

      if (canPayTariff) {
        isCardMissingTopUp
          ? openTopUpDialog()
          : executeWalletUpdate(managersCount, ProductQuantityType.Add, t);
        return;
      }

      setIsVisibleDowngradePlanDialog(true);
    };

    return (
      <Button
        className={styles.button}
        label={buttonLabel}
        size={ButtonSize.medium}
        primary
        isDisabled={isLessCountThanAcceptable || isLoading || isDisabled}
        onClick={onClick}
        isLoading={isLoading}
        testId="upgrade_plan_button"
      />
    );
  };

  const updatingCurrentTariffButton = () => {
    const isDowngradePlan =
      !isFreeTariff && managersCount < maxCountManagersByQuota;
    const isTheSameCount =
      !isFreeTariff && managersCount === maxCountManagersByQuota;

    const confirmLabel = getConfirmButtonLabel(t);

    return isDowngradePlan ? (
      <DowngradePlanButtonContainer
        onDowngradeTariff={
          needsWalletMigration ? openMigrateDialog : onDowngradeTariff
        }
        isDisabled={isDisabled || hasScheduledTariffAdminsChange}
        buttonLabel={confirmLabel}
      />
    ) : (
      <Button
        className={styles.button}
        label={confirmLabel}
        size={ButtonSize.medium}
        primary
        isDisabled={
          isLessCountThanAcceptable ||
          isTheSameCount ||
          isLoading ||
          isDisabled ||
          isTariffDueTodayCalculating ||
          hasScheduledTariffAdminsChange
        }
        onClick={getUpdateTariffAction()}
        isLoading={isLoading}
        testId="upgrade_plan_button"
      />
    );
  };

  return (
    <div className={styles.body}>
      {isRepurchase ? payTariffButton() : updatingCurrentTariffButton()}

      {isVisibleDowngradePlanDialog ? (
        <ChangePricingPlanDialog
          visible={isVisibleDowngradePlanDialog}
          onClose={onCloseDowngradePlanDialog}
        />
      ) : null}

      {isMigrateDialogVisible ? (
        <MigrateToWalletDialog
          visible={isMigrateDialogVisible}
          onClose={closeMigrateDialog}
          onMigrated={refreshAfterUpdate}
        />
      ) : null}

      {isTopUpDialogVisible ? (
        <SimpleTopUpDialog
          visible={isTopUpDialogVisible}
          onClose={closeTopUpDialog}
          onConfirm={
            isCardMissingOrInactive ? refreshAfterPurchase : onTopUpConfirm
          }
          isPurchaseCompleted={isTariffPurchased}
          minValue={topUpShortfall > 0 ? `${topUpShortfall}` : undefined}
          successParams={{
            admins: `${purchasedManagersCount}`,
            product: tariffWalletProduct,
            storage: getConvertedSize(t, allowedStorageSizeByQuota),
            plan: isFreeTariff ? tariffPlanTitle : currentTariffPlanTitle,
            price: formatPaymentCurrency(totalPrice, 2),
          }}
        />
      ) : null}

      {isVisiblePaymentConfirm ? (
        <ModalDialog
          visible={isVisiblePaymentConfirm}
          onClose={onClose}
          displayType={ModalDialogType.modal}
        >
          <ModalDialog.Header>{t("PlanUpgrade")}</ModalDialog.Header>
          <ModalDialog.Body>
            <div className={styles.modalBody}>
              <Text>
                <CommonTrans
                  i18nKey="SwitchPlan"
                  values={{ planName: tariffPlanTitle }}
                  components={{
                    1: <span style={{ fontWeight: 600 }} />,
                  }}
                />
              </Text>
              <Text>
                <CommonTrans
                  i18nKey="ChargeAmount"
                  values={{ price: formatPaymentCurrency(totalPrice) }}
                  components={{
                    1: <span style={{ fontWeight: 600 }} />,
                  }}
                />
              </Text>
              <Text className={styles.textWarning}>
                <CommonTrans
                  i18nKey="ActionCannotBeUndone"
                  components={{
                    1: <span style={{ fontWeight: 600 }} />,
                  }}
                />
              </Text>
            </div>
          </ModalDialog.Body>
          <ModalDialog.Footer>
            <Button
              key="OkButton"
              label={t("ConfirmPayment")}
              size={ButtonSize.normal}
              primary
              scale
              onClick={onUpdateTariff}
              testId="confirm_payment_button"
            />
            <Button
              key="CancelButton"
              label={t("CancelButton")}
              size={ButtonSize.normal}
              scale
              onClick={onClose}
              testId="cancel_payment_button"
            />
          </ModalDialog.Footer>
        </ModalDialog>
      ) : null}
    </div>
  );
};

export default observer(UpdatePlanButtonContainer);
