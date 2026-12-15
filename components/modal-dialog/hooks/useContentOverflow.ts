import { useLayoutEffect, useState } from "react";
import type { RefObject } from "react";

import styles from "../ModalDialog.module.scss";

const FORM_SELECTOR = ":scope > form";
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
      const body = content.querySelector<HTMLElement>(BODY_SELECTOR);
      const scrollTop = body?.scrollTop ?? 0;

      content.classList.remove(styles.overflowing);
      const overflowing = overflowsIn(content);
      content.classList.toggle(styles.overflowing, overflowing);
      if (overflowing && body && scrollTop > 0) body.scrollTop = scrollTop;
      setIsOverflowing(overflowing);
    };

    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);

    const mutationObserver = new MutationObserver(() => {
      observe();
      measure();
    });

    const observe = () => {
      const form = content.querySelector(FORM_SELECTOR);
      const body = content.querySelector(BODY_SELECTOR);

      mutationObserver.disconnect();
      mutationObserver.observe(content, { childList: true });
      if (form) mutationObserver.observe(form, { childList: true });
      if (body)
        mutationObserver.observe(body, { childList: true, subtree: true });

      if (!resizeObserver) return;

      const sections = [
        ...Array.from(content.children),
        ...(form ? Array.from(form.children) : []),
        ...(body ? Array.from(body.children) : []),
      ];

      resizeObserver.disconnect();
      resizeObserver.observe(content);
      sections.forEach((section) => resizeObserver.observe(section));
    };

    observe();
    measure();

    return () => {
      resizeObserver?.disconnect();
      mutationObserver.disconnect();
    };
  }, [contentRef, enabled]);

  return isOverflowing;
};
