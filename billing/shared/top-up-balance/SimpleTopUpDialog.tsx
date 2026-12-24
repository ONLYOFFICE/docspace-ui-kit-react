import React, { useCallback, useEffect, useRef, useState } from "react";
import { observer } from "mobx-react";

import { ModalDialog, ModalDialogType } from "../../../components/modal-dialog";
import { Button, ButtonSize } from "../../../components/button";
import { Text } from "../../../components/text";
import { toastr } from "../../../components/toast";
import { Tabs, type TTabItem } from "../../../components/tabs";

import { useCommonTranslation } from "../../../utils/i18n";
import {
  openStripeCheckout,
  type TTopUpCompletionDeps,
  waitForTopUpCompletion,
} from "../../utils/stripe-flow";
import {
  isUnconfirmedTopUp,
  localizeTopUpError,
  topUpWallet,
} from "../../utils/topUpWallet";
import { AnalyticsEvents } from "../../../enums";

import WarningIcon from "../../../assets/danger.toast.react.svg";
import Amount from "./sub-components/Amount";
import NoticeBox from "./sub-components/NoticeBox";
import PromoCodeField from "../promo-code/PromoCodeField";
import PromoCodeNoCard from "../promo-code/PromoCodeNoCard";
import {
  PromoCodeProvider,
  usePromoCodeValue,
} from "../promo-code/PromoCodeProvider";
import { AmountProvider, useAmountValue } from "../../wallet/context";
import { summarizeProcessingDeposits, type TOpenDeposit } from "./openDeposits";

import type PaymentStore from "../../store/PaymentStore";
import type { PaymentApi } from "@onlyoffice/docspace-api-sdk";

import styles from "./styles/SimpleTopUpDialog.module.scss";

export type TSimpleTopUpDeps = {
  paymentApi: PaymentApi;
  /** used for the charge instead of `paymentApi`, so that the billing store knows of it */
  topUp?: PaymentStore["topUpByAmount"];
  formatWalletCurrency: PaymentStore["formatWalletCurrency"];
  walletCodeCurrency: string;
  fetchBalance: (isRefresh?: boolean) => Promise<number>;
  fetchTransactionHistory?: PaymentStore["fetchTransactionHistory"];
  walletCustomerStatusNotActive: boolean;
  /** the saved method credits the wallet only once the transfer settles */
  isDelayedPaymentMethod: boolean;
  isStripeCheckoutRequired: boolean;
  language: string;
  fetchCardLinked: (
    backUrl?: string,
    successUrl?: string,
  ) => Promise<string | null | undefined>;
  walletBalance: number;
  fetchCustomerInfo: TTopUpCompletionDeps["fetchCustomerInfo"];
  /** when given, the dialog gets a Promo code tab next to the purchase */
  applyPromoCode?: PaymentStore["applyPromoCode"];
  /** without a linked card the Promo code tab offers to link one instead of the field */
  isCardLinked?: boolean;
  /** opens the card linking flow; the dialog closes right after */
  onLinkCard?: () => Promise<void>;
  /** when given, asked on every opening and after an unconfirmed top-up for earlier top-ups that are not finished yet */
  fetchOpenDeposits?: () => Promise<TOpenDeposit[]>;
};

const MIN_AMOUNT = "10";
const OPEN_DEPOSITS_WAIT_MS = 1500;
// A quick check leaves Top up locked without a spinner flashing on it.
const OPEN_DEPOSITS_SPINNER_DELAY_MS = 400;

export type TopUpTab = "purchase" | "promo";

type SimpleTopUpDialogBaseProps = {
  visible: boolean;
  onClose: () => void;
  onConfirm?: () => Promise<void> | void;
  recommendedAmount?: string;
  /** minimum allowed top-up; also pre-fills the input */
  minValue?: string;
  /** optional service to activate after the top-up (passed to the callback URL) */
  service?: string;
  /** current service whose transaction history is refetched after the top-up */
  serviceName?: string;
  /** optional extra query params appended to the success/callback URL */
  successParams?: Record<string, string>;
  /** waited for instead of a balance increase when the callback page makes the purchase */
  isPurchaseCompleted?: () => Promise<boolean>;
  /** overrides the default description under the header */
  descriptionText?: React.ReactNode;
  /** overrides the default helper text under the amount input */
  helperText?: React.ReactNode;
  initialTab?: TopUpTab;
};

export type SimpleTopUpDialogProps = SimpleTopUpDialogBaseProps &
  TSimpleTopUpDeps;

const SimpleTopUpDialogContent = observer(
  ({
    visible,
    onClose,
    onConfirm,
    isStripeCheckoutRequired,
    minValue,
    paymentApi,
    topUp,
    formatWalletCurrency,
    walletCodeCurrency,
    fetchBalance,
    fetchTransactionHistory,
    walletCustomerStatusNotActive,
    isDelayedPaymentMethod,
    language,
    fetchCardLinked,
    walletBalance,
    fetchCustomerInfo,
    service,
    serviceName,
    successParams,
    isPurchaseCompleted,
    descriptionText,
    helperText,
    initialTab = "purchase",
    applyPromoCode,
    isCardLinked = true,
    onLinkCard,
    fetchOpenDeposits,
  }: SimpleTopUpDialogProps) => {
    const t = useCommonTranslation();

    const { amount, hasError } = useAmountValue();

    const [isLoading, setIsLoading] = useState(false);
    const [isLinkingCard, setIsLinkingCard] = useState(false);
    const [tabId, setTabId] = useState<TopUpTab>(initialTab);
    const [panelMinHeight, setPanelMinHeight] = useState(0);

    const purchasePanelRef = useCallback((node: HTMLDivElement) => {
      const observer = new ResizeObserver(([entry]) => {
        setPanelMinHeight(entry.borderBoxSize[0].blockSize);
      });
      observer.observe(node);
      return () => observer.disconnect();
    }, []);

    const promoCode = usePromoCodeValue();

    const [openDeposits, setOpenDeposits] = useState<TOpenDeposit[]>([]);
    const [isCheckingOpenDeposits, setIsCheckingOpenDeposits] = useState(false);
    const [isOpenDepositsCheckSlow, setIsOpenDepositsCheckSlow] =
      useState(false);
    const [unconfirmedTopUps, setUnconfirmedTopUps] = useState(0);

    useEffect(() => {
      if (!visible) {
        setOpenDeposits([]);
        setIsCheckingOpenDeposits(false);
        setIsOpenDepositsCheckSlow(false);
        return;
      }

      if (!fetchOpenDeposits) return;

      let isCancelled = false;

      // A quick click must not pay before the notice shows; a slow check stops blocking after a while.
      setIsCheckingOpenDeposits(true);
      const unlockTimer = setTimeout(
        () => setIsCheckingOpenDeposits(false),
        OPEN_DEPOSITS_WAIT_MS,
      );
      const spinnerTimer = setTimeout(
        () => setIsOpenDepositsCheckSlow(true),
        OPEN_DEPOSITS_SPINNER_DELAY_MS,
      );

      const checkOpenDeposits = async () => {
        try {
          const deposits = await fetchOpenDeposits();
          if (!isCancelled) setOpenDeposits(deposits);
        } catch (error) {
          // The check only warns: when it fails, the top-up goes on without it.
          console.error("[top-up] open deposits check failed", error);
        } finally {
          if (!isCancelled) {
            clearTimeout(unlockTimer);
            clearTimeout(spinnerTimer);
            setIsCheckingOpenDeposits(false);
          }
        }
      };

      checkOpenDeposits();

      return () => {
        isCancelled = true;
        clearTimeout(unlockTimer);
        clearTimeout(spinnerTimer);
      };
      // Not `fetchOpenDeposits`: callers pass a new function on every render, and the check runs
      // once per opening and once after each unconfirmed top-up.
    }, [visible, unconfirmedTopUps]);

    const processingDeposits = summarizeProcessingDeposits(
      openDeposits,
      language,
    );

    const getProcessingDescription = () => {
      const isSingle = Boolean(processingDeposits?.date);

      if (isDelayedPaymentMethod) {
        return isSingle
          ? t("TopUpProcessingBankTransferDescription")
          : t("TopUpsProcessingBankTransferDescription");
      }

      return isSingle
        ? t("TopUpProcessingDescription")
        : t("TopUpsProcessingDescription");
    };

    const hasPromoTab = Boolean(applyPromoCode);
    const isPromoTab = hasPromoTab && tabId === "promo";

    const abortControllerRef = useRef<AbortController | null>(null);

    useEffect(() => {
      return () => {
        abortControllerRef.current?.abort();
      };
    }, []);

    const isDisabled =
      isLoading || isCheckingOpenDeposits || !amount || hasError;

    const isStripeFlow = isStripeCheckoutRequired;

    const onStripeContinue = async () => {
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const { signal } = controller;

      setIsLoading(true);

      try {
        await openStripeCheckout(
          { walletCodeCurrency, language, fetchCardLinked },
          amount,
          service,
          successParams,
        );

        if (isDelayedPaymentMethod) {
          onClose();
          return;
        }

        const completion = await waitForTopUpCompletion(
          {
            walletBalance,
            fetchCustomerInfo,
            fetchBalance,
            isPurchaseCompleted,
          },
          signal,
        );

        if (signal.aborted) return;

        if (!completion.isDelayedPaymentMethod) await onConfirm?.();

        if (signal.aborted) return;

        onClose();
      } catch (error) {
        console.error("[first-topup] flow failed", error);
        if (!signal.aborted) {
          toastr.error(t("UnexpectedError"));
          if (isPurchaseCompleted) onClose();
        }
      } finally {
        if (!signal.aborted) setIsLoading(false);
      }
    };

    const onInstantTopUp = async () => {
      setIsLoading(true);

      try {
        if (topUp) await topUp(+amount, walletCodeCurrency);
        else await topUpWallet(paymentApi, +amount, walletCodeCurrency);

        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ event: AnalyticsEvents.WalletTopUp });

        fetchTransactionHistory?.(serviceName);
        // The top-up went through; a balance that fails to refresh must not
        // turn its success into an error.
        await fetchBalance(true).catch(() => undefined);

        if (isDelayedPaymentMethod) {
          toastr.success(t("TopUpDelayedPaymentMethodWarning"));
        } else {
          toastr.success(t("WalletToppedUp"));
          await onConfirm?.();
        }

        onClose();
      } catch (error) {
        toastr.error(localizeTopUpError(error, t));
        if (isUnconfirmedTopUp(error)) {
          setUnconfirmedTopUps((count) => count + 1);
          await fetchBalance(true).catch(() => undefined);
        }
      } finally {
        setIsLoading(false);
      }
    };

    const onSelectTab = (item: TTabItem) => {
      setTabId(item.id as TopUpTab);
    };

    const onLinkCardClick = async () => {
      if (!onLinkCard) return;

      setIsLinkingCard(true);

      try {
        await onLinkCard();
        onClose();
      } catch (error) {
        console.error(error);
        toastr.error(t("UnexpectedError"));
      } finally {
        setIsLinkingCard(false);
      }
    };

    const onContinue = async () => {
      if (isDisabled) return;

      if (isStripeFlow) await onStripeContinue();
      else await onInstantTopUp();
    };

    const bankTransferWarning = (
      <div
        className={styles.warning}
        data-testid="top_up_delayed_payment_method_warning"
      >
        <WarningIcon className={styles.warningIcon} />
        <Text
          as="span"
          fontSize="12px"
          fontWeight={600}
          lineHeight="16px"
          className={styles.warningText}
        >
          {t("TopUpDelayedPaymentMethodWarning")}
        </Text>
      </div>
    );

    const processingNotice = processingDeposits ? (
      <div
        className={styles.processingNotice}
        data-testid="top_up_processing_notice"
      >
        <WarningIcon className={styles.warningIcon} />
        <div className={styles.processingNoticeBody}>
          <Text
            as="span"
            fontSize="13px"
            fontWeight={600}
            lineHeight="18px"
            className={styles.warningText}
          >
            {processingDeposits.date
              ? t("TopUpProcessing", {
                  amount: processingDeposits.amount,
                  date: processingDeposits.date,
                })
              : t("TopUpsProcessing", { amount: processingDeposits.amount })}
          </Text>
          <Text
            as="span"
            fontSize="12px"
            lineHeight="16px"
            className={styles.description}
          >
            {getProcessingDescription()}
          </Text>
        </div>
      </div>
    ) : null;

    const renderNotice = () => {
      if (isDelayedPaymentMethod) {
        return (
          <NoticeBox contentKey={processingNotice ? "notice" : "bankTransfer"}>
            {processingNotice ?? bankTransferWarning}
          </NoticeBox>
        );
      }

      if (processingNotice) {
        return (
          <NoticeBox contentKey="notice" slideIn>
            {processingNotice}
          </NoticeBox>
        );
      }

      return null;
    };

    const purchasePanel = (
      <div className={styles.body}>
        {renderNotice()}

        <Text className={styles.description}>
          {descriptionText ??
            (isStripeFlow
              ? t("TopUpCreditsDescription")
              : t("TopUpCreditsAmountDescription"))}
        </Text>

        <Amount
          formatWalletCurrency={formatWalletCurrency}
          isDisabled={isLoading}
          walletCustomerStatusNotActive={walletCustomerStatusNotActive}
          minValue={minValue ?? MIN_AMOUNT}
          withoutCustomerCheck
        />

        <Text fontSize="12px" className={styles.helperText}>
          {helperText ??
            (isStripeFlow
              ? t("TopUpCreditsChargeHint")
              : t("TopUpTakeSomeTimeToComplete"))}
        </Text>
      </div>
    );

    const tabs: TTabItem[] = [
      {
        id: "purchase",
        name: t("Purchase"),
        content: (
          <div ref={purchasePanelRef} className={styles.panel}>
            {purchasePanel}
          </div>
        ),
      },
      {
        id: "promo",
        name: t("PromoCode"),
        content: (
          <div className={styles.panel} style={{ minHeight: panelMinHeight }}>
            {isCardLinked ? <PromoCodeField /> : <PromoCodeNoCard />}
          </div>
        ),
      },
    ];

    return (
      <ModalDialog
        visible={visible}
        onClose={onClose}
        displayType={ModalDialogType.modal}
        autoMaxHeight
        withBodyScroll
        withoutBorder={hasPromoTab}
        withoutHeaderMargin={hasPromoTab}
      >
        <ModalDialog.Header>{t("TopUpCredits")}</ModalDialog.Header>

        <ModalDialog.Body>
          {hasPromoTab ? (
            <Tabs
              className={styles.tabs}
              items={tabs}
              selectedItemId={tabId}
              onSelect={onSelectTab}
            />
          ) : (
            purchasePanel
          )}
        </ModalDialog.Body>

        <ModalDialog.Footer>
          <div className={styles.footerButtons}>
            {isPromoTab && !isCardLinked ? (
              <Button
                key="LinkCardButton"
                label={t("LinkPaymentMethod")}
                size={ButtonSize.normal}
                primary
                scale
                onClick={onLinkCardClick}
                isLoading={isLinkingCard}
                testId="wallet_promo_code_link_card"
              />
            ) : isPromoTab ? (
              <Button
                key="RedeemButton"
                label={t("RedeemButton")}
                size={ButtonSize.normal}
                primary
                scale
                onClick={promoCode.onSubmit}
                isLoading={promoCode.isSubmitting}
                isDisabled={!promoCode.canSubmit}
                testId="wallet_promo_code_redeem"
              />
            ) : (
              <Button
                key="ContinueToStripeButton"
                label={isStripeFlow ? t("ContinueToStripe") : t("TopUp")}
                size={ButtonSize.normal}
                primary
                scale
                onClick={onContinue}
                isLoading={
                  isLoading ||
                  (isCheckingOpenDeposits &&
                    isOpenDepositsCheckSlow &&
                    Boolean(amount) &&
                    !hasError)
                }
                isDisabled={isDisabled}
                testId="first_topup_continue_to_stripe"
              />
            )}
            <Button
              key="CancelButton"
              label={t("CancelButton")}
              size={ButtonSize.normal}
              scale
              onClick={onClose}
              isDisabled={isLoading || isLinkingCard || promoCode.isSubmitting}
              testId="first_topup_cancel"
            />
          </div>
        </ModalDialog.Footer>
      </ModalDialog>
    );
  },
);

const SimpleTopUpDialog: React.FC<SimpleTopUpDialogProps> = (props) => (
  <AmountProvider initialAmount={props.minValue ?? props.recommendedAmount}>
    <PromoCodeProvider
      applyPromoCode={props.applyPromoCode}
      formatWalletCurrency={props.formatWalletCurrency}
      language={props.language}
      onApplied={props.onClose}
    >
      <SimpleTopUpDialogContent {...props} />
    </PromoCodeProvider>
  </AmountProvider>
);

export default SimpleTopUpDialog;
