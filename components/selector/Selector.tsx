"use client";

import "./Selector.theme.scss";
import React from "react";

import classNames from "classnames";

import { ButtonKeys } from "../../enums";
import { consumeKey } from "../../utils/consume-key";
import { groupRoleWhenNamed, pickAriaProps } from "../../utils/aria-props";

import { Aside } from "../aside";
import { Backdrop } from "../backdrop";

import { Header } from "./sub-components/Header";
import { Body } from "./sub-components/Body";
import { Footer } from "./sub-components/Footer";
import styles from "./Selector.module.scss";

import type {
  TAccessRight,
  SelectorProps,
  TSelectorBreadCrumbs,
  TSelectorItem,
  TSelectorSelectAll,
  TSelectorAccessRights,
  TSelectorFooterInput,
  TSelectorFooterCheckbox,
  TSelectorTabs,
  TSelectorInfo,
  TSelectorSearch,
  TSelectorCancelButton,
} from "./Selector.types";
import { Providers } from "./contexts";

// A dialog opened from the selector (e.g. "New agent" opens the host's
// create dialog) is portalled after it and handles this same key itself;
// the selector must not react to it as well. Only a modal dialog counts --
// a popover such as ColorPicker is also role="dialog" -- and not one the
// selector itself sits in.
const isUnderModalDialog = (root: HTMLElement | null) =>
  !!root &&
  Array.from(
    document.querySelectorAll('[role="dialog"][aria-modal="true"]'),
  ).some(
    (dialog) =>
      !dialog.contains(root) &&
      !dialog.closest('[inert], [aria-hidden="true"]') &&
      !!(
        root.compareDocumentPosition(dialog) & Node.DOCUMENT_POSITION_FOLLOWING
      ),
  );

const isEnterHandledByTarget = (target: EventTarget | null) =>
  target instanceof Element &&
  !!target.closest(".selector-search-input, button");

const Selector = ({
  id,
  className,
  style,

  withHeader,
  headerProps,

  withPadding = true,

  isBreadCrumbsLoading = false,
  breadCrumbsLoader,
  withBreadCrumbs,
  breadCrumbs,
  onSelectBreadCrumb,

  withSearch,
  searchLoader,
  isSearchLoading,
  searchPlaceholder,
  searchValue,
  onSearch,
  onClearSearch,

  withSelectAll,
  selectAllLabel,
  selectAllIcon,
  onSelectAll,

  emptyScreenImage,
  emptyScreenHeader,
  emptyScreenDescription,
  searchEmptyScreenImage,
  searchEmptyScreenHeader,
  searchEmptyScreenDescription,

  submitButtonLabel,
  submitButtonId,
  disableSubmitButton,
  onSubmit,

  withCancelButton,
  cancelButtonLabel,
  onCancel,
  cancelButtonId,

  withAccessRights,
  accessRights,
  selectedAccessRight,
  onAccessRightsChange,
  accessRightsMode,

  withFooterInput,
  footerInputHeader,
  currentFooterInputValue,
  folderFormValidation,

  withFooterCheckbox,
  footerCheckboxLabel,
  isChecked,

  items,
  renderCustomItem,
  isMultiSelect,
  forceIsMultiSelect,
  selectedItems,
  maxSelectedItems,
  selectionScope,
  onSelectLimitReached,

  onSelect,

  rowLoader,

  hasNextPage,
  isNextPageLoading,
  loadNextPage,
  totalItems,
  isLoading,
  isContentLoading,
  disableFirstFetch,

  alwaysShowFooter,

  descriptionText,

  withTabs,
  tabsData,
  activeTabId,

  withInfo,
  infoText,
  infoBarData,
  withInfoBar,

  useAside,
  onClose,
  withoutBackground,
  withInfoBadge,
  injectedElement,

  isSSR,
  selectedItem: selectedItemProp,
  dataTestId,

  hideBackButton,

  displayFileExtension,
  ...rest
}: SelectorProps) => {
  const selectorRef = React.useRef<HTMLDivElement>(null);
  const [footerVisible, setFooterVisible] = React.useState<boolean>(false);

  const [renderedItems, setRenderedItems] = React.useState<TSelectorItem[]>([]);
  const [renderedItemsSource, setRenderedItemsSource] =
    React.useState<TSelectorItem[]>();
  const [newSelectedItems, setNewSelectedItems] = React.useState<
    TSelectorItem[]
  >([]);

  const [selectedTabItems, setSelectedTabItems] = React.useState<{
    [key: string]: TSelectorItem[];
  }>({});

  const [newFooterInputValue, setNewFooterInputValue] = React.useState<string>(
    currentFooterInputValue || "",
  );
  const [isFooterCheckboxChecked, setIsFooterCheckboxChecked] =
    React.useState<boolean>(isChecked || false);

  const [selectedAccess, setSelectedAccess] =
    React.useState<TAccessRight | null>(() => {
      if (selectedAccessRight) return { ...selectedAccessRight };

      return null;
    });

  const [inputItemVisible, setInputItemVisible] = React.useState(false);

  const [requestRunning, setRequestRunning] = React.useState(false);
  const isSubmittingRef = React.useRef(false);
  const [withErrorFooter, setWithErrorFooter] = React.useState(false);

  const onSubmitAction = React.useCallback(
    async (item?: TSelectorItem | React.MouseEvent, fromCallback?: boolean) => {
      // The busy button takes no click, but Enter and a double click on a row
      // come here past it.
      if (isSubmittingRef.current) return;

      isSubmittingRef.current = true;
      setRequestRunning(true);

      try {
        await onSubmit(
          fromCallback && item && "label" in item ? [item] : newSelectedItems,
          selectedAccess,
          newFooterInputValue,
          isFooterCheckboxChecked,
        );
      } finally {
        isSubmittingRef.current = false;
        setRequestRunning(false);
      }
    },
    [
      isFooterCheckboxChecked,
      newFooterInputValue,
      newSelectedItems,
      onSubmit,
      selectedAccess,
    ],
  );

  // The rows are memoized and keep the handler of an earlier render, so
  // the limit check reads the current selection through a ref.
  const newSelectedItemsRef = React.useRef(newSelectedItems);
  newSelectedItemsRef.current = newSelectedItems;

  // The items ticked in a scope leave with it and come back with it.
  const scopedItemsRef = React.useRef(new Map<unknown, TSelectorItem[]>());

  React.useLayoutEffect(() => {
    const scopedItems = scopedItemsRef.current;

    setNewSelectedItems(
      (value) => scopedItems.get(selectionScope) ?? (value.length ? [] : value),
    );

    return () => {
      scopedItems.set(selectionScope, newSelectedItemsRef.current);
    };
  }, [selectionScope]);

  const onSelectLimitReachedRef = React.useRef(onSelectLimitReached);
  onSelectLimitReachedRef.current = onSelectLimitReached;

  const onSelectAction = (
    item: TSelectorItem,
    isDoubleClick: boolean,
    fromCheckbox?: boolean,
  ) => {
    // A row ticked only through its checkbox: a click on the row itself is
    // the host's (it opens the folder) and changes no selection.
    const isRowClickOnly =
      isMultiSelect && !!item.selectByCheckboxOnly && !fromCheckbox;

    if (
      onSelectLimitReachedRef.current &&
      isMultiSelect &&
      !isRowClickOnly &&
      !item.isSelected &&
      !(item.disableMultiSelect && !forceIsMultiSelect) &&
      maxSelectedItems &&
      newSelectedItemsRef.current.length >= maxSelectedItems
    ) {
      onSelectLimitReachedRef.current();
      return;
    }

    onSelect?.(
      {
        ...item,
      },
      isDoubleClick,
      () => onSubmitAction(item, true),
      fromCheckbox,
    );

    if (isMultiSelect) {
      if (item.disableMultiSelect && !forceIsMultiSelect) return;
      if (isRowClickOnly) return;

      if (item.isSelected) {
        setNewSelectedItems((value) => {
          const newValue = value.filter((x) => x.id !== item.id);

          return newValue;
        });
        if (activeTabId) {
          setSelectedTabItems((value) => {
            const newValue = { ...value };
            newValue[activeTabId] = newValue[activeTabId].filter(
              (x) => x.id !== item.id,
            );

            return newValue;
          });
        }
        setRenderedItems((valueProp) => {
          const value = [...valueProp];
          const idx = value.findIndex((x) => item.id === x.id);

          if (idx === -1) return value;

          value[idx] = { ...value[idx], isSelected: false };

          return value;
        });
      } else {
        if (maxSelectedItems && newSelectedItems.length >= maxSelectedItems) {
          return;
        }

        setNewSelectedItems((value) => [...value, { ...item }]);

        if (activeTabId) {
          setSelectedTabItems((value) => {
            const newValue = { ...value };

            if (newValue[activeTabId])
              newValue[activeTabId] = [...newValue[activeTabId], item];
            else newValue[activeTabId] = [{ ...item }];

            return newValue;
          });
        }
        setRenderedItems((valueProp) => {
          const value = [...valueProp];
          const idx = value.findIndex((x) => item.id === x.id);

          if (idx === -1) return value;

          value[idx] = { ...value[idx], isSelected: true };

          return value;
        });
      }
    } else {
      setRenderedItems((value) => {
        const idx = value.findIndex((x) => item.id === x.id);

        const newValue = value.map((i: TSelectorItem) => ({
          ...i,
          isSelected: false,
        }));

        if (idx === -1) return newValue;

        newValue[idx].isSelected = !item.isSelected;

        return [...newValue];
      });

      if (item.isSelected && !isDoubleClick) {
        setNewSelectedItems([]);
      } else {
        setNewSelectedItems([item]);
      }
    }
  };

  const onSelectAllAction = React.useCallback(() => {
    onSelectAll?.();

    if (!items) return;

    const query =
      activeTabId && selectedTabItems[activeTabId]
        ? selectedTabItems[activeTabId].length === 0 ||
          selectedTabItems[activeTabId].length !==
            items.filter((i) => !i.isDisabled).length
        : newSelectedItems.length === 0 ||
          newSelectedItems.length !== items.filter((i) => !i.isDisabled).length;

    if (query) {
      let cloneItems = items
        .map((x) => ({ ...x }))
        .filter((x) => !x.isDisabled);

      if (maxSelectedItems) {
        if (activeTabId) {
          const otherTabsSelectedCount = newSelectedItems.filter(
            (item) => !items.some((i) => i.id === item.id),
          ).length;
          const availableSlots = maxSelectedItems - otherTabsSelectedCount;
          cloneItems = cloneItems.slice(0, Math.max(0, availableSlots));
        } else {
          cloneItems = cloneItems.slice(0, maxSelectedItems);
        }
      }

      setRenderedItems((i) => {
        const cloneRenderedItems = i.map((x) => {
          const shouldSelect = cloneItems.some((item) => item.id === x.id);
          return {
            ...x,
            isSelected: shouldSelect && !x.isDisabled,
          };
        });

        return cloneRenderedItems;
      });
      if (activeTabId) {
        setSelectedTabItems((value) => {
          const newValue = { ...value };

          newValue[activeTabId] = [...cloneItems];

          return newValue;
        });
        setNewSelectedItems((value) => [...value, ...cloneItems]);
      } else {
        setNewSelectedItems(cloneItems);
      }
    } else {
      setRenderedItems((i) => {
        const cloneRenderedItems = i.map((x) => ({
          ...x,
          isSelected: false,
        }));

        return cloneRenderedItems;
      });

      if (activeTabId) {
        setSelectedTabItems((value) => {
          const newValue = { ...value };

          newValue[activeTabId] = [];

          return newValue;
        });

        setNewSelectedItems((value) => {
          const newValue = value.filter(
            (v) => items.findIndex((i) => i.id === v.id) === -1,
          );

          return newValue;
        });
      } else {
        setNewSelectedItems([]);
      }
    }
  }, [
    activeTabId,
    items,
    newSelectedItems.length,
    onSelectAll,
    selectedTabItems,
    maxSelectedItems,
    newSelectedItems,
  ]);

  const onChangeAccessRightsAction = React.useCallback(
    (access: TAccessRight) => {
      setSelectedAccess({ ...access });
      onAccessRightsChange?.(access);
    },
    [onAccessRightsChange],
  );

  const loadMoreItems = React.useCallback(
    (startIndex: number) => {
      if (!isNextPageLoading) loadNextPage(startIndex - 1);
    },
    [isNextPageLoading, loadNextPage],
  );

  React.useEffect(() => {
    if (folderFormValidation)
      setWithErrorFooter(
        Boolean(newFooterInputValue.match(folderFormValidation)),
      );
  }, [newFooterInputValue, folderFormValidation]);

  React.useEffect(() => {
    if (disableFirstFetch) return;
    loadNextPage(0);
  }, [disableFirstFetch, loadNextPage]);

  React.useEffect(() => {
    if (selectedAccessRight) setSelectedAccess({ ...selectedAccessRight });
  }, [selectedAccessRight]);

  React.useEffect(() => {
    let isEqual = true;

    if (selectedItems && selectedItems.length !== newSelectedItems.length) {
      return setFooterVisible(true);
    }

    if (
      newSelectedItems.length === 0 &&
      selectedItems &&
      selectedItems.length === 0
    ) {
      return setFooterVisible(false);
    }

    if (selectedItems) {
      newSelectedItems.forEach((item) => {
        isEqual = selectedItems.some((x) => x.id === item.id);
      });

      return setFooterVisible(!isEqual);
    }

    isEqual = !!newSelectedItems.length;

    setFooterVisible(isEqual);
  }, [selectedItems, newSelectedItems]);

  React.useEffect(() => {
    const onKeyboardAction = (e: KeyboardEvent) => {
      if (inputItemVisible) return;
      if (isUnderModalDialog(selectorRef.current)) return;
      if (e.key === ButtonKeys.esc) {
        // The keyup too: a ModalDialog the selector was opened from closes on
        // an Escape keyup, and one press would close both.
        if (onCancel) consumeKey(e);
        onCancel?.();
      }
    };

    window.addEventListener("keydown", onKeyboardAction);
    return () => {
      window.removeEventListener("keydown", onKeyboardAction);
    };
  }, [inputItemVisible, onCancel]);

  React.useEffect(() => {
    const onKeyboardAction = (e: KeyboardEvent) => {
      if (inputItemVisible) return;
      if (isEnterHandledByTarget(e.target)) return;
      if (isUnderModalDialog(selectorRef.current)) return;

      const isSubmitDisabled = !withFooterInput
        ? disableSubmitButton
        : disableSubmitButton || !newFooterInputValue.trim();

      if (
        (e.key === ButtonKeys.enter || e.key === ButtonKeys.numpadEnter) &&
        !isSubmitDisabled
      ) {
        onSubmitAction();
      }
    };

    window.addEventListener("keyup", onKeyboardAction);
    return () => {
      window.removeEventListener("keyup", onKeyboardAction);
    };
  }, [
    disableSubmitButton,
    inputItemVisible,
    newFooterInputValue,
    onSubmitAction,
    withFooterInput,
  ]);

  React.useLayoutEffect(() => {
    if (items) {
      setRenderedItemsSource(items);

      if (
        !selectedItems ||
        (selectedItems && selectedItems.length === 0) ||
        !isMultiSelect
      ) {
        const cloneItems = items.map((x) => ({
          ...x,
          isSelected: Boolean(selectedItemProp && selectedItemProp.id === x.id),
        }));

        return setRenderedItems(cloneItems);
      }

      const newItems = items.map((item) => {
        const { id: itemId } = item;

        const isSelected = selectedItems.some(
          (selectedItem) => selectedItem.id === itemId,
        );

        return { ...item, isSelected };
      });

      const cloneSelectedItems = selectedItems.map((item) => ({ ...item }));

      setRenderedItems(newItems);
      setNewSelectedItems(cloneSelectedItems);
    }
  }, [items, selectedItems, isMultiSelect, selectedItemProp]);

  const breadCrumbsProps: TSelectorBreadCrumbs & { bodyIsLoading?: boolean } =
    withBreadCrumbs
      ? {
          withBreadCrumbs,
          breadCrumbs,
          onSelectBreadCrumb,
          breadCrumbsLoader,
          isBreadCrumbsLoading,
          bodyIsLoading: isLoading,
        }
      : {};

  const tempRenderedItemsLength = renderedItems.filter(
    (x) => !x.isDisabled,
  ).length;

  const isAllIndeterminate =
    activeTabId && selectedTabItems[activeTabId]
      ? selectedTabItems[activeTabId].length !== tempRenderedItemsLength &&
        selectedTabItems[activeTabId].length !== 0
      : newSelectedItems.length !== tempRenderedItemsLength &&
        newSelectedItems.length !== 0;
  const isAllChecked =
    activeTabId && selectedTabItems[activeTabId]
      ? selectedTabItems[activeTabId].length === tempRenderedItemsLength &&
        tempRenderedItemsLength !== 0
      : newSelectedItems.length === tempRenderedItemsLength &&
        tempRenderedItemsLength !== 0;

  const isLimitReached = React.useMemo(() => {
    if (!maxSelectedItems) return false;
    return newSelectedItems.length >= maxSelectedItems;
  }, [maxSelectedItems, newSelectedItems.length]);

  const onSelectAllProps: TSelectorSelectAll = withSelectAll
    ? {
        withSelectAll,
        selectAllLabel,
        selectAllIcon,
        onSelectAll: onSelectAllAction,
      }
    : {};

  const searchProps: TSelectorSearch = withSearch
    ? {
        withSearch,
        searchPlaceholder,
        searchLoader,
        isSearchLoading,
        searchValue,
        onSearch,
        onClearSearch,
      }
    : {};

  const cancelButtonProps: TSelectorCancelButton = withCancelButton
    ? { withCancelButton, onCancel, cancelButtonLabel, cancelButtonId }
    : {};

  const accessRightsProps: TSelectorAccessRights = withAccessRights
    ? {
        withAccessRights,
        accessRights,
        selectedAccessRight: selectedAccess,
        onAccessRightsChange: onChangeAccessRightsAction,
        accessRightsMode,
      }
    : {};

  const inputProps: TSelectorFooterInput = withFooterInput
    ? {
        withFooterInput,
        footerInputHeader,
        currentFooterInputValue: newFooterInputValue,
        setNewFooterInputValue,
        withErrorFooter,
      }
    : { setNewFooterInputValue };

  const checkboxProps: TSelectorFooterCheckbox = withFooterCheckbox
    ? {
        withFooterCheckbox,
        footerCheckboxLabel,
        isChecked: isFooterCheckboxChecked,
        setIsFooterCheckboxChecked,
      }
    : ({
        isChecked: isFooterCheckboxChecked,
        setIsFooterCheckboxChecked,
      } as TSelectorFooterCheckbox);

  const tabsProps: TSelectorTabs = withTabs
    ? { withTabs, tabsData, activeTabId }
    : {};

  const infoProps: TSelectorInfo = withInfo
    ? {
        withInfo,
        infoText,
        withInfoBadge,
      }
    : {};

  const infoBarProps = { infoBarData, withInfoBar };

  React.useEffect(() => {
    if (!isMultiSelect) return;
    let hasConflict = false;

    const cloneItems = renderedItems.map((x) => {
      if (x.isSelected) return { ...x };

      const isSelected = newSelectedItems.some(
        (selectedItem) => selectedItem.id === x.id,
      );

      if (isSelected) hasConflict = true;

      return { ...x, isSelected };
    });

    if (hasConflict) {
      setRenderedItems(cloneItems);
    }
  }, [isMultiSelect, renderedItems, newSelectedItems]);

  React.useEffect(() => {
    setSelectedTabItems((value) => {
      const newValue = { ...value };
      tabsData?.forEach((tab) => {
        if (!newValue[tab.id]) newValue[tab.id] = [];
      });

      return newValue;
    });
  }, [tabsData]);

  const bodyItems =
    isSSR && renderedItems.length === 0
      ? items.map((x) => ({ ...x, isSelected: false }))
      : [...renderedItems];

  const separator = { id: "separator", isSeparator: true };

  if (bodyItems.findIndex((x) => x.isSystem) > -1) {
    bodyItems.sort((el) => (el.isSystem ? -1 : 1));
    bodyItems.splice(1, 0, separator as TSelectorItem);
  }

  const selectorComponent = (
    <div
      {...pickAriaProps(rest)}
      role={groupRoleWhenNamed(rest)}
      ref={selectorRef}
      id={id}
      className={classNames(styles.selector, className)}
      style={style}
      data-testid={dataTestId || "selector"}
    >
      <Providers
        emptyScreenProps={{
          emptyScreenImage,
          emptyScreenHeader,
          emptyScreenDescription,
          searchEmptyScreenImage,
          searchEmptyScreenHeader,
          searchEmptyScreenDescription,
        }}
        infoBarProps={infoBarProps}
        searchProps={searchProps}
        tabsProps={tabsProps}
        breadCrumbsProps={breadCrumbsProps}
        selectAllProps={{
          ...onSelectAllProps,
          isAllChecked,
          isAllIndeterminate,
        }}
      >
        {withHeader ? <Header {...headerProps} /> : null}
        <Body
          withHeader={withHeader}
          withPadding={withPadding}
          footerVisible={footerVisible || !!alwaysShowFooter}
          items={bodyItems}
          isMultiSelect={isMultiSelect}
          onSelect={onSelectAction}
          hasNextPage={hasNextPage && renderedItemsSource === items}
          isNextPageLoading={isNextPageLoading}
          loadMoreItems={loadMoreItems}
          renderCustomItem={renderCustomItem}
          totalItems={totalItems || 0}
          isLoading={isLoading}
          isContentLoading={isContentLoading}
          rowLoader={rowLoader}
          withFooterInput={withFooterInput}
          withFooterCheckbox={withFooterCheckbox}
          descriptionText={descriptionText}
          inputItemVisible={inputItemVisible}
          setInputItemVisible={setInputItemVisible}
          injectedElement={injectedElement}
          isSSR={isSSR}
          hideBackButton={hideBackButton}
          withErrorFooter={withErrorFooter}
          // With `onSelectLimitReached` the rows past the limit keep their
          // look and the tick is refused in `onSelectAction`.
          isLimitReached={onSelectLimitReached ? false : isLimitReached}
          displayFileExtension={displayFileExtension}
          listLabel={withHeader ? headerProps?.headerLabel : undefined}
          forceIsMultiSelect={forceIsMultiSelect}
          // info
          {...infoProps}
        />
        {footerVisible || alwaysShowFooter ? (
          <Footer
            isMultiSelect={isMultiSelect}
            selectedItemsCount={newSelectedItems.length}
            onSubmit={onSubmitAction}
            submitButtonLabel={submitButtonLabel}
            disableSubmitButton={disableSubmitButton}
            submitButtonId={submitButtonId}
            requestRunning={requestRunning}
            // cancel button
            {...cancelButtonProps}
            // access rights
            {...accessRightsProps}
            // input
            {...inputProps}
            // checkbox
            {...checkboxProps}
          />
        ) : null}
      </Providers>
    </div>
  );

  return useAside ? (
    <>
      <Backdrop
        onClick={onClose}
        visible
        zIndex={310}
        isAside
        withoutBackground={withoutBackground}
      />
      <Aside
        className="header_aside-panel"
        visible
        onClose={onClose}
        withoutBodyScroll
        withoutHeader
      >
        {selectorComponent}
      </Aside>
    </>
  ) : (
    selectorComponent
  );
};

export { Selector };
