import React from "react";

import styles from "./NoticeBanner.module.scss";

// The classes an action inside the banner takes: `button` for the main one,
// `link` for the one beside it.
export const noticeStyles = {
  button: styles.button,
  link: styles.link,
};

type NoticeBannerProps = {
  /** The uppercase heading. */
  title: string;
  /** One character drawn at the start, in the accent colour. */
  icon: string;
  /** Bobs the icon, for an arrow that points at the toolbar. */
  pointing?: boolean;
  /** Buttons or links at the end, styled with `noticeStyles`. */
  actions?: React.ReactNode;
  testId: string;
  children: React.ReactNode;
};

/**
 * The orange note Storybook puts above a page or a story that the reader must
 * not take at face value: `DemoBanner` (made-up data) and `DeprecatedBanner`
 * (a component on its way out) both draw it.
 */
export const NoticeBanner = ({
  title,
  icon,
  pointing,
  actions,
  testId,
  children,
}: NoticeBannerProps) => (
  // `sb-unstyled` keeps a docs page's typography (blue underlined links, its
  // larger text) off the banner, so it looks the same there as on the canvas.
  <div
    className={`sb-unstyled ${styles.banner}`}
    role="note"
    data-testid={testId}
  >
    <span
      className={pointing ? `${styles.icon} ${styles.pointing}` : styles.icon}
      aria-hidden="true"
    >
      {icon}
    </span>
    <div className={styles.text}>
      <strong className={styles.title}>{title}</strong>
      <span>{children}</span>
    </div>
    {actions ? <div className={styles.actions}>{actions}</div> : null}
  </div>
);
