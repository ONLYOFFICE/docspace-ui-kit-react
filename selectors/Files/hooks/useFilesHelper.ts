import React, { use } from "react";
import {
  FolderType,
  type FolderDtoInteger,
  type FileDtoInteger,
  type FolderContentDtoInteger,
} from "@onlyoffice/docspace-api-sdk";

import FolderSvg from "../../../assets/icons/32/folder.svg";

import { useCommonTranslation } from "../../../utils/i18n";

import { useApi } from "../../../providers/api";

import { toastr, type TData } from "../../../components/toast";
import type { TSelectorItem, TBreadCrumb } from "../../../components/selector";

import useInputItemHelper from "../../utils/hooks/useInputItemHelper";
import { SettingsContext } from "../../utils/contexts/Settings";
import { LoadersContext } from "../../utils/contexts/Loaders";

import {
  PAGE_COUNT,
  FORMS_ROOT_FOLDER_TYPE,
  FORMS_SECTION_ID,
  PRIVATE_ROOMS_ROOT_FOLDER_TYPE,
  PRIVATE_SECTION_ID,
} from "../../utils/constants";
import type { UseFilesHelpersProps } from "../FilesSelector.types";
import {
  convertFilesToItems,
  convertFoldersToItems,
  getDefaultBreadCrumb,
  buildSpecialFolderItems,
  buildScopedFolderUrl,
} from "../../utils";

import {
  getFilterParams,
  isCreateBlockedPath,
  toSelectorFile,
} from "../FilesSelector.utils";

const useFilesHelper = ({
  setHasNextPage,
  setTotal,
  setItems,
  setBreadCrumbs,

  selectedItemId,
  setIsRoot,
  searchValue,
  disabledItems,
  disabledFolderType,
  pinnedRootId,
  includedItems,
  setSelectedItemSecurity,
  isThirdParty,
  setSelectedTreeNode,
  filterParam,
  getRootData,
  onSetBaseFolderPath,
  isRoomsOnly,
  isUserOnly,
  rootThirdPartyId,
  getRoomList,

  setIsSelectedParentFolder,
  roomsFolderId,
  getFilesArchiveError,
  isInit,
  setIsInit,

  withCreate,
  setSelectedItemId,
  setSelectedItemType,
  shareKey: _shareKey,

  applyFilterOption,

  setIsInsideKnowledge,
  setIsInsideResultStorage,
  setIsInsidePrivateRoom,

  disableBySecurity,
  withSubFolders,

  recentFolder,
  favoritesFolder,
  withRecentTreeFolder,
  withFavoritesTreeFolder,
  activeSpecialScope,
  formsSection,
  withPrivateTreeFolder,
  onFilesLoaded,
}: UseFilesHelpersProps) => {
  const t = useCommonTranslation();
  const {
    isFullLoadActive,
    finishFullLoad,
    finishContentLoading,
    setIsNextPageLoading,
    hideSectionLoader,
  } = use(LoadersContext);

  const { getIcon, extsWebEdited, filesSettingsLoading } = use(SettingsContext);

  const { foldersApi, apiClient } = useApi();

  const { addInputItem } = useInputItemHelper({
    withCreate,
    selectedItemId,
    setItems,
  });

  const requestRunning = React.useRef(false);
  const requestIdRef = React.useRef(0);
  const initRef = React.useRef(isInit);
  const firstLoadRef = React.useRef(isFullLoadActive);
  const specialItemsCountRef = React.useRef(0);
  const disabledItemsRef = React.useRef(disabledItems);
  const formsSectionRef = React.useRef(formsSection);
  const withPrivateTreeFolderRef = React.useRef(withPrivateTreeFolder);
  const privateRoomCacheRef = React.useRef<Map<number | string, boolean>>(
    new Map(),
  );
  // Read through a ref so a new callback does not rebuild getFileList, whose
  // identity the selector watches to reload the folder.
  const onFilesLoadedRef = React.useRef(onFilesLoaded);

  React.useEffect(() => {
    onFilesLoadedRef.current = onFilesLoaded;
  }, [onFilesLoaded]);

  React.useEffect(() => {
    disabledItemsRef.current = disabledItems;
  }, [disabledItems]);

  React.useEffect(() => {
    formsSectionRef.current = formsSection;
  }, [formsSection]);

  React.useEffect(() => {
    withPrivateTreeFolderRef.current = withPrivateTreeFolder;
  }, [withPrivateTreeFolder]);

  React.useEffect(() => {
    firstLoadRef.current = isFullLoadActive;
  }, [isFullLoadActive]);

  React.useEffect(() => {
    initRef.current = isInit;
  }, [isInit]);

  const getFileList = React.useCallback(
    async (sIndex: number) => {
      if ((requestRunning.current && sIndex > 0) || filesSettingsLoading)
        return;

      const requestId = ++requestIdRef.current;
      const isLatest = () => requestId === requestIdRef.current;

      requestRunning.current = true;
      setIsNextPageLoading(true);

      let startIndex =
        sIndex > 0 ? Math.max(0, sIndex - specialItemsCountRef.current) : 0;

      if (withCreate) {
        startIndex -= startIndex % 100;
      }

      const filterParams = filterParam
        ? getFilterParams(filterParam, extsWebEdited, applyFilterOption)
        : {};

      const id = selectedItemId ?? (isUserOnly ? "@my" : "");

      const setSettings = async (
        folderId: string | number,
        isErrorPath = false,
      ) => {
        if (
          initRef.current &&
          getRootData &&
          folderId !== "@my" &&
          !activeSpecialScope
        ) {
          // NOTE: folderId can be string but types cannot be fixed right now, using type assertion
          const folderInfoRes = await foldersApi.getFolderInfo({
            folderId: folderId as number,
          });

          if (!isLatest()) return;

          const folder = folderInfoRes.data.response!;

          const isArchive = folder.rootFolderType === FolderType.Archive;

          if (folder.rootFolderType === FolderType.TRASH || isArchive) {
            if (isRoomsOnly && getRoomList) {
              await getRoomList(0);
              onSetBaseFolderPath?.([]);
              const error = getFilesArchiveError(folder.title ?? "");
              toastr.error(error);

              requestRunning.current = false;
              finishContentLoading();
              return;
            }

            await getRootData();

            if (onSetBaseFolderPath && isArchive) {
              onSetBaseFolderPath?.([]);
              const error = getFilesArchiveError(folder.title ?? "");
              toastr.error(error);
            }
            requestRunning.current = false;
            finishContentLoading();
            return;
          }
        }

        const currentSearch = searchValue || "";

        let currentFolder: FolderContentDtoInteger;

        if (activeSpecialScope) {
          const url = buildScopedFolderUrl({
            folderId: activeSpecialScope.folderId,
            startIndex,
            count: PAGE_COUNT,
            search: currentSearch,
            filterParams,
            folderType: activeSpecialScope.folderType,
            withSubFolders,
          });

          const { response } = await apiClient.request<{
            response: FolderContentDtoInteger;
          }>(url);

          currentFolder = response;
        } else {
          // NOTE: folderId can be string but types cannot be fixed right now, using type assertion
          const folderRes = await foldersApi.getFolderByFolderId({
            folderId: folderId as number,
            filterType: filterParams.filterType,
            applyFilterOption: filterParams.applyFilterOption,
            extension: filterParams.extension,
            count: PAGE_COUNT,
            startIndex,
            filterValue: currentSearch,
            withSubFolders,
          });
          currentFolder = folderRes.data.response!;
        }

        if (!isLatest()) return;

        const { folders, files, total, count, pathParts, current } =
          currentFolder;

        setSelectedItemSecurity(current!.security!);

        const foldersList: TSelectorItem[] = convertFoldersToItems(
          (folders ?? []) as FolderDtoInteger[],
          disabledItemsRef.current,
          filterParam,
          disabledFolderType,
        );

        const filesList: TSelectorItem[] = convertFilesToItems(
          (files ?? []) as FileDtoInteger[],
          getIcon,
          filterParam,
          includedItems,
          disableBySecurity,
        );

        const itemList = [...foldersList, ...filesList];

        setHasNextPage(count === PAGE_COUNT);

        setSelectedTreeNode?.({
          ...current!,
          path: pathParts,
        } as FolderDtoInteger);

        const isInsideKnowledge = pathParts.some(
          (x: { folderType?: FolderType }) =>
            x.folderType === FolderType.Knowledge,
        );
        const isInsideResultStorage = pathParts.some(
          (x: { folderType?: FolderType }) =>
            x.folderType === FolderType.ResultStorage,
        );

        setIsInsideKnowledge(isInsideKnowledge);
        setIsInsideResultStorage(isInsideResultStorage);

        const roomPart = (
          pathParts as { id: number | string; roomType?: number }[]
        ).find((p) => typeof p.roomType !== "undefined");

        let isInsidePrivateRoom = false;
        if (roomPart) {
          if (current?.id === roomPart.id) {
            isInsidePrivateRoom = current?.private === true;
            privateRoomCacheRef.current.set(roomPart.id, isInsidePrivateRoom);
          } else if (privateRoomCacheRef.current.has(roomPart.id)) {
            isInsidePrivateRoom =
              privateRoomCacheRef.current.get(roomPart.id) ?? false;
          } else {
            try {
              const roomInfoRes = await foldersApi.getFolderInfo({
                folderId: roomPart.id as number,
              });
              isInsidePrivateRoom = roomInfoRes.data.response?.private === true;
              privateRoomCacheRef.current.set(roomPart.id, isInsidePrivateRoom);
            } catch {
              isInsidePrivateRoom = false;
            }

            if (!isLatest()) return;
          }
        }

        setIsInsidePrivateRoom(isInsidePrivateRoom);

        if (initRef.current) {
          let foundParentId = false;
          let currentFolderIndex = -1;

          const breadCrumbs: TBreadCrumb[] = pathParts.map(
            (
              {
                id: breadCrumbId,
                title,
                roomType,
              }: {
                id: number | string;
                title: string;
                roomType?: number;
              },
              index: number,
            ) => {
              if (!foundParentId && disabledItemsRef.current) {
                currentFolderIndex = disabledItemsRef.current.findIndex(
                  (x) => x === id,
                );
              }

              if (!foundParentId && currentFolderIndex !== -1) {
                foundParentId = true;
                setIsSelectedParentFolder(true);
              }

              const nextItem = pathParts[index + 1];

              return {
                label: title,
                id: breadCrumbId,
                isRoom:
                  roomsFolderId === id ||
                  (index === 0 && typeof nextItem?.roomType !== "undefined"),
                roomType,
                rootFolderType: current!.rootFolderType,
              };
            },
          );

          // breadCrumbs.forEach((item, idx) => {
          //   if (item.roomType) breadCrumbs[idx].isRoom = true;
          // });

          if (pinnedRootId != null) {
            const pinIndex = breadCrumbs.findIndex(
              (bc) => bc.id.toString() === pinnedRootId.toString(),
            );
            if (pinIndex > 0) breadCrumbs.splice(0, pinIndex);
          } else if (!isThirdParty && !isRoomsOnly && !isUserOnly) {
            breadCrumbs.unshift({ ...getDefaultBreadCrumb(t) });
          }

          // The Forms section is a client-only root that is not part of the
          // server path, so it is missing from pathParts. Re-insert it after
          // the root crumb so returning to it keeps searchArea=Forms.
          if (formsSectionRef.current && !isThirdParty) {
            const insertIndex = breadCrumbs.findIndex((bc) => +bc.id === 0) + 1;
            breadCrumbs.splice(insertIndex, 0, {
              label: t("Forms"),
              id: FORMS_SECTION_ID,
              isRoom: true,
              rootFolderType: FORMS_ROOT_FOLDER_TYPE as FolderType,
            });
          }

          // A private room sits under the rooms root on the server, but the
          // Rooms listing never returns it. Where the host lists the Private
          // section, the room's path starts there, so going one level up
          // lands on the list the room is in.
          if (
            withPrivateTreeFolderRef.current &&
            isInsidePrivateRoom &&
            roomPart &&
            !isThirdParty
          ) {
            const roomIndex = breadCrumbs.findIndex(
              (bc) => bc.id === roomPart.id,
            );
            if (roomIndex > 0 && breadCrumbs[roomIndex - 1].isRoom) {
              breadCrumbs[roomIndex - 1] = {
                label: t("Private"),
                id: PRIVATE_SECTION_ID,
                isRoom: true,
                rootFolderType: PRIVATE_ROOMS_ROOT_FOLDER_TYPE as FolderType,
              };
            }
          }

          onSetBaseFolderPath?.(isErrorPath ? [] : breadCrumbs);

          setBreadCrumbs(breadCrumbs);
          hideSectionLoader("breadcrumbs");
        }

        if (firstLoadRef.current || startIndex === 0) {
          const { security } = current!;

          // Decided from this response's path rather than the selector state,
          // which catches up a render later: the row would flash in, and
          // rebuilding getFileList would load the folder a second time.
          const withCreateItem =
            withCreate && security?.Create && !isCreateBlockedPath(pathParts);

          if (withCreateItem) {
            setTotal(total + 1);
            itemList.unshift({
              isCreateNewItem: true,
              label: t("NewFolder"),
              id: "create-folder-item",
              key: "create-folder-item",
              hotkey: "f",
              onCreateClick: () =>
                addInputItem(t("NewFolder"), React.createElement(FolderSvg)),
              onBackClick: () => {
                let isRooms = false;
                setBreadCrumbs((val) => {
                  const newVal = [...val];

                  const item = newVal.pop();

                  isRooms = !!item?.roomType;

                  return newVal;
                });

                if (isRooms) setSelectedItemType("rooms");

                setSelectedItemId(current!.parentId!);
              },
            });
          } else {
            setTotal(total);
          }

          if (startIndex === 0) specialItemsCountRef.current = 0;

          if (
            !activeSpecialScope &&
            current!.rootFolderType === FolderType.USER &&
            current!.parentId === 0 &&
            !searchValue &&
            startIndex === 0 &&
            (withRecentTreeFolder || withFavoritesTreeFolder)
          ) {
            const specialItems = buildSpecialFolderItems({
              section: "files",
              recentFolder,
              favoritesFolder,
              withRecent: withRecentTreeFolder,
              withFavorites: withFavoritesTreeFolder,
              // Scope filter for Recent/Favorites: keep My Documents content
              // only, so room files do not leak into this section.
              folderType: FolderType.USER,
              withSeparator: itemList.length > 0,
              t,
            });

            if (specialItems.length) {
              itemList.unshift(...specialItems);
              specialItemsCountRef.current = specialItems.length;
              const base = withCreateItem ? total + 1 : total;
              setTotal(base + specialItems.length);
            }
          }

          setItems(itemList);
        } else {
          setItems((prevState) => {
            if (prevState) return [...prevState, ...itemList];
            return [...itemList];
          });
        }
        onFilesLoadedRef.current?.(
          ((files ?? []) as FileDtoInteger[]).map(toSelectorFile),
          {
            folderId: current!.id!,
            roomId: roomPart?.id,
            isInsidePrivateRoom,
          },
        );
        setIsRoot(false);
        setIsInit(false);
        setIsNextPageLoading(false);
        finishFullLoad();
      };

      try {
        await setSettings(id);

        if (isLatest()) requestRunning.current = false;
      } catch (e) {
        if (!isLatest()) return;

        sessionStorage.removeItem("filesSelectorPath");
        if (isThirdParty && rootThirdPartyId) {
          try {
            await setSettings(rootThirdPartyId, true);
          } catch (fallbackError) {
            toastr.error(fallbackError as TData);
            // A fallback that loaded ends the page load itself; one that
            // failed would leave it on, and the Selector asks for no further
            // page while it is.
            if (isLatest()) setIsNextPageLoading(false);
          } finally {
            requestRunning.current = false;
            finishFullLoad();
          }

          toastr.error(e as TData);
          return;
        }

        if (isRoomsOnly && getRoomList) {
          try {
            await getRoomList(0, null, true, true);
          } catch (fallbackError) {
            toastr.error(fallbackError as TData);
          } finally {
            requestRunning.current = false;
            finishFullLoad();
          }

          toastr.error(e as TData);
          return;
        }

        requestRunning.current = false;

        // getRootData ends the page load itself; without it nothing would,
        // and the Selector asks for no further page while it is on.
        if (getRootData) getRootData();
        else setIsNextPageLoading(false);
        if (selectedItemId) setSelectedItemId("");

        if (onSetBaseFolderPath) {
          onSetBaseFolderPath([]);
        }
        finishFullLoad();
        toastr.error(e as TData);
      }
    },
    [
      foldersApi,
      apiClient,
      activeSpecialScope,
      recentFolder,
      favoritesFolder,
      withRecentTreeFolder,
      withFavoritesTreeFolder,
      filesSettingsLoading,
      setIsNextPageLoading,
      withCreate,
      searchValue,
      filterParam,
      selectedItemId,
      isUserOnly,
      extsWebEdited,
      getRootData,
      setSelectedItemSecurity,
      getIcon,
      setHasNextPage,
      setSelectedTreeNode,
      setIsRoot,
      setIsInit,
      finishFullLoad,
      finishContentLoading,
      isRoomsOnly,
      getRoomList,
      onSetBaseFolderPath,
      getFilesArchiveError,
      isThirdParty,
      setBreadCrumbs,
      hideSectionLoader,
      roomsFolderId,
      setIsSelectedParentFolder,
      setItems,
      setTotal,
      addInputItem,
      setSelectedItemType,
      setSelectedItemId,
      setIsInsideKnowledge,
      setIsInsideResultStorage,
      rootThirdPartyId,
      applyFilterOption,
      includedItems,
      disabledFolderType,
      disableBySecurity,
      t,
    ],
  );

  return { getFileList };
};

export default useFilesHelper;
