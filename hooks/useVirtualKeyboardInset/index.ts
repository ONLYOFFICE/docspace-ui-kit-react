import { type RefObject, useEffect, useState } from "react";

import { isTouchDevice } from "../../utils/device";

// Sub-pixel deltas (e.g. 0.18px) appear during keyboard animations on some
// browsers; treat them as "no keyboard".
const KEYBOARD_HEIGHT_THRESHOLD = 1;

/**
 * Tracks how many CSS pixels of the layout viewport's bottom are covered by
 * the virtual keyboard, so an in-flow container can reserve that space (e.g.
 * as `padding-bottom`) and keep its bottom-anchored content — a chat
 * composer — visible above the keyboard.
 *
 * Differs from `useKeyboardAwareSheet`, which offsets a `position: fixed`
 * bottom sheet: this hook is for normally-flowing flex layouts where the
 * covered area must be re-added inside the container itself.
 *
 * Returns 0 on non-touch devices, when `enabled` is false, when
 * `visualViewport` is unavailable, and while no keyboard is shown.
 *
 * With `target`, the overlap is measured against that element's own bottom
 * edge instead of `window.innerHeight`. iOS Safari's layout-viewport height
 * does not always end where a full-screen fixed pane does, so the
 * `innerHeight` formula can come out as 0 while the keyboard covers the
 * composer. Pass a target only when the inset does not move the target's
 * bottom edge (e.g. `padding-bottom` inside a bounded `border-box` pane);
 * a target that the inset moves would feed back into the measurement.
 */
export function useVirtualKeyboardInset(
  enabled = true,
  target?: RefObject<HTMLElement | null>,
): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    if (!enabled || !isTouchDevice) return undefined;
    const vv = window.visualViewport;
    if (!vv) return undefined;

    let frame = 0;
    const update = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        // iOS Safari scrolls the document to reveal a focused input even when
        // the host pins it (`overflow: hidden` on `html`), pushing the whole
        // portal off the top of the screen with no way to scroll back. Undo
        // that scroll; the inset below then lifts the composer instead.
        if (
          window.scrollY !== 0 &&
          getComputedStyle(document.documentElement).overflowY === "hidden"
        ) {
          window.scrollTo(0, 0);
        }
        // Bottom overlap = layout viewport height minus the visual viewport's
        // bottom edge. `offsetTop` matters on iOS: Safari scrolls the page to
        // reveal a focused input, which shrinks the actually covered area.
        const bottom =
          target?.current?.getBoundingClientRect().bottom ?? window.innerHeight;
        const covered = Math.max(
          0,
          Math.round(bottom - vv.height - vv.offsetTop),
        );
        setInset(covered > KEYBOARD_HEIGHT_THRESHOLD ? covered : 0);
      });
    };

    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    // A document scroll moves the layout viewport, not the visual one inside
    // it, so `visualViewport` does not report it.
    window.addEventListener("scroll", update);
    update();

    return () => {
      if (frame) cancelAnimationFrame(frame);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("scroll", update);
      setInset(0);
    };
  }, [enabled, target]);

  return inset;
}
