import React from "react";

import { HelpButton } from "../../components/help-button";
import { Link, LinkType } from "../../components/link";
import { Text } from "../../components/text";
import { useCommonTranslation } from "../../utils/i18n";
import InfoIcon from "../../assets/info.react.svg";

import styles from "./InvoiceHistory.module.scss";

type CreditDetailsLinkProps = {
  fontSize: string;
};

const CreditDetailsLink = ({ fontSize }: CreditDetailsLinkProps) => {
  const t = useCommonTranslation();

  return (
    <HelpButton
      tooltipContent={
        <Text fontSize="12px">{t("SubscriptionCreditTooltip")}</Text>
      }
      dataTestId="subscription_credit_help_button"
    >
      <Link
        type={LinkType.action}
        role="button"
        tabIndex={0}
        fontSize={fontSize}
        fontWeight={600}
        className={styles.invoiceLink}
        dataTestId="credit_details_link"
      >
        {t("ViewCreditDetails")}
        <InfoIcon className={styles.externalIcon} aria-hidden />
      </Link>
    </HelpButton>
  );
};

export default CreditDetailsLink;
