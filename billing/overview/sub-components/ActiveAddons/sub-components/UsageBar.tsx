import { AI_SEARCH } from "../../../../constants";

import styles from "../ActiveAddons.module.scss";

export type BarSegment = { key: string; className: string; percent: number };

export const getBarClass = (service: string) =>
  service === AI_SEARCH ? styles.addonBarAiSearch : styles.addonBarAiTools;

export const UsageBar = ({ segments }: { segments: BarSegment[] }) => (
  <div className={styles.addonBar}>
    {segments.map((segment) => (
      <div
        key={segment.key}
        className={`${styles.addonBarFill} ${segment.className}`}
        style={{ width: `${segment.percent}%` }}
      />
    ))}
  </div>
);
