"use client";

import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import throttle from "lodash/throttle";
import classNames from "classnames";

import { isTouchDevice } from "../../utils";
import { useInterfaceDirection } from "../../context/InterfaceDirectionContext";

import { Scrollbar as CustomScrollbar } from "./custom-scrollbar";
import styles from "./Scrollbar.module.scss";
import type { ScrollbarProps } from "./Scrollbar.types";

const Scrollbar = (props: ScrollbarProps) => {
  const {
    ref,
    contentRef,
    onScroll,
    autoHide = true,
    scrollClass,
    fixedSize = false,
    className,
    scrollBodyClassName,
    autoFocus,
    tabIndex = -1,
    paddingAfterLastItem,
    paddingInlineEnd,
    rtl: rtlProp,
    ...rest
  } = props;

  const { isRTL } = useInterfaceDirection();

  const [scrollVisible, setScrollVisible] = useState(false);
  const timerId = useRef<null | ReturnType<typeof setTimeout>>(null);

  const scrollRef = useRef<null | CustomScrollbar>(null);

  // onScroll handler placed here on Scroller element to get native event instead of parameters that library put
  const renderScroller = React.useCallback(
    (libProps: { elementRef?: React.Ref<HTMLDivElement> }) => {
      const { elementRef, ...restLibProps } = libProps;

      return (
        <div
          {...restLibProps}
          key="scroll-renderer-div"
          className={classNames(styles.scroller, "scroller", scrollClass)}
          ref={elementRef}
          onScroll={onScroll}
          data-testid="scroller"
        />
      );
    },
    [onScroll, scrollClass],
  );

  const showTracks = useMemo(
    () =>
      throttle(
        () => {
          setScrollVisible(true);

          if (timerId.current) {
            clearTimeout(timerId.current);
          }

          timerId.current = setTimeout(() => setScrollVisible(false), 3000);
        },
        500,
        { trailing: false },
      ),
    [],
  );

  const refSetter = (elementRef: CustomScrollbar) => {
    // react-window passes a function ref
    if (typeof ref === "function") {
      ref(elementRef);
    } else if (ref) {
      ref.current = elementRef;
    }
    scrollRef.current = elementRef;

    if (contentRef) {
      contentRef.current = elementRef?.contentElement;
    }
  };

  const autoHideContainerProps = autoHide ? { onScroll: showTracks } : {};

  // Whether something inside takes the tracks' place: a nested scrollbar
  // showing its own, an open backdrop, a thumb being dragged. Read as the
  // pointer moves, not with a :has() on the whole scroll area, which re-ran
  // on every hover change inside it.
  const [innerActive, setInnerActive] = useState(false);

  const onContentMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    showTracks();

    const root = scrollRef.current?.holderElement;
    if (!root) return;

    const target = e.target as Element;
    const nested = target.closest(`.${styles.autoHide}`);
    const backdrop = target.closest(".backdrop-active");
    const active =
      (!!nested &&
        nested !== root &&
        (nested.classList.contains("trackYVisible") ||
          nested.classList.contains("trackXVisible"))) ||
      (!!backdrop && root.contains(backdrop)) ||
      (e.buttons !== 0 && !!root.querySelector(`.${styles.thumb}.dragging`));

    setInnerActive(active);
  };

  const autoHideContentProps =
    autoHide && !isTouchDevice ? { onMouseMove: onContentMouseMove } : {};
  const tabIndexProp = tabIndex !== null ? { tabIndex } : {};

  const renderScrollBody = (libProps: {
    elementRef?: React.Ref<HTMLDivElement>;
  }) => {
    const { elementRef, ...restLibProps } = libProps;

    return (
      <div
        {...restLibProps}
        key="scroll-body-renderer-div"
        ref={elementRef}
        data-testid="scroll-body"
        className={classNames(
          styles.scrollBody,
          "scroll-body",
          scrollBodyClassName,
        )}
        {...tabIndexProp}
        {...autoHideContentProps}
      />
    );
  };

  useEffect(() => {
    return () => {
      if (timerId.current) clearTimeout(timerId.current);
    };
  }, []);

  useEffect(() => {
    if (autoFocus) {
      scrollRef.current?.contentElement?.focus();
    }
  }, [autoFocus]);

  useLayoutEffect(() => {
    if (!scrollRef.current?.holderElement) return;

    const { style } = scrollRef.current.holderElement;

    // A cleared prop removes its value, so the stylesheet default returns.
    const write = (name: string, value?: string) =>
      value ? style.setProperty(name, value) : style.removeProperty(name);

    write("--scrollbar-padding-after-last-item", paddingAfterLastItem);
    write("--scrollbar-padding-inline-end", paddingInlineEnd);
    write("--scrollbar-padding-inline-end-mobile", paddingInlineEnd);
  }, [paddingAfterLastItem, paddingInlineEnd]);

  return (
    <CustomScrollbar
      {...rest}
      data-testid="scrollbar"
      disableTracksWidthCompensation
      rtl={rtlProp ?? isRTL}
      className={classNames(styles.scrollbar, className, {
        [styles.fixedSize]: fixedSize,
        [styles.paddingAfterLastItem]: paddingAfterLastItem,
        [styles.autoHide]: autoHide,
        [styles.scrollVisible]: autoHide && scrollVisible,
        [styles.innerActive]: autoHide && innerActive,
        [styles.noScrollY]: rest.noScrollY,
      })}
      wrapperProps={{ className: "scroll-wrapper" }}
      scrollerProps={{ renderer: renderScroller }}
      contentProps={{
        renderer: renderScrollBody,
      }}
      thumbYProps={{
        className: classNames(
          styles.thumb,
          styles.thumbVertical,
          "thumb",
          "thumb-vertical",
        ),
      }}
      thumbXProps={{
        className: classNames(
          styles.thumb,
          styles.thumbHorizontal,
          "thumb",
          "thumb-horizontal",
        ),
      }}
      trackYProps={{
        className: classNames(
          styles.track,
          styles.trackVertical,
          "track",
          "track-vertical",
        ),
      }}
      trackXProps={{
        className: classNames(
          styles.track,
          styles.trackHorizontal,
          "track",
          "track-horizontal",
        ),
      }}
      // @ts-expect-error error from custom scrollbar
      ref={refSetter}
      {...autoHideContainerProps}
    />
  );
};

Scrollbar.displayName = "Scrollbar";

export { Scrollbar };
