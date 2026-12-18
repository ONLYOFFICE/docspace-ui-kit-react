import React, { use } from "react";

import {
  RoomType as ApiRoomType,
  StorageFilter,
  FolderType,
  type RoomType as RoomTypeEnum,
  type FolderDtoInteger,
  type SearchArea,
} from "@onlyoffice/docspace-api-sdk";
import { useApi } from "../../../providers/api";
import type { TRoomTypeValue } from "../../../types";
import { RoomsTypeValues } from "../../../utils/common";
import { RoomsType } from "../../../enums";
import RoomType from "../../../components/room-type";
import { Tooltip } from "../../../components/tooltip";
import type { TSelectorItem, TBreadCrumb } from "../../../components/selector";
import { toastr, type TData } from "../../../components/toast";

import { LoadersContext } from "../contexts/Loaders";

import {
  PAGE_COUNT,
  FORMS_SEARCH_AREA,
  AI_HUB_SEARCH_AREA,
  PRIVATE_ROOMS_SEARCH_AREA,
  ROOMS_SECTION_FOLDER_TYPES,
} from "../constants";
import type { UseRoomsHelperProps } from "../types";
import { useCommonTranslation } from "../../../utils/i18n";
import {
  convertRoomsToItems,
  getDefaultBreadCrumb,
  buildSpecialFolderItems,
} from "..";

import useInputItemHelper from "./useInputItemHelper";

const useRoomsHelper = ({
  setHasNextPage,
  setTotal,
  setItems,
  setBreadCrumbs,
  setIsRoot,
  onSetBaseFolderPath,

  searchValue,
  searchArea,
  roomType,
  formsSection,
  privateSection,
  roomsSectionTypes,
  aiRoomsSectionTypes,
  isRoomsOnly,

  isInit,
  setIsInit,
  withCreate,
  disabledCreatePublicRoom,
  disableThirdParty,
  excludeItems,
  createDefineRoomLabel,
  createDefineRoomType,
  getRootData,
  setSelectedItemType,
  subscribe,
  setSelectedItemSecurity,
  setSelectedTreeNode,
  isRoomDisabled,
  getRoomDisabledText,
  getRoomIcon,
  onLoadError,

  recentFolder,
  favoritesFolder,
  withRecentTreeFolder,
  withFavoritesTreeFolder,
}: UseRoomsHelperProps) => {
  const t = useCommonTranslation();
  const {
    setIsNextPageLoading,
    hideSectionLoader,
    finishFullLoad,

    isFullLoadActive,
  } = use(LoadersContext);

  const { roomsApi } = useApi();

  const { addInputItem } = useInputItemHelper({ withCreate, setItems });

  const requestRunning = React.useRef(false);
  const requestIdRef = React.useRef(0);
  const initRef = React.useRef(isInit);
  const firstLoadRef = React.useRef(isFullLoadActive);
  const specialItemsCountRef = React.useRef(0);

  React.useEffect(() => {
    firstLoadRef.current = isFullLoadActive;
  }, [isFullLoadActive]);

  React.useEffect(() => {
    initRef.current = isInit;
  }, [isInit]);

  const onLoadErrorRef = React.useRef(onLoadError);

  React.useEffect(() => {
    onLoadErrorRef.current = onLoadError;
  }, [onLoadError]);

  // The type dropdown only opens outside the Forms section (a forms-scoped
  // listing gets createRoomType and creates the room straight away), so it is
  // the menu of the Rooms section: it offers the rooms that live there. Form
  // filling rooms belong to the Forms section, and a skill set, a knowledge
  // base and an agent to the AI section, where each is created.
  const createDropDownItems = React.useMemo(() => {
    return RoomsTypeValues.filter(
      (value) =>
        value !== RoomsType.FormRoom &&
        value !== RoomsType.InstructionsRoom &&
        value !== RoomsType.KnowledgeRoom &&
        value !== RoomsType.AiProjectRoom,
    ).map((value) => {
      const isPublicRoomDisabled =
        !!disabledCreatePublicRoom && value === ApiRoomType.PublicRoom;

      const onClick = () => {
        if (isPublicRoomDisabled) return;

        addInputItem("", "", value as RoomTypeEnum, t("EnterName"));
      };

      const roomTypeElement = (
        <RoomType
          key={value}
          roomType={value}
          selectedId={value}
          type="dropdownItem"
          isOpen={false}
          disabledPublicRoom={disabledCreatePublicRoom}
          onClick={onClick}
        />
      );

      if (!isPublicRoomDisabled) return roomTypeElement;

      const tooltipId = `create-room-type-disabled-${value}`;

      return (
        <div key={value} id={tooltipId}>
          {roomTypeElement}
          <Tooltip
            id={`${tooltipId}-instance`}
            anchorSelect={`#${tooltipId}`}
            place="bottom"
            float
            getContent={() => t("PublicRoomCreationDisabled")}
          />
        </div>
      );
    });
  }, [addInputItem, disabledCreatePublicRoom, t]);

  const getRoomList = React.useCallback(
    async (sIndex: number) => {
      if (requestRunning.current && sIndex > 0) return;

      const requestId = ++requestIdRef.current;
      const isLatest = () => requestId === requestIdRef.current;

      requestRunning.current = true;
      setIsNextPageLoading(true);

      try {
        let startIndex =
          sIndex > 0 ? Math.max(0, sIndex - specialItemsCountRef.current) : 0;

        if (withCreate) {
          startIndex -= startIndex % 100;
        }

        const filterValue = searchValue || "";

        let typeFilter: RoomTypeEnum[] | undefined;

        if (roomType || createDefineRoomType) {
          const types: TRoomTypeValue[] = roomType
            ? Array.isArray(roomType)
              ? [...roomType]
              : [roomType]
            : [];
          if (createDefineRoomType && !types.includes(createDefineRoomType)) {
            types.push(createDefineRoomType);
          }
          // The server takes every room type; only the SDK enum lags behind.
          typeFilter = types.length > 0 ? (types as RoomTypeEnum[]) : undefined;
        }

        // The "AI rooms" section: its types make the listing ask for the AiHub
        // search area below.
        if (!typeFilter && aiRoomsSectionTypes) {
          typeFilter = aiRoomsSectionTypes as RoomTypeEnum[];
        }

        // The "Private" section is told apart by the search area alone: a
        // private room has an ordinary room type.
        if (!typeFilter && !privateSection && formsSection !== undefined) {
          // The Rooms section lists the ordinary rooms unless the host names
          // the types itself (it adds Instructions or Knowledge rooms when its
          // selection can land there). Form filling rooms live in the Forms
          // section, an Instructions room takes Markdown only, a Knowledge
          // room takes the vectorized formats only and an AI project holds no
          // files. The list comes from our own enum: the SDK's lacks the AI
          // types.
          typeFilter = formsSection
            ? [ApiRoomType.FillingFormsRoom]
            : ((roomsSectionTypes ??
                RoomsTypeValues.filter(
                  (value) =>
                    value !== RoomsType.FormRoom &&
                    value !== RoomsType.InstructionsRoom &&
                    value !== RoomsType.KnowledgeRoom &&
                    value !== RoomsType.AiProjectRoom,
                )) as RoomTypeEnum[]);
        }

        // Form filling rooms live only in the Forms section, so a listing scoped
        // to them must ask for that search area - otherwise the server looks
        // inside the Rooms section and returns nothing.
        const isFormRoomOnlyFilter =
          !!typeFilter &&
          typeFilter.length > 0 &&
          typeFilter.every((value) => value === ApiRoomType.FillingFormsRoom);

        // Instructions and Knowledge rooms live under their own root ("AI
        // rooms"), so a listing scoped to them asks for that search area too.
        const isAiHubOnlyFilter =
          !!typeFilter &&
          typeFilter.length > 0 &&
          typeFilter.every(
            (value) =>
              (value as number) === RoomsType.InstructionsRoom ||
              (value as number) === RoomsType.KnowledgeRoom,
          );

        const effectiveSearchArea = searchArea
          ? (searchArea as SearchArea)
          : privateSection
            ? (PRIVATE_ROOMS_SEARCH_AREA as unknown as SearchArea)
            : formsSection || isFormRoomOnlyFilter
              ? (FORMS_SEARCH_AREA as unknown as SearchArea)
              : isAiHubOnlyFilter
                ? (AI_HUB_SEARCH_AREA as unknown as SearchArea)
                : undefined;

        const res = await roomsApi.getRoomsFolder({
          type: typeFilter,
          searchArea: effectiveSearchArea,
          storageFilter: disableThirdParty ? StorageFilter.Internal : undefined,
          count: PAGE_COUNT,
          startIndex,
          filterValue,
        });

        if (!isLatest()) return;

        const roomsFromApi = res.data.response!;

        const { folders, total, count, current } = roomsFromApi;

        if (initRef.current) {
          const { title, id } = current!;

          if (isRoomsOnly) subscribe(id!);

          const breadCrumbs: TBreadCrumb[] = [
            { label: title!, id: id!, isRoom: true },
          ];

          if (!isRoomsOnly) breadCrumbs.unshift({ ...getDefaultBreadCrumb(t) });

          onSetBaseFolderPath?.(breadCrumbs);

          setBreadCrumbs?.(breadCrumbs);

          hideSectionLoader("breadcrumbs");
        }

        const itemList: TSelectorItem[] = convertRoomsToItems(
          folders ?? [],
          t,
          isRoomDisabled,
          getRoomDisabledText,
          getRoomIcon,
        ).filter((x) => (excludeItems ? !excludeItems.includes(x.id) : true));

        setHasNextPage(count === PAGE_COUNT);

        setSelectedItemSecurity?.(current!.security!);

        setSelectedTreeNode?.({
          ...current!,
          path: roomsFromApi.pathParts,
        } as FolderDtoInteger);

        if (firstLoadRef.current || startIndex === 0) {
          const { security } = current!;

          // No room creation in the AI rooms and Private sections.
          const withCreateItem =
            withCreate &&
            security?.Create &&
            !aiRoomsSectionTypes &&
            !privateSection;

          if (withCreateItem) {
            setTotal(total + 1);
            const createRoomType =
              createDefineRoomType ??
              (formsSection ? ApiRoomType.FillingFormsRoom : undefined);
            const createItem: TSelectorItem = {
              isCreateNewItem: true,
              label: createDefineRoomLabel ?? t("NewRoom"),
              id: "create-room-item",
              key: "create-room-item",
              hotkey: "r",
              isRoomsOnly,
              createDefineRoomType: createRoomType,
              dropDownItems: createRoomType ? undefined : createDropDownItems,

              onBackClick: () => {
                setIsRoot?.(true);
                setSelectedItemType?.(undefined);
                setBreadCrumbs?.((val) => {
                  const newVal = [...val];

                  newVal.pop();

                  return newVal;
                });
                getRootData?.();
              },
            };

            if (createRoomType) {
              createItem.onCreateClick = () =>
                addInputItem("", "", createRoomType, createDefineRoomLabel);
            }

            itemList.unshift(createItem);
          } else {
            setTotal(total);
          }

          if (startIndex === 0) specialItemsCountRef.current = 0;

          if (
            startIndex === 0 &&
            !searchValue &&
            !aiRoomsSectionTypes &&
            !privateSection &&
            (withRecentTreeFolder || withFavoritesTreeFolder)
          ) {
            const specialItems = buildSpecialFolderItems({
              section: formsSection ? "forms" : "rooms",
              recentFolder,
              favoritesFolder,
              withRecent: withRecentTreeFolder,
              withFavorites: withFavoritesTreeFolder,
              // Scope filter for Recent/Favorites: the types of the rooms to
              // keep, not the root section - so this stays FillingFormsRoom (15)
              // for Forms, and the room types making up the Rooms section (not
              // VirtualRooms, which would leak form-filling and AI rooms back in).
              folderType: formsSection
                ? FolderType.FillingFormsRoom
                : ROOMS_SECTION_FOLDER_TYPES,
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

          setItems?.(itemList);
        } else {
          setItems?.((prevState) => {
            if (prevState) return [...prevState, ...itemList];
            return [...itemList];
          });
        }

        setIsRoot?.(false);
        setIsInit(false);
      } catch (error) {
        if (!isLatest()) return;

        if (onLoadErrorRef.current) onLoadErrorRef.current(error);
        else toastr.error(error as TData);
      } finally {
        if (isLatest()) {
          requestRunning.current = false;
          setIsNextPageLoading(false);
          // Also ends the content refresh; skipping it on the error path would
          // leave the skeleton on screen and hideSectionLoader a permanent no-op
          finishFullLoad();
        }
      }
    },
    [
      roomsApi,
      searchValue,
      createDefineRoomType,
      setHasNextPage,
      setSelectedItemSecurity,
      setIsRoot,
      setIsInit,
      setIsNextPageLoading,
      roomType,
      formsSection,
      privateSection,
      roomsSectionTypes,
      aiRoomsSectionTypes,
      isRoomsOnly,
      subscribe,
      onSetBaseFolderPath,
      setBreadCrumbs,
      hideSectionLoader,
      withCreate,
      setItems,
      setTotal,
      createDefineRoomLabel,
      createDropDownItems,
      setSelectedItemType,
      getRootData,
      addInputItem,
      searchArea,
      disableThirdParty,
      excludeItems,
      setSelectedTreeNode,
      t,
      recentFolder,
      favoritesFolder,
      withRecentTreeFolder,
      withFavoritesTreeFolder,
      isRoomDisabled,
      getRoomDisabledText,
      getRoomIcon,
      finishFullLoad,
    ],
  );

  return { getRoomList };
};

export default useRoomsHelper;
