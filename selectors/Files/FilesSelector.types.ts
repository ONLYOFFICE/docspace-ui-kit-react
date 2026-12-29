import type {
  FileDtoInteger,
  FolderDtoInteger,
  FolderType as SdkFolderType,
  FileType,
  FilesSettingsDto,
  FileEntryDtoIntegerAllOfSecurity,
} from "@onlyoffice/docspace-api-sdk";
export type {
  FilesSettingsDto,
  FolderDtoInteger,
  SdkFolderType,
  FileEntryDtoIntegerAllOfSecurity,
};

import type {
  TSelectorItem,
  TBreadCrumb,
  TInfoBar,
  TSelectorHeader,
  SpecialFolderScope,
} from "../../components/selector";
import type {
  WithFlag,
  Nullable,
  TFolderTypeValue as FolderType,
  TRoomTypeValue as RoomType,
} from "../../types";
import type {
  ApplyFilterOption,
  SearchArea,
} from "@onlyoffice/docspace-api-sdk";
import type { DeviceType } from "../../enums";
import type { TGetIcon } from "../utils/types";
import type { TRoomTypeValue } from "../../types";

/** A file of the list, as `resolveItemTitle` and `onFilesLoaded` see it. */
export type TFilesSelectorFile = {
  id: number | string;
  /** The title the server sent, extension included. */
  title: string;
  /** Extension including the dot. */
  fileExst?: string;
  /** Whether the file is end-to-end encrypted. */
  encrypted?: boolean;
  /** The file's download URL. */
  viewUrl?: string;
};

/** Where the files handed to `onFilesLoaded` sit. */
export type TFilesSelectorLoadedFiles = {
  /** The folder whose contents loaded. */
  folderId: number | string;
  /** The room on the folder's path, if the folder lies in one. */
  roomId?: number | string;
  /** Whether that room is a private (end-to-end encrypted) room. */
  isInsidePrivateRoom: boolean;
};

/** A folder or a file listed in a host's section. */
export type TFilesSelectorSectionEntry = {
  /** Unique within its section, among the folders or among the files. */
  id: number | string;
  /** The name, a file's one with its extension. */
  label: string;
  /** Whether it is a file: it can be picked where the selector picks files, with `filterParam`. */
  isFile?: boolean;
  /** Whether it is greyed out: the folder cannot be opened, the file cannot be picked. */
  isDisabled?: boolean;
  /** URL of the picture shown instead of the folder or file icon. */
  icon?: string;
};

/** A file picked in a section. */
export type TFilesSelectorSectionFile = Pick<
  TFilesSelectorSectionEntry,
  "id" | "label"
>;

/** Which rows of a section to load. */
export type TFilesSelectorSectionRequest = {
  /** The open folder; undefined at the top level of the section. */
  folderId?: number | string;
  /** The text in the search field; empty when there is none. */
  search: string;
  /** How many rows of the folder are already loaded. */
  startIndex: number;
};

export type TFilesSelectorSectionPage = {
  items: TFilesSelectorSectionEntry[];
  /** Whether to ask for more rows when the list is scrolled to the end. */
  hasNextPage?: boolean;
  /**
   * Whether the open folder cannot be picked, only passed through. A picked
   * file can still be submitted.
   */
  isSubmitDisabled?: boolean;
  /** Whether `createFolder` is not offered in the open folder. */
  isCreateDisabled?: boolean;
};

/** A section of the host at the root of the selector, such as an outside storage. */
export type TFilesSelectorSection = {
  /** Unique among the sections. */
  id: string;
  label: string;
  /**
   * Icon of the row, 16px. Drawn with `currentColor`, it takes the colour of the
   * selector's own icons. A new icon alone shows when the root is opened again.
   */
  icon: React.ReactElement;
  /**
   * Loads the rows of a folder. A rejection shows its error. A folder that
   * failed to open also returns the user to the root; after a failed search or
   * next page the rows already loaded stay.
   */
  getItems: (
    request: TFilesSelectorSectionRequest,
  ) => Promise<TFilesSelectorSectionPage>;
  /**
   * Creates a folder in the open one and returns it. When set, the list starts
   * with the "New folder" row; a rejection shows its error.
   */
  createFolder?: (folder: {
    folderId?: number | string;
    title: string;
  }) => Promise<TFilesSelectorSectionEntry>;
  /**
   * Called instead of the selector's `onSubmit` for a folder of the section, or
   * for the `files` picked in it. The submit button stays busy until it settles,
   * and the host closes the selector. A rejection shows its error.
   */
  onSubmit: (selection: {
    folderId?: number | string;
    folderTitle: string;
    /**
     * The files picked in the section, with `isMultiSelect` in its other
     * folders too; empty when the open folder is submitted.
     */
    files: TFilesSelectorSectionFile[];
    /** The text of the footer input. */
    fileName: string;
    /** Whether the footer checkbox is on. */
    isChecked: boolean;
  }) => void | Promise<void>;
};

/** A section, or a folder of it when `folderId` is set. */
export type TSectionScope = {
  sectionId: string;
  folderId?: number | string;
};

export type TCreateDefineRoom = {
  label: string;
  type: RoomType;
};

export type FormPropsType = {
  message: string;
  isRoomFormAccessible: boolean;
};

export interface UseRootHelperProps {
  setBreadCrumbs: React.Dispatch<React.SetStateAction<TBreadCrumb[]>>;
  setTotal: React.Dispatch<React.SetStateAction<number>>;
  setItems: React.Dispatch<React.SetStateAction<TSelectorItem[]>>;

  setHasNextPage: React.Dispatch<React.SetStateAction<boolean>>;

  setIsInit: (value: boolean) => void;
  treeFolders?: FolderDtoInteger[];
  withRecentTreeFolder?: boolean;
  withFavoritesTreeFolder?: boolean;
  withAIRoomsTreeFolder?: boolean;
  withRoomsTreeFolder?: boolean;
  withFormsTreeFolder?: boolean;
  withPrivateTreeFolder?: boolean;
  extraSections?: TFilesSelectorSection[];
  isUserOnly?: boolean;
  setRecentFolder?: (folder?: FolderDtoInteger) => void;
  setFavoritesFolder?: (folder?: FolderDtoInteger) => void;
}

export type UseSectionHelperProps = {
  /** The open section. */
  section?: TFilesSelectorSection;
  /** The open folder of the section, null outside the sections. */
  sectionScope: TSectionScope | null;
  searchValue?: string;
  filterParam?: string | number;

  setItems: React.Dispatch<React.SetStateAction<TSelectorItem[]>>;
  setTotal: (value: number) => void;
  setHasNextPage: (value: boolean) => void;
  setIsRoot: (value: boolean) => void;
  setIsInit: (value: boolean) => void;
  onLoadError: () => void;
};

export type UseSocketHelperProps = {
  setItems: React.Dispatch<React.SetStateAction<TSelectorItem[]>>;
  setBreadCrumbs?: React.Dispatch<React.SetStateAction<TBreadCrumb[]>>;
  setTotal: React.Dispatch<React.SetStateAction<number>>;
  disabledItems: (string | number)[];
  disabledFolderType?: FolderType;
  filterParam?: string;
  withCreate?: boolean;
  disableBySecurity?: string;
};

export type UseRoomsHelperProps = TUseInputItemHelper & {
  searchValue?: string;
  disableThirdParty?: boolean;
  isRoomsOnly: boolean;
  roomType?: RoomType | RoomType[];
  excludeItems?: (number | string | undefined)[];
  isInit: boolean;
  createDefineRoomLabel?: string;
  createDefineRoomType?: RoomType;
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
    React.SetStateAction<
      | FileEntryDtoIntegerAllOfSecurity
      | FileEntryDtoIntegerAllOfSecurity
      | FileEntryDtoIntegerAllOfSecurity
      | undefined
    >
  >;
  searchArea?: SearchArea;
};

export type UseFilesHelpersProps = {
  roomsFolderId?: number;
  setBreadCrumbs: React.Dispatch<React.SetStateAction<TBreadCrumb[]>>;
  setIsSelectedParentFolder: (value: boolean) => void;
  setHasNextPage: (value: boolean) => void;
  setTotal: (value: number) => void;
  setItems: React.Dispatch<React.SetStateAction<TSelectorItem[]>>;
  selectedItemId: string | number | undefined;
  setIsRoot: (value: boolean) => void;
  setIsInit: (value: boolean) => void;
  searchValue?: string;
  disabledItems: (string | number)[];
  disabledFolderType?: FolderType;
  pinnedRootId?: number | string;
  includedItems?: (string | number)[];
  setSelectedItemSecurity: (
    value: FileEntryDtoIntegerAllOfSecurity | FileEntryDtoIntegerAllOfSecurity,
  ) => void;
  isThirdParty: boolean;
  setSelectedTreeNode: (treeNode: FolderDtoInteger) => void;
  filterParam?: string | number;
  getRootData?: () => Promise<void>;
  onSetBaseFolderPath?: (
    value: number | string | undefined | TBreadCrumb[],
  ) => void;
  isRoomsOnly: boolean;
  isUserOnly?: boolean;
  rootThirdPartyId?: string;
  getRoomList?: (
    startIndex: number,
    search?: string | null,
    isInit?: boolean,
    isErrorPath?: boolean,
  ) => Promise<void>;

  getFilesArchiveError: (name: string) => string;
  isInit: boolean;
  withCreate: boolean;
  shareKey?: string;
  setSelectedItemId: (value: number | string) => void;
  setSelectedItemType: (value?: "rooms" | "files") => void;

  withInit?: boolean;

  setIsInsideKnowledge: (value: boolean) => void;
  setIsInsideResultStorage: (value: boolean) => void;
  setIsInsidePrivateRoom: (value: boolean) => void;

  applyFilterOption?: ApplyFilterOption;

  disableBySecurity?: string;
  withSubFolders?: boolean;

  recentFolder?: FolderDtoInteger | null;
  favoritesFolder?: FolderDtoInteger | null;
  withRecentTreeFolder?: boolean;
  withFavoritesTreeFolder?: boolean;
  activeSpecialScope?: SpecialFolderScope | null;
  formsSection?: boolean;
  /** The host lists the "Private" section, so a private room's path starts at it. */
  withPrivateTreeFolder?: boolean;
  onFilesLoaded?: (
    files: TFilesSelectorFile[],
    context: TFilesSelectorLoadedFiles,
  ) => void;
};

export type TUseInputItemHelper = {
  withCreate?: boolean;
  selectedItemId?: string | number | undefined;
  setItems?: React.Dispatch<React.SetStateAction<TSelectorItem[]>>;
};

export type TSelectedFileInfo = {
  id: number | string;
  title: string;
  path?: string[] | undefined;
  fileExst?: string | undefined;
  fileType?: FileType | undefined;
  inPublic?: boolean | undefined;
} | null;

export type TFilesSelectorInit = WithFlag<
  "withInit",
  {
    withInit: true;
    initTotal: number;
    initHasNextPage: boolean;
    initItems: FolderDtoInteger[] | (FolderDtoInteger | FileDtoInteger)[];
    initBreadCrumbs: TBreadCrumb[];
    initSelectedItemType: "rooms" | "files";
    initSelectedItemId: string | number;
    initSearchValue?: Nullable<string>;
  }
>;

export type FilesSelectorProps = TInfoBar &
  TSelectorHeader &
  TFilesSelectorInit &
  (
    | {
        getIcon: TGetIcon;
        filesSettings?: FilesSettingsDto;
      }
    | { getIcon?: never; filesSettings: FilesSettingsDto }
  ) & {
    disabledItems: (string | number)[];
    disabledFolderType?: FolderType;
    isRoomDisabled?: (room: FolderDtoInteger) => boolean;
    pinnedRootId?: number | string;
    includedItems?: (string | number)[];
    filterParam?: string | number;
    withoutBackButton: boolean;
    withBreadCrumbs: boolean;
    withSearch: boolean;
    cancelButtonLabel: string;
    shareKey?: string;

    treeFolders?: FolderDtoInteger[];
    withRecentTreeFolder?: boolean;
    withFavoritesTreeFolder?: boolean;
    /**
     * Lists the "AI rooms" section (Instructions and Knowledge rooms, never AI
     * projects) at the root, when the portal serves it. On by default; with
     * `roomsSectionTypes` it keeps only the AI types named there and moves
     * them out of the Rooms section.
     */
    withAIRoomsTreeFolder?: boolean;
    withRoomsTreeFolder?: boolean;
    withFormsTreeFolder?: boolean;
    /**
     * Lists the "Private" section at the root, off the Rooms root: private
     * rooms are never part of the Rooms listing. Off by default; a host turns
     * it on where a private room may be picked. The section offers no room
     * creation and no Recent / Favorites rows.
     */
    withPrivateTreeFolder?: boolean;
    /**
     * The room types the Rooms section lists when no `roomType` is given.
     * Defaults to the ordinary rooms; pass Instructions or Knowledge rooms
     * too when the selection can land there.
     */
    roomsSectionTypes?: TRoomTypeValue[];
    /**
     * The host's own sections, listed at the root after the portal's ones. The
     * host supplies their folders and handles the submit; `onSubmit`,
     * `getIsDisabled`, `onSelectItem`, `resolveItemTitle` and `withCreate` do
     * not apply inside them, a section offers a new folder by its own
     * `createFolder`. A section keeps the files ticked in it apart from the
     * portal's ones and from the other sections'.
     */
    extraSections?: TFilesSelectorSection[];

    onSetBaseFolderPath?: (
      value: number | string | undefined | TBreadCrumb[],
    ) => void;
    isUserOnly?: boolean;
    openRoot?: boolean;
    roomType?: RoomType | RoomType[];
    isRoomsOnly: boolean;
    isThirdParty: boolean;
    rootThirdPartyId?: string;
    roomsFolderId?: number;
    currentFolderId: number | string;
    parentId?: number | string;
    rootFolderType: FolderType;
    folderIsShared?: boolean;
    onCancel: () => void;
    onSubmit: (
      selectedItemId: string | number | undefined,
      folderTitle: string,
      isPublic: boolean,
      breadCrumbs: TBreadCrumb[],
      fileName: string,
      isChecked: boolean,
      selectedTreeNode: FolderDtoInteger,
      selectedFileInfo: TSelectedFileInfo,
      isInsideKnowledge?: boolean,
      isInsideResultStorage?: boolean,
      isInsidePrivateRoom?: boolean,
    ) => void | Promise<void>;
    getIsDisabled: (
      isLoading: boolean,
      isSelectedParentFolder: boolean,
      selectedItemId: string | number | undefined,
      selectedItemType: "rooms" | "files" | undefined,
      isRoot: boolean,
      selectedItemSecurity:
        | FileEntryDtoIntegerAllOfSecurity
        | FileEntryDtoIntegerAllOfSecurity
        | FileEntryDtoIntegerAllOfSecurity
        | undefined,
      selectedFileInfo: TSelectedFileInfo,
      isDisabledFolder?: boolean,
      isInsideKnowledge?: boolean,
      isInsideResultStorage?: boolean,
      isInsidePrivateRoom?: boolean,
    ) => boolean;
    setIsDataReady?: (value: boolean) => void;
    submitButtonLabel: string;
    withCancelButton: boolean;
    withFooterInput: boolean;
    withFooterCheckbox: boolean;
    footerInputHeader: string;
    currentFooterInputValue: string;
    footerCheckboxLabel: string;
    descriptionText: string;
    submitButtonId?: string;
    cancelButtonId?: string;
    embedded?: boolean;
    isPanelVisible: boolean;
    currentDeviceType: DeviceType;
    getFilesArchiveError: (name: string) => string;

    withCreate: boolean;
    createDefineRoomLabel?: string;
    createDefineRoomType?: RoomType;
    /** Disables the Public room type in the create-room dropdown */
    disabledCreatePublicRoom?: boolean;
    formProps?: FormPropsType;
    withPadding?: boolean;
    checkCreating?: boolean;

    applyFilterOption?: ApplyFilterOption;

    isMultiSelect?: boolean;
    onSelectItem?: (item: TSelectorItem) => void;
    /**
     * With `isMultiSelect`, gives every folder below the root a checkbox:
     * the box ticks the folder, a click on the row still opens it. Ticked
     * folders stay ticked across navigation and are reported through
     * `onFolderToggle`; `onSubmit` keeps reporting the folder that is open.
     */
    withFolderSelection?: boolean;
    /**
     * A folder's checkbox was ticked or cleared (`item.isSelected` is its
     * state before the click). `breadCrumbs` is the path of the folder that
     * is open, i.e. where the ticked folder sits.
     */
    onFolderToggle?: (item: TSelectorItem, breadCrumbs: TBreadCrumb[]) => void;
    isPortalView?: boolean;
    maxSelectedItems?: number;
    renderInPortal?: boolean;
    disableBySecurity?: string;
    folderFormValidation?: RegExp;
    withSubFolders?: boolean;

    /**
     * The title to show for a file instead of the one the server sent, such
     * as the decrypted name of an end-to-end encrypted file. Return undefined
     * to keep the server's title. Called for every file row on each render,
     * so keep it pure and cheap. The shown title is also what `onSubmit`
     * receives as the selected file's title; search and sorting still work on
     * the server's titles.
     */
    resolveItemTitle?: (file: TFilesSelectorFile) => string | undefined;
    /**
     * Change it when the titles `resolveItemTitle` returns have changed, so
     * the rows already on screen are redrawn without a new request.
     */
    itemTitlesVersion?: number;
    /**
     * Called with the files of each page of a folder once that page has
     * loaded, and where they sit, so the host can prepare their titles.
     */
    onFilesLoaded?: (
      files: TFilesSelectorFile[],
      context: TFilesSelectorLoadedFiles,
    ) => void;
  };
