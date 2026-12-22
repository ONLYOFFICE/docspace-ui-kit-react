import { toAbsoluteUrl } from "../../utils/url";
import { Text } from "../../../components/text";
import { useCommonTranslation } from "../../../utils/i18n";
import { CommonTrans } from "../../../utils/i18n/CommonTrans";
import { observer } from "mobx-react";
import { Avatar, AvatarRole, AvatarSize } from "../../../components/avatar";
import { toastr } from "../../../components/toast";
import ExternalLinkIcon from "../../../assets/external.link.12.react.svg";

import { Link, LinkTarget } from "../../../components/link";
import { usePaymentStore } from "../../store/PaymentStoreProvider";
import { useApi } from "../../../providers/api";
import { Encoder } from "../../../utils/encoder";
import styles from "./PayerInformation.module.scss";

const PayerInformation = () => {
  const store = usePaymentStore();
  const { baseUrl } = useApi();

  const { accountLink, isStripePortalAvailable, isOwner, isPayer } = store;

  const {
    isNotPaidPeriod,
    walletCustomerEmail: email,
    walletCustomerInfo: payerInfo,
  } = store.tariff;
  const t = useCommonTranslation();

  const goToStripePortal = () => {
    accountLink
      ? window.open(toAbsoluteUrl(accountLink), "_blank")
      : toastr.error(t("UnexpectedError"));
  };

  const unknownPayerDescription = () => {
    if (isNotPaidPeriod) {
      return isOwner
        ? t("UnknownPayerOwnerUnpaid")
        : t("UnknownPayerAdminUnpaid");
    }

    return isOwner ? t("UnknownPayerForOwner") : t("UnknownPayerForAdmin");
  };

  const unknownPayerInformation = (
    <Text fontSize="13px" dataTestId="payer_not_found_description">
      {unknownPayerDescription()}
    </Text>
  );

  const payerInformation = (
    <Text
      fontSize="13px"
      className={styles.payerEmail}
      dataTestId="payer_email_link"
    >
      {email}
    </Text>
  );

  const payerName = () => {
    let emailUnfoundedUser = "";

    if (email) emailUnfoundedUser = `${email}`;

    return (
      <Text as="span" fontWeight={600} fontSize="14px">
        {payerInfo ? (
          Encoder.htmlDecode(payerInfo.displayName ?? "")
        ) : (
          <CommonTrans
            i18nKey="ContactNotFound"
            values={{ email: emailUnfoundedUser }}
            components={{
              1: (
                <Link
                  as="span"
                  className={styles.contactEmail}
                  fontWeight={600}
                  fontSize="14px"
                  href={`mailto:${email}`}
                />
              ),
            }}
          />
        )}
      </Text>
    );
  };

  const changeInStripeLink = isStripePortalAvailable ? (
    <Link
      fontWeight={600}
      fontSize="13px"
      color="accent"
      target={LinkTarget.blank}
      onClick={goToStripePortal}
      className={styles.changeInStripe}
      dataTestId="payer_change_in_stripe_link"
    >
      {t("ChangeInStripe")}
      <ExternalLinkIcon className={styles.externalIcon} aria-hidden />
    </Link>
  ) : null;

  const avatarSource = payerInfo
    ? payerInfo.hasAvatar && payerInfo.avatar
      ? `${baseUrl}${payerInfo.avatar}`
      : "default_user_photo"
    : undefined;

  return (
    <div className={styles.container}>
      <div className={styles.avatar}>
        <Avatar
          role={AvatarRole.none}
          size={AvatarSize.base}
          source={avatarSource}
          isDefaultSource
          userName={payerInfo?.displayName ?? undefined}
        />
      </div>

      <div className={styles.body}>
        <div className={styles.wrapper}>
          <div className={styles.description}>
            {payerName()}
            {payerInfo && isPayer ? (
              <Text
                as="span"
                fontWeight={600}
                fontSize="14px"
                className={styles.meLabel}
                dataTestId="payer_me_label"
              >
                ({t("MeLabel")})
              </Text>
            ) : null}
          </div>

          {!payerInfo ? unknownPayerInformation : payerInformation}
          {!payerInfo ? changeInStripeLink : null}
        </div>

        {payerInfo ? changeInStripeLink : null}
      </div>
    </div>
  );
};

export default observer(PayerInformation);
