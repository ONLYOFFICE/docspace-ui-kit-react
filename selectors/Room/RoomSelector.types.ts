import type { FolderDtoInteger } from "@onlyoffice/docspace-api-sdk";

import type { TRoomTypeValue as RoomType, WithFlag } from "../../types";
import type {
  TSelectorCancelButton,
  TSelectorHeader,
  TSelectorItem,
  TSelectorWithAside,
} from "../../components/selector";

import type { SearchArea } from "@onlyoffice/docspace-api-sdk";

export type TInitValue = WithFlag<
  "withInit",
  {
    withInit: true;
    initItems: FolderDtoInteger[];
    initTotal: number;
    initHasNextPage: boolean;
    initSearchValue?: string;
  }
>;

export type RoomSelectorProps = TSelectorHeader &
  TSelectorCancelButton &
  TSelectorWithAside & {
    id?: string;
    className?: string;
    style?: React.CSSProperties;

    isMultiSelect: boolean;

    onSubmit: (items: TSelectorItem[]) => void | Promise<void>;
    isForms?: boolean;
    roomType?: RoomType | RoomType[];
    searchArea?: SearchArea | string;
    excludeItems?: (number | string | undefined)[];
    /** Largest number of rooms that may be ticked at once (multi-select). */
    maxSelectedItems?: number;
    /** Called when a room is ticked past `maxSelectedItems`; see Selector. */
    onSelectLimitReached?: () => void;
    /** Lists a room but greys it out, with `getRoomDisabledText` as the hint on it. */
    isRoomDisabled?: (room: FolderDtoInteger) => boolean;
    getRoomDisabledText?: (room: FolderDtoInteger) => string | undefined;
    /**
     * The icon a room's row is drawn with in place of the room's own logo
     * (picture, cover or coloured initials); `undefined` keeps the logo.
     */
    getRoomIcon?: (room: FolderDtoInteger) => React.ReactElement | undefined;
    /** Receives a failed room-list request in place of the error toast, so the host can react to it (a sign-out, for one). */
    onLoadError?: (error: unknown) => void;
    setIsDataReady?: (value: boolean) => void;
    submitButtonLabel?: string;

    disableThirdParty?: boolean;

    withPadding?: boolean;
    withSearch?: boolean;
    withCreate?: boolean;
    createDefineRoomLabel?: string;
    createDefineRoomType?: RoomType;
    /** Disables the Public room type in the create-room dropdown */
    disabledCreatePublicRoom?: boolean;

    emptyScreenHeader?: string;
    emptyScreenDescription?: string;

    /** When true, sorts items so that selectedItems appear at the beginning of the list */
    sortSelectedFirst?: boolean;
    /** When true, disables submit button until selection changes from initial state (for grouping panel) */
    disableSubmitUntilChanged?: boolean;
    selectedItems?: TSelectorItem[];
    disableFirstFetch?: boolean;
    forceIsMultiSelect?: boolean;
  } & TInitValue;
