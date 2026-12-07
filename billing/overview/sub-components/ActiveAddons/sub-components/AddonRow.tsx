import { Text } from "../../../../../components/text";

import overviewStyles from "../../../Overview.module.scss";
import styles from "../ActiveAddons.module.scss";

export const Muted = ({ children }: { children?: React.ReactNode }) => (
  <Text
    as="span"
    fontSize="13px"
    fontWeight={600}
    className={styles.addonMuted}
  >
    {children}
  </Text>
);

export const Caption = ({ children }: { children: React.ReactNode }) => (
  <Text fontSize="12px" className={overviewStyles.mutedTitle}>
    {children}
  </Text>
);

type AddonRowProps = {
  title: string;
  unit: string;
  value: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
};

export const AddonRow = ({
  title,
  unit,
  value,
  className,
  children,
}: AddonRowProps) => (
  <div className={[styles.addonRow, className].filter(Boolean).join(" ")}>
    <div className={styles.addonRowMain}>
      <Text
        fontSize="14px"
        fontWeight={600}
        truncate
        className={styles.addonName}
      >
        {title}
        <span className={styles.addonMuted}>, {unit}</span>
      </Text>
      <div className={styles.addonUsage}>{value}</div>
    </div>
    {children}
  </div>
);
