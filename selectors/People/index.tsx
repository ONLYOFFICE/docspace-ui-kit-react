import EmptyScreenPersonsLight from "../../assets/emptyFilter/empty.filter.people.light.svg";
import EmptyScreenPersonsDark from "../../assets/emptyFilter/empty.filter.people.dark.svg";

import axios from "axios";
import {
  useState,
  useCallback,
  useRef,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";

import {
  Selector,
  SelectorAccessRightsMode,
  RowLoader,
  SearchLoader,
  type TSelectorAccessRights,
  type TSelectorCancelButton,
  type TSelectorCheckbox,
  type TSelectorHeader,
  type TSelectorInfo,
  type TSelectorItem,
  type TSelectorItemMark,
  type TSelectorSearch,
  type TSelectorTabs,
  type TSelectorWithAside,
} from "../../components/selector";
import {
  EmployeeStatus,
  AccountSearchArea,
  type EmployeeFullDto,
  type GroupDto,
  type EmployeeType as SdkEmployeeType,
  type SearchUsersByExtendedFilterEmployeeTypesEnum,
} from "@onlyoffice/docspace-api-sdk";
import { useApi } from "../../providers/api/ApiProvider";
import { useCommonTranslation } from "../../utils/i18n";
import { getUserAvatarRoleByType, getUserType } from "../../utils/common";
import { Text } from "../../components/text";
import { globalColors } from "../../providers/theme";

import { toastr } from "../../components/toast";
import { useTheme } from "../../context/ThemeContext";
import useContentLoading from "../utils/hooks/useContentLoading";
import { getListTotal } from "../utils/getListTotal";

import type { PeopleSelectorProps } from "./PeopleSelector.types";
import StyledSendClockIcon from "./components/SendClockIcon";
import styles from "./PeopleSelector.module.scss";
import { Encoder } from "../../utils/encoder";
import { EmployeeType } from "../../enums";

const PEOPLE_TAB_ID = "0";
const GROUP_TAB_ID = "1";
const GUESTS_TAB_ID = "2";

const toSdkEmployeeType = (type: EmployeeType): SdkEmployeeType | undefined => {
  switch (type) {
    case EmployeeType.RoomAdmin:
      return "RoomAdmin";
    case EmployeeType.Admin:
      return "DocSpaceAdmin";
    case EmployeeType.User:
      return "User";
    case EmployeeType.Guest:
      return "Guest";
    default:
      return undefined;
  }
};

const toListItem = (
  item: EmployeeFullDto | GroupDto,
  baseUrl: string,
  t: (key: string) => string,
  disableDisabledUsers?: boolean,
  disableInvitedUsers?: string[],
  isRoom?: boolean,
  checkIfUserInvited?: (user: EmployeeFullDto) => void,
  disabledInvitedText?: string,
): TSelectorItem => {
  if ("displayName" in item) {
    const {
      id: userId,
      email,
      avatar,
      displayName,
      hasAvatar,
      isOwner,
      isAdmin,
      isVisitor,
      isCollaborator,
      isRoomAdmin,
      status,
      shared,
      groups,
    } = item;

    const access = (item as Record<string, unknown>).access as
      number | undefined;

    const role = getUserType(item);

    const avatarPath = hasAvatar && avatar ? avatar : "default_user_photo";
    const userAvatar =
      typeof avatarPath === "string" && avatarPath.startsWith("/")
        ? `${baseUrl}${avatarPath}`
        : avatarPath;

    const isInvited = checkIfUserInvited
      ? checkIfUserInvited(item)
      : (userId && disableInvitedUsers?.includes(userId)) || (isRoom && shared);

    const isDisabled =
      disableDisabledUsers && status === EmployeeStatus.Terminated;

    const disabledText = isInvited
      ? (disabledInvitedText ?? t("Invited"))
      : isDisabled
        ? t("Disabled")
        : "";

    const avatarRole = getUserAvatarRoleByType(role);

    const i: TSelectorItem = {
      id: userId,
      email: email ?? "",
      avatar: userAvatar,
      label: Encoder.htmlDecode(displayName || email || ""),
      displayName: Encoder.htmlDecode(displayName || email || ""),
      role: avatarRole,
      userType: role as unknown as SdkEmployeeType,
      isOwner: isOwner ?? false,
      isAdmin: isAdmin ?? false,
      isVisitor: isVisitor ?? false,
      isCollaborator: isCollaborator ?? false,
      isRoomAdmin: isRoomAdmin ?? false,
      hasAvatar: hasAvatar ?? false,
      isDisabled: !!isInvited || isDisabled,
      disabledText,
      status: status!,
      groups: groups?.map((g) => ({
        id: g.id,
        manager: g.manager ?? "",
        name: g.name ?? "",
      })),
      access,
    };

    return i;
  }

  const groupItem = item as GroupDto;
  const { id, name: groupName, shared, isSystem } = groupItem;

  const isInvited =
    (id && disableInvitedUsers?.includes(id)) || (isRoom && shared);
  const disabledText = isInvited ? (disabledInvitedText ?? t("Invited")) : "";

  return {
    id,
    name: groupName ?? "",
    isGroup: true,
    label: groupName ?? "",
    disabledText,
    isDisabled: !!isInvited,
    isSystem: isSystem ?? undefined,
  };
};

const PeopleSelector = ({
  submitButtonLabel,
  submitButtonId,
  disableSubmitButton,
  onSubmit,

  id,
  className,
  style,

  withCancelButton,
  cancelButtonLabel,
  onCancel,

  filter,

  excludeItems,

  filterUserId,
  currentUserId,

  // Accessibility attributes
  "aria-label": ariaLabel,
  "data-selector-type": dataSelectorType,
  "data-test-id": dataTestId,
  withOutCurrentAuthorizedUser,

  withFooterCheckbox,
  footerCheckboxLabel,
  isChecked,

  withHeader,
  headerProps,

  disableDisabledUsers,
  disableInvitedUsers,
  isMultiSelect,

  withInfo,
  infoText,

  emptyScreenHeader,
  emptyScreenDescription,

  roomId,

  checkIfUserInvited,
  getItemMarks,

  withGroups,
  isGroupsOnly,

  withGuests,
  isGuestsOnly,

  withAccessRights,
  accessRights,
  selectedAccessRight,
  onAccessRightsChange,
  accessRightsMode,

  useAside,
  onClose,
  withoutBackground,
  setActiveTab,
  injectedElement,
  alwaysShowFooter = false,
  onlyRoomMembers,
  targetEntityType = "room",
  disabledInvitedText,
  isAgent,
}: PeopleSelectorProps) => {
  const t = useCommonTranslation();
  const { peopleSearchApi, groupSearchApi, groupApi, baseUrl } = useApi();
  const { isBase } = useTheme();

  const [activeTabId, setActiveTabId] = useState<string>(
    isGuestsOnly ? GUESTS_TAB_ID : isGroupsOnly ? GROUP_TAB_ID : PEOPLE_TAB_ID,
  );

  const [itemsList, setItemsList] = useState<TSelectorItem[]>([]);
  const [marks, setMarks] = useState<Record<string, TSelectorItemMark>>({});
  const getItemMarksRef = useRef(getItemMarks);
  getItemMarksRef.current = getItemMarks;

  // The marks of a page are asked for once it is drawn; a page whose answer
  // fails, or has not come yet, shows none.
  const requestMarks = useCallback((people: EmployeeFullDto[]) => {
    const getMarks = getItemMarksRef.current;
    if (!getMarks || people.length === 0) return;
    getMarks(people).then(
      (pageMarks) => {
        if (pageMarks && Object.keys(pageMarks).length > 0)
          setMarks((current) => ({ ...current, ...pageMarks }));
      },
      () => {},
    );
  }, []);
  const [searchValue, setSearchValue] = useState("");
  const [total, setTotal] = useState<number>(-1);
  const [hasNextPage, setHasNextPage] = useState(true);
  const [isNextPageLoading, setIsNextPageLoading] = useState(false);
  const [selectedItems, setSelectedItems] = useState<TSelectorItem[]>([]);
  const { isContentLoading, startContentLoading, finishContentLoading } =
    useContentLoading();
  const [isFirstLoad, setIsFirstLoad] = useState(true);
  const afterSearch = useRef(false);
  // The rows the portal has answered with so far, and how many of them the
  // list left out: the next page starts after the first, and the total is
  // short by the second.
  const loadedRef = useRef(0);
  const droppedRef = useRef(0);
  const searchTab = useRef(PEOPLE_TAB_ID);
  const abortControllerRef = useRef(new AbortController());

  useEffect(() => () => abortControllerRef.current.abort(), []);

  const onSelect = (
    item: TSelectorItem,
    isDoubleClick: boolean,
    doubleClickCallback: () => void,
  ) => {
    setSelectedItems((prevItems) => {
      if (!isMultiSelect) {
        return item.isSelected ? [] : [item];
      }

      return item.isSelected
        ? prevItems.filter((p) => p.id !== item.id)
        : [...prevItems, item];
    });
    if (isDoubleClick) {
      doubleClickCallback();
    }
  };

  const moveCurrentUserToTopOfList = useCallback(
    (listUser: TSelectorItem[]) => {
      const currentUserIndex = listUser.findIndex(
        (user) => user.id === currentUserId,
      );

      // return if the current user is already at the top of the list or not found
      if (currentUserIndex < 1) return listUser;

      const [currentUser] = listUser.splice(currentUserIndex, 1);

      listUser.splice(0, 0, currentUser);

      return listUser;
    },
    [currentUserId],
  );

  const removeCurrentUserFromList = useCallback(
    (listUser: TSelectorItem[]) => {
      if (filterUserId) {
        return listUser.filter((user) => user.id !== filterUserId);
      }
      return listUser.filter((user) => user.id !== currentUserId);
    },
    [currentUserId, filterUserId],
  );

  const loadNextPage = useCallback(
    async (startIndex: number) => {
      try {
        if (searchTab.current !== activeTabId && searchValue) {
          setSearchValue("");
          searchTab.current = activeTabId;
          return;
        }
        const pageCount = 100;

        setIsNextPageLoading(true);

        const isGroupsTab =
          (withGroups || withGuests) && activeTabId === GROUP_TAB_ID;

        const currentFilter =
          typeof filter === "function" ? filter() : (filter ?? {});

        let area: AccountSearchArea | undefined;
        if (activeTabId === GUESTS_TAB_ID) {
          area = AccountSearchArea.Guests;
        } else if (activeTabId === PEOPLE_TAB_ID) {
          area = currentFilter.area ?? AccountSearchArea.People;
        }

        const includeShared = onlyRoomMembers || currentFilter.includeShared;
        const filterValue = searchValue || undefined;
        const signal = (() => {
          abortControllerRef.current.abort();
          abortControllerRef.current = new AbortController();
          return abortControllerRef.current.signal;
        })();

        const loadPage = async (offset: number) => {
          let items: (EmployeeFullDto | GroupDto)[] = [];
          let responseTotal = 0;

          if (!roomId && isGroupsTab) {
            // No room to scope "shared with" by: the tab lists the portal's
            // groups, as GroupsSelector does.
            const res = await groupApi.getGroups(
              {
                count: pageCount,
                startIndex: offset,
                filterValue,
              },
              { signal },
            );
            items = res.data.response ?? [];
            responseTotal = getListTotal(res.data);
          } else if (!roomId) {
            const employeeTypes =
              currentFilter.role as SearchUsersByExtendedFilterEmployeeTypesEnum[];

            const res = await peopleSearchApi.searchUsersByExtendedFilter(
              {
                employeeStatus: currentFilter.employeeStatus,
                employeeTypes,
                area,
                count: pageCount,
                startIndex: offset,
                filterValue,
              },
              {
                signal,
              },
            );
            items = res.data.response ?? [];
            responseTotal = getListTotal(res.data);
          } else if (isGroupsTab) {
            // NOTE: roomId can be string but types cannot be fixed right now, using type assertion
            const id = roomId as number;
            const fetcher =
              targetEntityType === "file"
                ? groupSearchApi.getGroupsWithFilesShared.bind(groupSearchApi)
                : targetEntityType === "folder"
                  ? groupSearchApi.getGroupsWithFoldersShared.bind(
                      groupSearchApi,
                    )
                  : groupSearchApi.getGroupsWithRoomsShared.bind(
                      groupSearchApi,
                    );

            const res = await fetcher(
              {
                id,
                count: pageCount,
                startIndex: offset,
                filterValue,
              },
              { signal },
            );
            items = (res.data.response ?? []).map((g) => ({
              ...g,
              isGroup: true,
            }));
            responseTotal = getListTotal(res.data);
          } else {
            // NOTE: roomId can be string but types cannot be fixed right now, using type assertion
            const id = roomId as number;
            const fetcher =
              targetEntityType === "file"
                ? peopleSearchApi.getUsersWithFilesShared.bind(peopleSearchApi)
                : targetEntityType === "folder"
                  ? peopleSearchApi.getUsersWithFoldersShared.bind(
                      peopleSearchApi,
                    )
                  : peopleSearchApi.getUsersWithRoomShared.bind(
                      peopleSearchApi,
                    );

            const res = await fetcher(
              {
                id,
                employeeStatus: currentFilter.employeeStatus,
                employeeTypes: currentFilter.role
                  ?.map(toSdkEmployeeType)
                  .filter((t): t is SdkEmployeeType => !!t),
                includeShared,
                area,
                count: pageCount,
                startIndex: offset,
                filterValue,
              },
              { signal },
            );
            items = res.data.response ?? [];
            responseTotal = getListTotal(res.data);
          }

          return { items, responseTotal };
        };

        // The current user is one of the people, never one of the groups:
        // only a list of people has them to leave out. They are counted off
        // on the page they come with - once, and not at all from a list they
        // are not in, a search that does not match them for one.
        const withoutCurrentUser = withOutCurrentAuthorizedUser && !isGroupsTab;

        // The Selector asks by the rows it draws. They are fewer than the
        // rows loaded once any are left out, and one more with the system
        // group's separator: the portal is asked by the rows it has sent.
        let loaded = startIndex === 0 ? 0 : loadedRef.current;
        let dropped = startIndex === 0 ? 0 : droppedRef.current;
        let pageItems: TSelectorItem[] = [];
        let responseTotal = 0;
        let hasMore = true;

        // A page with every row left out brings the list nothing to draw,
        // and the Selector asks for the next page from the rows it draws: a
        // first page like that left a loader and no request behind it. The
        // pages are asked for until one brings a row or the portal has no
        // more. By the rows loaded, not the rows drawn; an empty answer ends
        // the list whatever the total says.
        const pagePeople = new Map<string, EmployeeFullDto>();

        while (hasMore && pageItems.length === 0) {
          const page = await loadPage(loaded);

          responseTotal = page.responseTotal;

          for (const item of page.items)
            if ("displayName" in item && item.id) pagePeople.set(item.id, item);

          const data = page.items
            .filter((item) => {
              if (
                (excludeItems && item.id && excludeItems.includes(item.id)) ||
                ("status" in item && item.status === EmployeeStatus.Terminated)
              ) {
                dropped += 1;
                return false;
              }
              return true;
            })
            .map((item) =>
              toListItem(
                item,
                baseUrl,
                t,
                disableDisabledUsers,
                disableInvitedUsers,
                !!roomId,
                checkIfUserInvited,
                disabledInvitedText,
              ),
            );

          pageItems = withoutCurrentUser
            ? removeCurrentUserFromList(data)
            : data;

          dropped += data.length - pageItems.length;
          loaded += page.items.length;
          hasMore = page.items.length > 0 && loaded < responseTotal;
        }

        const newTotal = responseTotal - dropped;

        requestMarks(
          pageItems.flatMap((item) => {
            const person = item.id ? pagePeople.get(String(item.id)) : null;
            return person ? [person] : [];
          }),
        );

        if (startIndex === 0) {
          setItemsList(
            withoutCurrentUser
              ? pageItems
              : moveCurrentUserToTopOfList(pageItems),
          );
        } else {
          setItemsList((i) => {
            const ids = new Set();
            const merged = [...i, ...pageItems].filter(
              (item) => !ids.has(item.id) && ids.add(item.id),
            );

            return withoutCurrentUser
              ? merged
              : moveCurrentUserToTopOfList(merged);
          });
        }

        setHasNextPage(hasMore);
        setTotal(newTotal);
        loadedRef.current = loaded;
        droppedRef.current = dropped;

        setIsNextPageLoading(false);
        setIsFirstLoad(false);
        finishContentLoading();
      } catch (error) {
        // On cancel a superseding request is already running and owns the
        // loading flags, so they must not be reset here
        if (axios.isCancel(error)) return;

        console.error(error);
        toastr.error(error as Error);

        setIsNextPageLoading(false);
        setIsFirstLoad(false);
        finishContentLoading();
      }
    },
    [
      activeTabId,
      checkIfUserInvited,
      disableDisabledUsers,
      disableInvitedUsers,
      excludeItems,
      filter,
      moveCurrentUserToTopOfList,
      removeCurrentUserFromList,
      roomId,
      searchValue,
      withGroups,
      withGuests,
      withOutCurrentAuthorizedUser,
      onlyRoomMembers,
      targetEntityType,
      peopleSearchApi,
      groupSearchApi,
      groupApi,
      disabledInvitedText,
      requestMarks,
      t,
    ],
  );

  const markedItems = useMemo(
    () =>
      itemsList.map((item) => {
        const mark = item.id != null ? marks[String(item.id)] : undefined;
        return mark ? { ...item, mark } : item;
      }),
    [itemsList, marks],
  );

  const resetSelectorList = useCallback(() => {
    setItemsList([]);
    setHasNextPage(true);
    setTotal(-1);
    loadedRef.current = 0;
    droppedRef.current = 0;
    startContentLoading();
  }, [startContentLoading]);

  const onSearch = useCallback(
    (value: string, callback?: VoidFunction) => {
      afterSearch.current = true;
      searchTab.current = activeTabId;
      resetSelectorList();

      setSearchValue(() => {
        return value;
      });
      callback?.();
    },
    [activeTabId, resetSelectorList],
  );

  const onClearSearch = useCallback(
    (callback?: VoidFunction) => {
      afterSearch.current = true;
      resetSelectorList();
      setSearchValue(() => {
        return "";
      });

      callback?.();
    },
    [resetSelectorList],
  );

  const emptyScreenImage = isBase ? (
    <EmptyScreenPersonsLight />
  ) : (
    <EmptyScreenPersonsDark />
  );

  const headerSelectorProps: TSelectorHeader = withHeader
    ? {
        withHeader,
        headerProps: {
          ...headerProps,
          headerLabel: headerProps.headerLabel || t("Contacts"),
        },
      }
    : ({} as TSelectorHeader);

  const cancelButtonSelectorProps: TSelectorCancelButton = withCancelButton
    ? {
        withCancelButton,
        cancelButtonLabel: cancelButtonLabel || t("CancelButton"),
        onCancel,
      }
    : ({} as TSelectorCancelButton);

  const searchSelectorProps: TSelectorSearch = {
    withSearch: true,
    searchPlaceholder: t("Search"),
    searchValue,
    onSearch,
    onClearSearch,
    searchLoader: <SearchLoader />,
    isSearchLoading: isFirstLoad && !searchValue && !afterSearch.current,
  };

  const infoProps: TSelectorInfo = withInfo
    ? {
        withInfo,
        infoText,
      }
    : {};

  const checkboxSelectorProps: TSelectorCheckbox = withFooterCheckbox
    ? {
        withFooterCheckbox,
        footerCheckboxLabel,
        isChecked,
      }
    : {};

  const renderCustomItem = (
    label: string,
    userType?: string,
    email?: string,
    isGroup?: boolean,
    status?: EmployeeStatus,
    id?: string | number,
    mark?: ReactNode,
  ) => {
    return (
      <div
        style={{ width: "100%", overflow: "hidden", marginInlineEnd: "16px" }}
        aria-label={`${isGroup ? "Group" : "User"}: ${label}${
          email ? `, ${email}` : ""
        }`}
      >
        <div
          style={{
            display: "flex",
            boxSizing: "border-box",
            alignItems: "center",
          }}
        >
          <Text
            className="selector-item_label"
            fontWeight={600}
            fontSize="14px"
            noSelect
            truncate
            title={label}
            aria-label={label}
            dir="auto"
          >
            {Encoder.htmlDecode(label ?? "")}
          </Text>
          {!isGroup && String(id) === currentUserId ? (
            <Text className={styles.isMeLabel} fontWeight={600} fontSize="14px">
              ({t("MeLabel")})
            </Text>
          ) : null}
          {status === EmployeeStatus.Pending ? <StyledSendClockIcon /> : null}
          {mark}
        </div>
        {!isGroup ? (
          <div style={{ display: "flex" }}>
            <Text
              className="selector-item_label"
              fontWeight={400}
              fontSize="12px"
              noSelect
              truncate
              color={globalColors.gray}
              dir="auto"
            >
              {`${userType} | ${email}`}
            </Text>
          </div>
        ) : null}
      </div>
    );
  };

  const changeActiveTab = useCallback(
    (tab: number | string) => {
      if (setActiveTab) setActiveTab(`${tab}`);
      setActiveTabId(`${tab}`);
      onSearch("");
    },
    [onSearch, setActiveTab],
  );

  const withTabsProps: TSelectorTabs =
    (withGroups || withGuests) && !isGroupsOnly && !isGuestsOnly
      ? {
          withTabs: true,
          tabsData: [
            {
              id: PEOPLE_TAB_ID,
              name: t("Members"),
              onClick: () => changeActiveTab(PEOPLE_TAB_ID),
              content: null,
            },
            ...[
              withGroups && {
                id: GROUP_TAB_ID,
                name: t("Groups"),
                onClick: () => changeActiveTab(GROUP_TAB_ID),
                content: null,
              },
            ],
            ...[
              withGuests && {
                id: GUESTS_TAB_ID,
                name: t("Guests"),
                onClick: () => changeActiveTab(GUESTS_TAB_ID),
                content: null,
              },
            ],
          ].filter((i) => !!i),
          activeTabId,
        }
      : {};

  const withAccessRightsProps: TSelectorAccessRights =
    withAccessRights && isMultiSelect
      ? {
          withAccessRights: true,
          accessRights,
          selectedAccessRight,
          onAccessRightsChange,
          accessRightsMode:
            accessRightsMode ?? SelectorAccessRightsMode.Detailed,
        }
      : {};

  const withAside: TSelectorWithAside = useAside
    ? { useAside, onClose, withoutBackground }
    : {};

  return (
    <Selector
      {...headerSelectorProps}
      {...searchSelectorProps}
      {...checkboxSelectorProps}
      {...cancelButtonSelectorProps}
      {...infoProps}
      {...withTabsProps}
      {...withAccessRightsProps}
      {...withAside}
      id={id}
      injectedElement={injectedElement}
      alwaysShowFooter={
        itemsList.length !== 0 || Boolean(searchValue) || alwaysShowFooter
      }
      className={className}
      style={style}
      renderCustomItem={renderCustomItem}
      aria-label={ariaLabel || "People Selector"}
      data-selector-type={dataSelectorType || "people"}
      dataTestId={dataTestId || "people-selector"}
      items={markedItems}
      submitButtonLabel={submitButtonLabel || t("SelectAction")}
      onSubmit={onSubmit}
      disableSubmitButton={disableSubmitButton || !selectedItems.length}
      selectedItem={isMultiSelect ? null : selectedItems[0]}
      submitButtonId={submitButtonId}
      emptyScreenImage={emptyScreenImage}
      emptyScreenHeader={
        emptyScreenHeader ??
        (activeTabId === GUESTS_TAB_ID
          ? t("NotFoundGuests")
          : activeTabId === PEOPLE_TAB_ID
            ? t("EmptyHeader")
            : t("NotFoundGroups"))
      }
      emptyScreenDescription={
        emptyScreenDescription ??
        (activeTabId === GUESTS_TAB_ID
          ? isAgent
            ? t("NotFoundGuestsDescriptionAgent")
            : t("NotFoundGuestsDescription")
          : activeTabId === PEOPLE_TAB_ID
            ? t("EmptyDescription")
            : t("GroupsNotFoundDescription"))
      }
      searchEmptyScreenImage={emptyScreenImage}
      searchEmptyScreenHeader={
        activeTabId === GUESTS_TAB_ID
          ? t("NotFoundGuestsFilter")
          : activeTabId === PEOPLE_TAB_ID
            ? t("NotFoundMembers")
            : t("NotFoundGroups")
      }
      searchEmptyScreenDescription={
        activeTabId === GUESTS_TAB_ID
          ? t("NotFoundFilterGuestsDescription")
          : activeTabId === PEOPLE_TAB_ID
            ? t("NotFoundUsersDescription")
            : t("GroupsNotFoundDescription")
      }
      hasNextPage={hasNextPage}
      isNextPageLoading={isNextPageLoading}
      loadNextPage={loadNextPage}
      isMultiSelect={isMultiSelect ?? false}
      totalItems={total}
      isLoading={isFirstLoad}
      isContentLoading={isContentLoading}
      rowLoader={
        <RowLoader
          isUser
          isContainer={isFirstLoad}
          isMultiSelect={isMultiSelect}
        />
      }
      onSelect={onSelect}
    />
  );
};

export default PeopleSelector;
