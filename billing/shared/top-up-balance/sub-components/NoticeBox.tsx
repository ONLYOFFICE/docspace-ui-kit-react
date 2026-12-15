import React, { useEffect, useRef, useState } from "react";
import classNames from "classnames";

import styles from "../styles/SimpleTopUpDialog.module.scss";

// Keep in step with the fadeOut animation in SimpleTopUpDialog.module.scss.
const FADE_OUT_MS = 150;

type NoticeBoxProps = {
  /** A new key fades the current block out before the new one fades in. */
  contentKey: string;
  slideIn?: boolean;
  children: React.ReactNode;
};

const NoticeBox = ({ contentKey, slideIn, children }: NoticeBoxProps) => {
  const [shownKey, setShownKey] = useState(contentKey);
  const firstKeyRef = useRef(contentKey);
  const lastChildrenRef = useRef(children);

  const isLeaving = shownKey !== contentKey;
  if (!isLeaving) lastChildrenRef.current = children;

  useEffect(() => {
    if (!isLeaving) return;

    const timer = setTimeout(() => setShownKey(contentKey), FADE_OUT_MS);
    return () => clearTimeout(timer);
  }, [isLeaving, contentKey]);

  const box = (
    <div
      key={shownKey}
      className={classNames(styles.noticeBox, {
        [styles.fadeOut]: isLeaving,
        [styles.fadeIn]: !isLeaving && shownKey !== firstKeyRef.current,
      })}
    >
      {isLeaving ? lastChildrenRef.current : children}
    </div>
  );

  if (!slideIn) return box;

  return (
    <div className={styles.slideIn}>
      <div className={styles.slideInClip}>{box}</div>
    </div>
  );
};

export default NoticeBox;
