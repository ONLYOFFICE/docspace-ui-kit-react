"use client";

import React, { use } from "react";

import { Portal } from "../../components/portal";

import {
  FolderType,
  RoomType,
  type FolderDtoInteger,
} from "@onlyoffice/docspace-api-sdk";
import { useApi } from "../../providers/api/ApiProvider";
import { DeviceType } from "../../enums";

import type {
  TSelectorItem,
  TBreadCrumb,
  SpecialFolderScope,
} from "../../components/selector";
import { Aside } from "../../components/aside";
import { Backdrop } from "../../components/backdrop";
import { toastr, type TData } from "../../components/toast";

import useRoomsHelper from "../utils/hooks/useRoomsHelper";
import useSocketHelper from "../utils/hooks/useSocketHelper";

import useFilesHelper from "./hooks/useFilesHelper";
import useRootHelper from "./hooks/useRootHelper";
import useSectionFiles from "./hooks/useSectionFiles";
import useSectionHelper from "./hooks/useSectionHelper";
import useSelectorBody from "./hooks/useSelectorBody";
import useSelectorState from "./hooks/useSelectorState";

import { useCommonTranslation } from "../../utils/i18n";
import type {
  FilesSelectorProps,
  TSectionScope,
  TSelectedFileInfo,
} from "./FilesSelector.types";
import { SettingsContextProvider } from "../utils/contexts/Settings";
import {
  LoadersContext,
  LoadersContextProvider,
} from "../utils/contexts/Loaders";
import { getDefaultBreadCrumb } from "../utils";
import {
  applyResolvedTitles,
  getSectionFile,
  parseSectionRowId,
} from "./FilesSelector.utils";
import {
  AI_HUB_ROOT_FOLDER_TYPE,
  AI_ROOMS_SECTION_TYPES,
  FORMS_ROOT_FOLDER_TYPE,
  FORMS_SECTION_ID,
  PRIVATE_ROOMS_ROOT_FOLDER_TYPE,
} from "../utils/constants";

const FilesSelectorComponent = (props: FilesSelectorProps) => {
  const {
    disabledItems,
    disabledFolderType,
    isRoomDisabled,
    pinnedRootId,
    includedItems,
    filterParam,

    treeFolders,
    withRecentTreeFolder,
    withFavoritesTreeFolder,
    withAIRoomsTreeFolder = true,
    withRoomsTreeFolder = true,
    withFormsTreeFolder = true,
    withPrivateTreeFolder = false,
    extraSections,

    onSetBaseFolderPath,
    roomType,
    roomsSectionTypes,
    isUserOnly,
    isRoomsOnly,
    openRoot,
    isThirdParty,
    rootThirdPartyId,
    roomsFolderId,
    currentFolderId,
    // parentId,
    rootFolderType,
    onSubmit,
    onCancel,
    getIsDisabled,

    embedded,
    isPanelVisible,
    currentDeviceType,
    getFilesArchiveError,
    setIsDataReady,
    withSearch: withSearchProp,

    withCreate,
    createDefineRoomLabel,
    createDefineRoomType,
    disabledCreatePublicRoom,

    shareKey,
    formProps,

    folderIsShared,
    checkCreating,

    withInit,
    initItems,
    initBreadCrumbs,
    initSelectedItemType,
    initSelectedItemId,
    initSearchValue,
    initTotal,
    initHasNextPage,

    applyFilterOption,
    isMultiSelect,
    onSelectItem,
    withFolderSelection,
    onFolderToggle,
    isPortalView,

    renderInPortal,
    disableBySecurity,
    withSubFolders,
    resolveItemTitle,
    itemTitlesVersion,
    onFilesLoaded,
  } = props;

  const t = useCommonTranslation();
  const { filesApi } = useApi();
  const {
    isFullLoadActive,
    isContentLoading,
    startFullLoad,
    finishFullLoad,
    startContentLoading,
    showBodyLoader,
  } = use(LoadersContext);

  const navigatingRef = React.useRef(false);
  const currentSelectedItemId = React.useRef<undefined | number | string>(
    undefined,
  );
  const afterSearch = React.useRef(false);
  const selectedFileInfoRef = React.useRef<TSelectedFileInfo | null>(null);
  const ssrRendered = React.useRef(false);
  const ssrTypeRendered = React.useRef(false);
  const clearSearchCallback = React.useRef<null | VoidFunction>(null);
  const specialScopesRef = React.useRef(new Map<string, SpecialFolderScope>());

  const withInitProps = withInit
    ? {
        withInit,
        initItems,
        initBreadCrumbs: [getDefaultBreadCrumb(t), ...initBreadCrumbs],
        initSelectedItemType,
        initSelectedItemId,
        initSearchValue,
        initTotal,
        initHasNextPage,
      }
    : {};

  const {
    breadCrumbs,
    setBreadCrumbs,
    searchValue,
    setSearchValue,
    items,
    setItems,
    selectedItemType,
    setSelectedItemType,
    selectedItemId,
    setSelectedItemId,
    selectedItemSecurity,
    setSelectedItemSecurity,
    selectedTreeNode,
    setSelectedTreeNode,
    selectedFileInfo,
    setSelectedFileInfo,
    total,
    setTotal,
    hasNextPage,
    setHasNextPage,
    isSelectedParentFolder,
    setIsSelectedParentFolder,
    isDisabledFolder,
    setIsDisabledFolder,
    isInit,
    setIsInit,
    setIsInsideKnowledge,
    setIsInsideResultStorage,
    isInsideKnowledge,
    isInsideResultStorage,
    setIsInsidePrivateRoom,
    isInsidePrivateRoom,
  } = useSelectorState({
    checkCreating,
    disabledItems,
    filterParam,
    withCreate,
    disableBySecurity,
    ...withInitProps,
  });

  // When the selector opens directly on the room list (isRoomsOnly), the root
  // tree is skipped, so the Forms section can never be entered by a click.
  // Seed it from the caller's root instead, otherwise a form opened from the
  // Forms section would search the Rooms section and find nothing.
  const [isFormsSection, setIsFormsSection] = React.useState(
    () =>
      Number(rootFolderType) === FORMS_ROOT_FOLDER_TYPE ||
      createDefineRoomType === RoomType.FillingFormsRoom,
  );

  // The "AI rooms" section lists the Instructions and Knowledge rooms, or only
  // those of them the host names in `roomsSectionTypes` (the copy and move
  // targets), and is left out when it names neither. With the section shown,
  // those rooms leave the Rooms section.
  const aiRoomsSectionTypes = React.useMemo(
    () =>
      roomsSectionTypes
        ? AI_ROOMS_SECTION_TYPES.filter((type) =>
            roomsSectionTypes.includes(type),
          )
        : AI_ROOMS_SECTION_TYPES,
    [roomsSectionTypes],
  );
  const withAIRooms = withAIRoomsTreeFolder && aiRoomsSectionTypes.length > 0;
  const ordinaryRoomsSectionTypes = React.useMemo(
    () =>
      withAIRooms && roomsSectionTypes
        ? roomsSectionTypes.filter(
            (type) => !AI_ROOMS_SECTION_TYPES.some((ai) => ai === type),
          )
        : roomsSectionTypes,
    [withAIRooms, roomsSectionTypes],
  );

  const [isAiRoomsSection, setIsAiRoomsSection] = React.useState(
    () => Number(rootFolderType) === AI_HUB_ROOT_FOLDER_TYPE,
  );

  // The "Private" section, as the Forms one, is entered by a click on its
  // root entry or seeded from the caller's root.
  const [isPrivateSection, setIsPrivateSection] = React.useState(
    () => Number(rootFolderType) === PRIVATE_ROOMS_ROOT_FOLDER_TYPE,
  );

  const [recentFolder, setRecentFolder] = React.useState<
    FolderDtoInteger | undefined
  >(undefined);
  const [favoritesFolder, setFavoritesFolder] = React.useState<
    FolderDtoInteger | undefined
  >(undefined);
  const [activeSpecialScope, setActiveSpecialScope] =
    React.useState<SpecialFolderScope | null>(null);
  // The host's own section, or a folder of it, that is open.
  const [sectionScope, setSectionScope] = React.useState<TSectionScope | null>(
    null,
  );
  const section = extraSections?.find(
    ({ id }) => id === sectionScope?.sectionId,
  );
  // The id stays after a return to the root, and a section's one means nothing
  // to the host's callbacks.
  const portalItemId = parseSectionRowId(selectedItemId)
    ? undefined
    : selectedItemId;

  const { subscribe, unsubscribe } = useSocketHelper({
    disabledItems,
    disabledFolderType,
    filterParam,
    disableBySecurity,
    isRoomDisabled,
    setItems,
    setBreadCrumbs,
    setTotal,
  });

  const { isRoot, setIsRoot, getRootData } = useRootHelper({
    treeFolders,
    isUserOnly,

    setBreadCrumbs,
    setTotal,
    setItems,
    setHasNextPage,
    setIsInit,
    withAIRoomsTreeFolder: withAIRooms,
    withRoomsTreeFolder,
    withFormsTreeFolder,
    withPrivateTreeFolder,
    extraSections,
    setRecentFolder,
    setFavoritesFolder,
  });

  let rootFolderTypeItem = undefined;
  const rootFolderTypeIndex = breadCrumbs.findIndex((tp) => tp.rootFolderType);
  if (rootFolderTypeIndex > -1) {
    rootFolderTypeItem = breadCrumbs[rootFolderTypeIndex].rootFolderType;
  }

  let searchArea = undefined;
  if ((rootFolderType ?? rootFolderTypeItem) === FolderType.RoomTemplates) {
    searchArea = "Templates";
  }

  const { getRoomList } = useRoomsHelper({
    setBreadCrumbs,
    setHasNextPage,
    setTotal,
    setItems,
    setIsRoot,
    onSetBaseFolderPath,
    setIsInit,
    getRootData,
    setSelectedItemType,
    subscribe,
    setSelectedItemSecurity,
    setSelectedTreeNode,

    searchValue,
    roomType,
    roomsSectionTypes: ordinaryRoomsSectionTypes,
    aiRoomsSectionTypes:
      withAIRooms && isAiRoomsSection ? aiRoomsSectionTypes : undefined,
    formsSection: withFormsTreeFolder ? isFormsSection : undefined,
    privateSection: withPrivateTreeFolder && isPrivateSection,
    isRoomsOnly,
    isInit,
    withCreate,
    createDefineRoomLabel,
    createDefineRoomType,
    disabledCreatePublicRoom,
    searchArea,
    isRoomDisabled,

    recentFolder,
    favoritesFolder,
    withRecentTreeFolder,
    withFavoritesTreeFolder,

    withInit,
  });

  const { getFileList } = useFilesHelper({
    setBreadCrumbs,
    setHasNextPage,
    setTotal,
    setItems,
    setIsRoot,
    setSelectedItemSecurity,
    setSelectedTreeNode,
    getRootData,
    onSetBaseFolderPath,
    getRoomList,
    setIsSelectedParentFolder,
    getFilesArchiveError,
    setIsInit,
    setSelectedItemId,
    setSelectedItemType,
    setIsInsideKnowledge,
    setIsInsideResultStorage,
    setIsInsidePrivateRoom,

    selectedItemId,
    searchValue,
    disabledItems,
    disabledFolderType,
    pinnedRootId,
    includedItems,
    isThirdParty,
    filterParam,
    isRoomsOnly,
    isUserOnly,
    rootThirdPartyId,
    roomsFolderId,
    isInit,
    withCreate,
    shareKey,

    withInit,
    applyFilterOption,
    disableBySecurity,
    withSubFolders,
    onFilesLoaded,

    recentFolder,
    favoritesFolder,
    withRecentTreeFolder,
    withFavoritesTreeFolder,
    activeSpecialScope,
    formsSection: withFormsTreeFolder ? isFormsSection : undefined,
    withPrivateTreeFolder,
  });

  const dropSectionFile = React.useCallback(() => {
    if (!getSectionFile(selectedFileInfoRef.current)) return;

    selectedFileInfoRef.current = null;
    setSelectedFileInfo(null);
  }, [setSelectedFileInfo]);

  const openRootList = React.useCallback(() => {
    // The host's callbacks know nothing about a file of a section.
    dropSectionFile();
    setSectionScope(null);
    setActiveSpecialScope(null);
    setSelectedItemSecurity(undefined);
    setSelectedItemType(undefined);
    getRootData();
  }, [
    getRootData,
    dropSectionFile,
    setSelectedItemSecurity,
    setSelectedItemType,
  ]);

  const { getSectionFiles, toggleSectionFile, resetSectionFiles } =
    useSectionFiles(sectionScope?.sectionId, isMultiSelect);

  const isInPortal =
    ((renderInPortal ??
      (currentDeviceType === DeviceType.mobile ||
        currentDeviceType === DeviceType.tablet)) &&
      !embedded) ||
    !!isPortalView;
  const isListMounted = !isInPortal || isPanelVisible;

  // A list that is mounted anew has none of its files ticked.
  React.useEffect(() => {
    resetSectionFiles();
    dropSectionFile();
  }, [isInPortal, isListMounted, resetSectionFiles, dropSectionFile]);

  const { getSectionList, isSubmitDisabled: isSectionSubmitDisabled } =
    useSectionHelper({
      section,
      sectionScope,
      searchValue,
      filterParam,
      setItems,
      setTotal,
      setHasNextPage,
      setIsRoot,
      setIsInit,
      onLoadError: openRootList,
    });

  const onClickBreadCrumb = React.useCallback(
    (item: TBreadCrumb) => {
      // A host's section may answer late or never, so its folder can be left
      // while it still loads.
      if (!isFullLoadActive || sectionScope) {
        afterSearch.current = false;
        setSearchValue("");
        startFullLoad();
        if (+item.id === 0) {
          if (pinnedRootId != null) {
            finishFullLoad();
            return;
          }
          openRootList();
        } else {
          setBreadCrumbs((bc) => {
            const idx = bc.findIndex(
              (value) => value.id.toString() === item.id.toString(),
            );

            const maxLength = bc.length - 1;
            let foundParentId = false;
            let currentFolderIndex = -1;

            const newBreadCrumbs = bc.map((i, index) => {
              if (!foundParentId) {
                currentFolderIndex = disabledItems.findIndex(
                  (id) => id === i?.id,
                );
              }

              if (index !== maxLength && currentFolderIndex !== -1) {
                foundParentId = true;
                if (!isSelectedParentFolder) setIsSelectedParentFolder(true);
              }

              if (
                index === maxLength &&
                !foundParentId &&
                isSelectedParentFolder
              )
                setIsSelectedParentFolder(false);

              return { ...i };
            });

            newBreadCrumbs.splice(idx + 1, newBreadCrumbs.length - idx - 1);
            return newBreadCrumbs;
          });

          const specialScope = specialScopesRef.current.get(String(item.id));

          setSectionScope(parseSectionRowId(item.id));
          setSelectedItemId(specialScope ? specialScope.folderId : item.id);
          selectedFileInfoRef.current = null;
          setSelectedFileInfo(null);
          setActiveSpecialScope(specialScope ?? null);
          if (specialScope) {
            setIsFormsSection(false);
            setIsAiRoomsSection(false);
            setIsPrivateSection(false);
            setSelectedItemType("files");
          } else if (item.isRoom) {
            setIsFormsSection(
              Number(item.rootFolderType) === FORMS_ROOT_FOLDER_TYPE,
            );
            setIsAiRoomsSection(
              Number(item.rootFolderType) === AI_HUB_ROOT_FOLDER_TYPE,
            );
            setIsPrivateSection(
              Number(item.rootFolderType) === PRIVATE_ROOMS_ROOT_FOLDER_TYPE,
            );
            setSelectedItemType("rooms");
          } else {
            setSelectedItemType("files");
          }
        }
      }
    },
    [
      disabledItems,
      openRootList,
      sectionScope,
      isFullLoadActive,
      isSelectedParentFolder,
      pinnedRootId,
      setBreadCrumbs,
      startFullLoad,
      finishFullLoad,
      setIsSelectedParentFolder,
      setSearchValue,
      setSelectedFileInfo,
      setSelectedItemId,
      setSelectedItemType,
    ],
  );

  const onSelectAction = React.useCallback(
    async (
      item: TSelectorItem,
      isDoubleClick: boolean,
      doubleClickCallback: () => Promise<void>,
      fromCheckbox?: boolean,
    ) => {
      // A folder's checkbox picks it; only a click on its row opens it.
      if (item.isFolder && fromCheckbox) {
        onFolderToggle?.(item, breadCrumbs);
        return;
      }
      const newSectionScope = parseSectionRowId(item.id);
      const sectionFile = getSectionFile({
        id: item.id!,
        title: item.label,
        fileExst: item.fileExst,
      });
      if (!newSectionScope && !sectionFile) onSelectItem?.(item);
      if (sectionFile) toggleSectionFile(sectionFile, !item.isSelected);
      if (item.isFolder) {
        if (isDoubleClick) return;
        if (navigatingRef.current) return;

        if (newSectionScope) {
          navigatingRef.current = true;
          startFullLoad();
          setSectionScope(newSectionScope);
          setBreadCrumbs((value) => [
            ...value,
            { label: item.label, id: item.id! },
          ]);
          setSelectedItemId(item.id);
          setSelectedItemType("files");
          setSearchValue("");
          selectedFileInfoRef.current = null;
          setSelectedFileInfo(null);
          return;
        }

        const specialScope = item.specialFolderScope;
        if (specialScope) {
          navigatingRef.current = true;
          startFullLoad();
          specialScopesRef.current.set(String(item.id), specialScope);
          setActiveSpecialScope(specialScope);
          setBreadCrumbs((value) => [
            ...value,
            {
              label: item.label,
              id: item.id,
              rootFolderType:
                specialScope.kind === "recent"
                  ? FolderType.Recent
                  : FolderType.Favorites,
            } as TBreadCrumb,
          ]);
          setSelectedItemId(specialScope.folderId);
          setSearchValue("");
          selectedFileInfoRef.current = null;
          setSelectedFileInfo(null);
          setSelectedItemType("files");
          setIsFormsSection(false);
          setIsAiRoomsSection(false);
          return;
        }

        const isFormRoom = item.roomType === RoomType.FillingFormsRoom;

        if (isFormRoom && formProps?.isRoomFormAccessible === false)
          return toastr.warning(formProps.message);

        navigatingRef.current = true;

        startFullLoad();
        setActiveSpecialScope(null);

        setBreadCrumbs((value) => [
          ...value,
          {
            label: item.label,
            id: item.id,
            isRoom:
              item.parentId === 0 &&
              (item.rootFolderType === FolderType.VirtualRooms ||
                Number(item.rootFolderType) === FORMS_ROOT_FOLDER_TYPE ||
                Number(item.rootFolderType) === AI_HUB_ROOT_FOLDER_TYPE ||
                Number(item.rootFolderType) === PRIVATE_ROOMS_ROOT_FOLDER_TYPE),
            roomType: item.roomType,
            shared: item.shared,
            rootFolderType: item.rootFolderType,
          } as TBreadCrumb,
        ]);
        setSelectedItemId(item.id);
        setSearchValue("");
        selectedFileInfoRef.current = null;
        setSelectedFileInfo(null);

        if (
          item.parentId === 0 &&
          (item.rootFolderType === FolderType.VirtualRooms ||
            Number(item.rootFolderType) === FORMS_ROOT_FOLDER_TYPE ||
            Number(item.rootFolderType) === AI_HUB_ROOT_FOLDER_TYPE ||
            Number(item.rootFolderType) === PRIVATE_ROOMS_ROOT_FOLDER_TYPE)
        ) {
          setIsFormsSection(
            Number(item.rootFolderType) === FORMS_ROOT_FOLDER_TYPE,
          );
          setIsAiRoomsSection(
            Number(item.rootFolderType) === AI_HUB_ROOT_FOLDER_TYPE,
          );
          setIsPrivateSection(
            Number(item.rootFolderType) === PRIVATE_ROOMS_ROOT_FOLDER_TYPE,
          );
          setSelectedItemType("rooms");
        } else {
          setSelectedItemType("files");
        }

        if (checkCreating && item.id) {
          try {
            const res = await filesApi.createFile({
              folderId: Number(item.id),
              createFileJsonElement: {
                title: t("NewDocument"),
              },
            });
            const fileId = res.data.response?.id;
            if (fileId != null) {
              await filesApi.deleteFile({
                fileId,
                _delete: {
                  deleteAfter: true,
                  immediately: true,
                },
              });
            }
            setIsDisabledFolder(false);
          } catch (e) {
            console.log(e);
            setIsDisabledFolder(true);
          }
        }
      } else if (item.id && item.label) {
        // In multi-select mode a click on an already selected file
        // DEselects it (the Selector toggles by the pre-click `isSelected`),
        // so mirror the removal: keeping the previous value here leaves the
        // footer's submit button enabled after the last checkbox is cleared
        // (Bug 83477).
        if (isMultiSelect && item.isSelected) {
          selectedFileInfoRef.current = null;
          setSelectedFileInfo(null);
          return;
        }

        const inPublic =
          breadCrumbs.findIndex(
            (f) =>
              f.roomType === RoomType.PublicRoom ||
              f.roomType === RoomType.FillingFormsRoom ||
              (f.roomType === RoomType.CustomRoom && f.shared),
          ) > -1;

        const newFileInfo = {
          id: item.id,
          title: item.label,
          fileExst: item.fileExst,
          fileType: item.fileType,
          viewUrl: item.viewUrl,
          inPublic,
        };
        selectedFileInfoRef.current = newFileInfo as TSelectedFileInfo;
        setSelectedFileInfo(newFileInfo);

        if (isDoubleClick) {
          doubleClickCallback();
        }
      }
    },
    [
      formProps?.isRoomFormAccessible,
      formProps?.message,
      startFullLoad,
      setBreadCrumbs,
      setSelectedItemId,
      setSearchValue,
      setSelectedFileInfo,
      checkCreating,
      breadCrumbs,
      setSelectedItemType,
      setIsDisabledFolder,
      isMultiSelect,
      toggleSectionFile,
      onSelectItem,
      onFolderToggle,
      filesApi,
      t,
    ],
  );

  React.useEffect(() => {
    if (!isFullLoadActive) {
      navigatingRef.current = false;
    }
  }, [isFullLoadActive]);

  React.useEffect(() => {
    if (!selectedItemId) return;
    if (isRoot || sectionScope) return unsubscribe();

    subscribe(selectedItemId);
  }, [selectedItemId, isRoot, sectionScope, unsubscribe, subscribe]);

  React.useEffect(() => {
    if (initSelectedItemId === currentFolderId) return;

    setSelectedItemId(currentFolderId);
  }, [currentFolderId, initSelectedItemId, setSelectedItemId]);

  React.useEffect(() => {
    if (withInit && !ssrTypeRendered.current) {
      ssrTypeRendered.current = true;
      return;
    }

    startFullLoad({ dim: false });

    const needRoomList = isRoomsOnly && !currentFolderId;

    if (needRoomList) {
      setSelectedItemType("rooms");
      return;
    }

    if (!currentFolderId && !isUserOnly && !openRoot) {
      setSelectedItemType("rooms");
      return;
    }

    if (
      needRoomList ||
      (+currentFolderId === roomsFolderId &&
        rootFolderType === FolderType.VirtualRooms)
    ) {
      setSelectedItemType("rooms");

      return;
    }

    setSelectedItemType("files");
  }, [
    currentFolderId,
    isRoomsOnly,
    isUserOnly,
    roomsFolderId,
    rootFolderType,
    openRoot,
    startFullLoad,
    setSelectedItemType,
    withInit,
  ]);

  React.useEffect(() => {
    currentSelectedItemId.current = selectedItemId;
  }, [selectedItemId]);

  const onSearchAction = (value: string, callback?: VoidFunction) => {
    if (selectedItemId !== currentSelectedItemId.current) {
      setSearchValue("");
      return;
    }
    setSearchValue(value);

    callback?.();
    afterSearch.current = true;
  };

  React.useEffect(() => {
    if (!selectedItemType) return;

    if (searchValue) {
      // Only dim content, don't show skeleton
      startContentLoading();
    }
  }, [searchValue, selectedItemType, startContentLoading]);

  const onClearSearchAction = React.useCallback(
    (callback?: VoidFunction) => {
      if (!searchValue) return;

      startContentLoading();

      setSearchValue("");

      afterSearch.current = true;

      if (callback) {
        clearSearchCallback.current = callback;
      }
    },
    [searchValue, setSearchValue, startContentLoading],
  );

  React.useEffect(() => {
    if (setIsDataReady) setIsDataReady(!showBodyLoader);
  }, [setIsDataReady, showBodyLoader]);

  const onSubmitAction = React.useCallback(
    async (
      i: unknown,
      accessRights: unknown,
      fileName: string,
      isChecked: boolean,
    ) => {
      const inPublicRoom = breadCrumbs.findIndex((f) => f.shared) > -1;
      const showMoveToPublicDialog = inPublicRoom && !folderIsShared;

      const folderTitle = breadCrumbs[breadCrumbs.length - 1].label;

      if (sectionScope) {
        try {
          await section?.onSubmit({
            folderId: sectionScope.folderId,
            folderTitle,
            files: getSectionFiles(selectedFileInfoRef.current),
            fileName,
            isChecked,
          });
        } catch (error) {
          toastr.error(error as TData);
        }
        return;
      }

      await onSubmit(
        portalItemId,
        folderTitle,
        showMoveToPublicDialog,
        breadCrumbs,
        fileName,
        isChecked,
        selectedTreeNode,
        selectedFileInfoRef.current,
        isInsideKnowledge,
        isInsideResultStorage,
        isInsidePrivateRoom,
      );
    },
    [
      breadCrumbs,
      onSubmit,
      section,
      sectionScope,
      getSectionFiles,
      portalItemId,
      selectedTreeNode,
      selectedFileInfoRef,
      folderIsShared,
      isInsideKnowledge,
      isInsideResultStorage,
      isInsidePrivateRoom,
    ],
  );

  React.useEffect(() => {
    if (withInit && !ssrRendered.current) {
      ssrRendered.current = true;
      return;
    }

    if (sectionScope) return;

    if (selectedItemType === "rooms") {
      getRoomList(0);
      return;
    }
    if (openRoot && !selectedItemId) {
      // `isRoot` gates the refetch: getRootData itself invalidates deps of
      // this effect (it resets the recent/favorites folders from every
      // fresh response, which recreates getRoomList), so an unguarded
      // call would re-request the root in an endless loop. Navigating
      // into a folder/room sets isRoot back to false, so returning to
      // the root still reloads it.
      if (!isRoot) getRootData();
      return;
    }

    if (selectedItemType === "files" && (selectedItemId || isUserOnly))
      getFileList(0);
  }, [
    getFileList,
    getRoomList,
    selectedItemType,
    selectedItemId,
    getRootData,
    openRoot,
    isRoot,
    isUserOnly,
    sectionScope,
    withInit,
  ]);

  React.useEffect(() => {
    if (sectionScope) getSectionList(0);
  }, [sectionScope, getSectionList]);

  // The host took the open section away.
  const isSectionGone = !!sectionScope && !section;

  React.useEffect(() => {
    if (isSectionGone) openRootList();
  }, [isSectionGone, openRootList]);

  React.useEffect(() => {
    if (
      clearSearchCallback.current &&
      !isFullLoadActive &&
      !isContentLoading &&
      !searchValue
    ) {
      clearSearchCallback.current();
      clearSearchCallback.current = null;
    }
  }, [isFullLoadActive, isContentLoading, searchValue]);

  const withSearch = withSearchProp
    ? isRoot
      ? false
      : searchValue
        ? true
        : isFullLoadActive
          ? true
          : afterSearch.current || !!items.length
    : false;

  // itemTitlesVersion stands for titles that changed outside the items.
  // With folder selection every folder below the root gets a checkbox; the
  // root's sections are places to open, not folders to pick.
  const withFolderCheckboxes = !!withFolderSelection && !!isMultiSelect;
  const displayItems = React.useMemo(() => {
    if (sectionScope) return items;

    const titled = applyResolvedTitles(items, resolveItemTitle);
    if (!withFolderCheckboxes || isRoot) return titled;
    return titled.map((item) =>
      item.isFolder
        ? { ...item, disableMultiSelect: false, selectByCheckboxOnly: true }
        : item,
    );
  }, [
    items,
    resolveItemTitle,
    itemTitlesVersion,
    withFolderCheckboxes,
    isRoot,
    sectionScope,
  ]);

  const SelectorBody = useSelectorBody({
    ...props,

    selectionScope: sectionScope?.sectionId,
    withSearch,
    searchValue,
    onSearch: onSearchAction,
    onClearSearch: onClearSearchAction,

    onSubmit: onSubmitAction,
    disableSubmitButton: sectionScope
      ? isFullLoadActive ||
        isContentLoading ||
        (isSectionSubmitDisabled && !getSectionFiles(selectedFileInfo).length)
      : getIsDisabled(
          isFullLoadActive,
          isSelectedParentFolder,
          portalItemId,
          selectedItemType,
          isRoot,
          selectedItemSecurity,
          selectedFileInfo,
          isDisabledFolder,
          isInsideKnowledge,
          isInsideResultStorage,
          isInsidePrivateRoom,
        ),

    // The portal folder open before the section says nothing about it.
    selectedTreeNode: sectionScope
      ? ({} as FolderDtoInteger)
      : selectedTreeNode,

    breadCrumbs,
    onSelectBreadCrumb: onClickBreadCrumb,

    loadNextPage: isRoot
      ? async () => {}
      : sectionScope
        ? getSectionList
        : selectedItemType === "rooms"
          ? getRoomList
          : getFileList,

    items: displayItems,
    onSelect: onSelectAction,

    hasNextPage,
    totalItems: total,

    isRoot,

    selectedItemType,
  });

  const selectorComponent = embedded ? (
    SelectorBody
  ) : (
    <>
      <Backdrop
        visible={isPanelVisible}
        isAside
        withBackground
        zIndex={309}
        onClick={onCancel}
      />
      <Aside
        visible={isPanelVisible}
        withoutBodyScroll
        zIndex={310}
        onClose={onCancel}
        withoutHeader
      >
        {SelectorBody}
      </Aside>
    </>
  );

  return isInPortal ? (
    <Portal visible={isPanelVisible} element={<div>{selectorComponent}</div>} />
  ) : (
    selectorComponent
  );
};

const FilesSelector = (props: FilesSelectorProps) => {
  const { filesSettings, getIcon, withInit } = props;

  return (
    <LoadersContextProvider withInit={withInit}>
      <SettingsContextProvider settings={filesSettings} getIcon={getIcon}>
        <FilesSelectorComponent {...props} />
      </SettingsContextProvider>
    </LoadersContextProvider>
  );
};

export default FilesSelector;
