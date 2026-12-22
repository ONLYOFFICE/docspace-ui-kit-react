import isNil from "lodash/isNil";
import classNames from "classnames";
import React, { FC, useCallback } from "react";

import { useUnmount } from "../../hooks/useUnmount";
import { consumeKey } from "../../utils/consume-key";
import { useCommonTranslation } from "../../utils/i18n";
import { pickAriaProps } from "../../utils/aria-props";
import { Tag, type TagClickEvent, type TagType } from "../tag";

import styles from "./Tags.module.scss";
import { TagsDropdown } from "./Tags.dropdown";
import { createTag } from "./Tags.constants";
import { calculateRenderedTags, isTagType } from "./Tags.utils";
import type { TagsProps, TOptionTagKind } from "./Tags.types";

/**
 * Makes every tag in the row a keyboard-operable button. `Tag` renders a
 * plain `div` and takes no `role` or `tabIndex`, so the row stamps them on
 * its own direct children; the Enter and Space keys are handled by the row.
 */
const makeTagsFocusable = (root: HTMLElement) => {
  Array.from(root.children).forEach((child) => {
    if (!(child instanceof HTMLElement) || !child.classList.contains("tag"))
      return;

    child.setAttribute("role", "button");

    if (child.getAttribute("aria-disabled") === "true") {
      child.removeAttribute("tabindex");
    } else {
      child.tabIndex = 0;
    }
  });
};

const sameValue = (a: unknown, b: unknown) =>
  Object.is(a, b) ||
  (Array.isArray(a) &&
    Array.isArray(b) &&
    a.length === b.length &&
    a.every((item, index) => Object.is(item, b[index])));

/** Whether two laid-out tag lists draw the same tags, field by field. */
const sameTags = (a: TagType[], b: TagType[]) =>
  a.length === b.length &&
  a.every((tag, index) => {
    const other = b[index];
    const keys = Object.keys(tag) as (keyof TagType)[];
    return (
      keys.length === Object.keys(other).length &&
      keys.every((key) => sameValue(tag[key], other[key]))
    );
  });

const Tags: FC<TagsProps> = ({
  id,
  tags,
  style,
  className,
  columnCount,
  removeTagIcon = false,
  onSelectTag,
  onMouseEnter,
  onMouseLeave,
  showCreateTag,
  onOptionTagClick,
  optionTagRef,
  ariaLabel: ariaLabelProp,
  createTagLabel,
  ...rest
}) => {
  const t = useCommonTranslation();
  const ariaLabel = ariaLabelProp ?? (t("Tags") || "Tags");
  const [renderedTags, setRenderedTags] = React.useState<TagType[]>([]);
  const [containerWidth, setContainerWidth] = React.useState(0);
  const callBackRef = React.useRef<VoidFunction | undefined | null>(null);

  const tagsRef = React.useRef<HTMLDivElement>(null);

  const resolvedCreateTagLabel = createTagLabel || t("AddButton") || "Add";

  // The width the tags were last laid out at. Reading `offsetWidth` makes the
  // browser lay the page out there and then, so it is read once, on mount;
  // after that the observer reports the width, from a layout already done.
  const measuredWidthRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    const element = tagsRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(
        entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width,
      );
      // Its first report is the width the tags were just laid out at.
      if (width === measuredWidthRef.current) return;
      setContainerWidth(width);
    });

    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  React.useLayoutEffect(() => {
    if (isNil(columnCount) || !tags || !tagsRef.current) return;

    const withDropDownTags = !onOptionTagClick;
    const width = containerWidth || tagsRef.current.offsetWidth;
    measuredWidthRef.current = width;

    const newTags = calculateRenderedTags(
      tags,
      columnCount,
      width,
      showCreateTag,
      withDropDownTags,
    );

    // The same tags again render nothing new; skipping them saves a render.
    setRenderedTags((prev) => (sameTags(prev, newTags) ? prev : newTags));
  }, [tags, columnCount, showCreateTag, onOptionTagClick, containerWidth]);

  React.useLayoutEffect(() => {
    if (tagsRef.current) makeTagsFocusable(tagsRef.current);
  }, [renderedTags]);

  useUnmount(() => callBackRef.current?.());

  const handleOptionTagClick = useCallback(
    (kind: TOptionTagKind) => onOptionTagClick?.(kind),
    [onOptionTagClick],
  );

  // A tag that carries its own `onClick` reports through it rather than
  // through `onSelectTag`, in the row and in the overflow drop-down alike.
  // The drop-down only knows labels, so its entries are matched by label.
  const handleDropdownSelect = useCallback(
    (event: TagClickEvent) => {
      const own = tags.find(
        (tag): tag is TagType =>
          isTagType(tag) && tag.label === event.label && !!tag.onClick,
      );

      if (own?.onClick) {
        own.onClick();
        return;
      }

      onSelectTag(event);
    },
    [tags, onSelectTag],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== "Enter" && e.key !== " ") return;

      const target = e.target as HTMLElement;
      if (
        target.parentElement !== e.currentTarget ||
        !target.classList.contains("tag")
      )
        return;

      e.preventDefault();
      // The portal's file list opens the selected item on an Enter that
      // reaches the document; a tag in that list must not do both.
      consumeKey(e);
      target.click();
    },
    [],
  );

  const hasOverflowTag = renderedTags.some(
    (tag) => tag.isOptionTag && tag.key !== createTag.key,
  );

  return (
    <div
      {...pickAriaProps(rest)}
      id={id}
      style={style}
      ref={tagsRef}
      role="group"
      data-testid="tags"
      aria-label={rest["aria-label"] ?? ariaLabel}
      className={classNames(styles.tags, className)}
      onKeyDown={handleKeyDown}
    >
      {renderedTags.map((tag, idx) => {
        const isCreateTag = tag.key === createTag.key;
        const key = `${tag.key ?? tag.label}_${idx}`;

        if (tag.isOptionTag && tag.advancedOptions?.length) {
          return (
            <TagsDropdown
              key={key}
              tag={tag.label}
              icon={tag.icon}
              tagMaxWidth={tag.maxWidth}
              providerType={tag.providerType}
              isLast={idx === renderedTags.length - 1}
              label={tag.label}
              roomType={tag.roomType}
              onMouseEnter={onMouseEnter}
              onMouseLeave={onMouseLeave}
              advancedOptions={tag.advancedOptions}
              onClick={handleDropdownSelect}
              removeTagIcon={removeTagIcon}
              withLabel={!tag.isThirdParty}
            />
          );
        }

        // The ref goes to the overflow tag when there is one, and to the
        // create tag otherwise.
        const takesOptionRef = isCreateTag ? !hasOverflowTag : true;

        const props = tag.isOptionTag
          ? {
              ref: takesOptionRef ? optionTagRef : undefined,
              onClick: () =>
                handleOptionTagClick(isCreateTag ? "create" : "overflow"),
            }
          : {
              onClick: tag.onClick ? () => tag.onClick?.() : onSelectTag,
            };

        const label = isCreateTag ? resolvedCreateTagLabel : tag.label;

        return (
          <Tag
            key={key}
            tag={label}
            icon={tag.icon}
            withLabel={!tag.isThirdParty && !isCreateTag}
            tagMaxWidth={tag.maxWidth}
            providerType={tag.providerType}
            isLast={idx === renderedTags.length - 1}
            label={label}
            roomType={tag.roomType}
            labelSuffix={tag.labelSuffix}
            labelSuffixColor={tag.labelSuffixColor}
            onMouseEnter={onMouseEnter}
            onMouseLeave={onMouseLeave}
            dataTestId={
              isCreateTag ? "tag_item_create" : `tag_item_${tag.label}`
            }
            {...props}
          />
        );
      })}
    </div>
  );
};

export { Tags };
export type { TOptionTagKind };
