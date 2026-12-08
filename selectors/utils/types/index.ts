import type {
  FolderDtoInteger,
  FileEntryDtoIntegerAllOfSecurity,
  SearchArea,
} from "@onlyoffice/docspace-api-sdk";
import type {
  TFolderTypeValue as FolderType,
  TRoomTypeValue as RoomType,
} from "../../../types";

import type { TSelectorItem, TBreadCrumb } from "../../../components/selector";

export type TUseInputItemHelper = {
  withCreate?: boolean;
  selectedItemId?: string | number | undefined;
  setItems?: React.Dispatch<React.SetStateAction<TSelectorItem[]>>;
};

export type TGetIcon = (
  size: number,
  fileExst: string,
) => React.FC<React.SVGProps<SVGSVGElement>> | string | null;

export type UseRoomsHelperProps = TUseInputItemHelper & {
  searchValue?: string;
  searchArea?: SearchArea | string;
  disableThirdParty?: boolean;
  isRoomsOnly: boolean;
  roomType?: RoomType | RoomType[];
  formsSection?: boolean;
  /**
   * The "Private" section is open: the listing asks for the PrivateRooms
   * search area and offers no room creation and no Recent / Favorites rows.
   */
  privateSection?: boolean;
  /**
   * The room types the Rooms section lists when no `roomType` is given.
   * Defaults to the ordinary rooms; a host adds Instructions or Knowledge
   * rooms when what it carries can land there.
   */
  roomsSectionTypes?: RoomType[];
  /**
   * Set while the "AI rooms" section is open: the room types it lists. The
   * listing then asks for the AiHub search area and offers no room creation.
   */
  aiRoomsSectionTypes?: RoomType[];
  excludeItems?: (number | string | undefined)[];
  isInit: boolean;
  createDefineRoomLabel?: string;
  createDefineRoomType?: RoomType;
  /** Disables the Public room type in the create-room dropdown */
  disabledCreatePublicRoom?: boolean;
  onSetBaseFolderPath?: (
    value: number | string | undefined | TBreadCrumb[],
  ) => void;
  getRootData?: () => Promise<void>;
  subscribe: (id: number) => void;
  withInit?: boolean;
  setIsInit: (value: boolean) => void;
  setBreadCrumbs?: React.Dispatch<React.SetStateAction<TBreadCrumb[]>>;
  setHasNextPage: (value: boolean) => void;
  setTotal: (value: number) => void;
  setIsRoot?: (value: boolean) => void;
  setSelectedItemType?: React.Dispatch<
    React.SetStateAction<"rooms" | "files" | undefined>
  >;
  setSelectedItemSecurity?: React.Dispatch<
    React.SetStateAction<FileEntryDtoIntegerAllOfSecurity | undefined>
  >;
  setSelectedTreeNode?: React.Dispatch<React.SetStateAction<FolderDtoInteger>>;
  isRoomDisabled?: (room: FolderDtoInteger) => boolean;
  getRoomIcon?: (room: FolderDtoInteger) => React.ReactElement | undefined;
  /** Receives a failed room-list request in place of the error toast. */
  onLoadError?: (error: unknown) => void;
  /** The hint shown on a disabled room (`disabledText`); read for every room, used for the disabled ones. */
  getRoomDisabledText?: (room: FolderDtoInteger) => string | undefined;
  recentFolder?: FolderDtoInteger | null;
  favoritesFolder?: FolderDtoInteger | null;
  withRecentTreeFolder?: boolean;
  withFavoritesTreeFolder?: boolean;
};

export type UseAgentsHelperProps = TUseInputItemHelper & {
  searchValue?: string;
  onCreateAIAgent?: () => void;
  // isRoomsOnly: boolean;
  excludeItems?: (number | string | undefined)[];
  isInit: boolean;
  createDefineLabel?: string;
  onSetBaseFolderPath?: (
    value: number | string | undefined | TBreadCrumb[],
  ) => void;
  getRootData?: () => Promise<void>;
  subscribe: (id: number) => void;
  withInit?: boolean;
  setIsInit: (value: boolean) => void;
  setBreadCrumbs?: React.Dispatch<React.SetStateAction<TBreadCrumb[]>>;
  setHasNextPage: (value: boolean) => void;
  setTotal: (value: number) => void;
  setIsRoot?: (value: boolean) => void;
  setSelectedItemType?: React.Dispatch<
    React.SetStateAction<"rooms" | "files" | undefined>
  >;
  setSelectedItemSecurity?: React.Dispatch<
    React.SetStateAction<FileEntryDtoIntegerAllOfSecurity | undefined>
  >;
  setSelectedTreeNode?: React.Dispatch<React.SetStateAction<FolderDtoInteger>>;
  disableBySecurity?: string;
  recentFolder?: FolderDtoInteger | null;
  favoritesFolder?: FolderDtoInteger | null;
  withRecentTreeFolder?: boolean;
  withFavoritesTreeFolder?: boolean;
};

export type UseSocketHelperProps = {
  setItems: React.Dispatch<React.SetStateAction<TSelectorItem[]>>;
  setBreadCrumbs?: React.Dispatch<React.SetStateAction<TBreadCrumb[]>>;
  setTotal: React.Dispatch<React.SetStateAction<number>>;
  disabledItems: (string | number)[];
  disabledFolderType?: FolderType;
  filterParam?: string | number;
  disableBySecurity?: string;
  isRoomDisabled?: (room: FolderDtoInteger) => boolean;
  getRoomIcon?: (room: FolderDtoInteger) => React.ReactElement | undefined;
};
