import { Text } from "../../../../../components/text";

import overviewStyles from "../../../Overview.module.scss";
import styles from "../ActiveAddons.module.scss";

type AddonGroupProps = {
  label: string;
  children: React.ReactNode[];
};

export const AddonGroup = ({ label, children }: AddonGroupProps) =>
  children.length === 0 ? null : (
    <div className={styles.addonGroup}>
      <div className={overviewStyles.spendSectionHeader}>
        <Text
          fontSize="14px"
          fontWeight={600}
          className={overviewStyles.spendSectionLabel}
        >
          {label}
        </Text>
      </div>
      {children}
    </div>
  );
