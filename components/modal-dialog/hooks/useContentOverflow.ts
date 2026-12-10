import { useLayoutEffect, useState } from "react";
import type { RefObject } from "react";

import styles from "../ModalDialog.module.scss";

const BODY_SELECTOR = ":scope > .modal-body, :scope > form > .modal-body";
const FOOTER_SELECTOR = ":scope > .modal-footer, :scope > form > .modal-footer";

const overflowsIn = (content: HTMLElement) => {
  const tail =
    content.querySelector<HTMLElement>(FOOTER_SELECTOR) ??
    content.querySelector<HTMLElement>(BODY_SELECTOR);

  if (!tail) return false;

  const slack = parseFloat(window.getComputedStyle(tail).paddingBottom) || 0;
  const overflow =
    tail.getBoundingClientRect().bottom -
    content.getBoundingClientRect().bottom;

  return overflow > slack;
};

export const useContentOverflow = (
  contentRef: RefObject<HTMLDivElement | null>,
  enabled: boolean,
) => {
  const [isOverflowing, setIsOverflowing] = useState(false);

  useLayoutEffect(() => {
    const content = contentRef.current;

    if (!enabled || !content) {
      setIsOverflowing(false);
      return;
    }

    const measure = () => {
      const applied = content.classList.contains(styles.overflowing);
      content.classList.remove(styles.overflowing);
      const overflowing = overflowsIn(content);
      if (applied) content.classList.add(styles.overflowing);
      setIsOverflowing(overflowing);
    };

    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);

    const observe = () => {
      if (!resizeObserver) return;

      resizeObserver.disconnect();
      resizeObserver.observe(content);

      const body = content.querySelector(BODY_SELECTOR);
      if (body)
        Array.from(body.children).forEach((child) =>
          resizeObserver.observe(child),
        );
    };

    const mutationObserver = new MutationObserver(() => {
      observe();
      measure();
    });

    mutationObserver.observe(content, { childList: true, subtree: true });
    observe();
    measure();

    return () => {
      resizeObserver?.disconnect();
      mutationObserver.disconnect();
    };
  }, [contentRef, enabled]);

  return isOverflowing;
};
