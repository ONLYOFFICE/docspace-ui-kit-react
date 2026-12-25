import { FolderType } from "@onlyoffice/docspace-api-sdk";

import { RoomsType } from "../../../enums";

export const SHOW_LOADER_TIMER = 200;

export const MIN_LOADER_TIMER = 500;

export const PAGE_COUNT = 100;

export const DEFAULT_FILE_EXTS = "file";

/**
 * Root folder type of the "Forms" section. It must not be confused with
 * FolderType.FillingFormsRoom, which is the type of an individual form filling
 * room rather than the section that lists them.
 */
export const FORMS_ROOT_FOLDER_TYPE = FolderType.Forms;

/** Synthetic id of the client-side "Forms" root item in the selector tree. */
export const FORMS_SECTION_ID = "forms-section";

/** Search area that lists form filling rooms (SearchArea.Forms). */
export const FORMS_SEARCH_AREA = "Forms";

/**
 * Search area that lists the Instructions and Knowledge rooms
 * (SearchArea.AiHub): the server keeps them under their own root, never in
 * the Rooms section.
 */
export const AI_HUB_SEARCH_AREA = "AiHub";

/** Root folder type of the "AI rooms" section. */
export const AI_HUB_ROOT_FOLDER_TYPE = FolderType.AiHub;

/** Root folder type of the "Private" section. */
export const PRIVATE_ROOMS_ROOT_FOLDER_TYPE = FolderType.PrivateRooms;

/** Synthetic id of the client-side "Private" root item in the selector tree. */
export const PRIVATE_SECTION_ID = "private-section";

/**
 * Search area that lists private rooms (SearchArea.PrivateRooms): the server
 * keeps them under the Rooms root but leaves them out of the Rooms listing.
 */
export const PRIVATE_ROOMS_SEARCH_AREA = "PrivateRooms";

/**
 * The room types the "AI rooms" section of a selector lists: the Instructions
 * and Knowledge rooms. AI projects are left out - they hold no files.
 */
export const AI_ROOMS_SECTION_TYPES = [
  RoomsType.InstructionsRoom,
  RoomsType.KnowledgeRoom,
];

/**
 * Folder types of the rooms that make up the "Rooms" section, for the
 * folderType scope filter of the Recent/Favorites aggregates.
 *
 * Mirrors ROOMS_SECTION_FOLDER_TYPES in the client package: form filling rooms
 * belong to the "Forms" section and the AI room types to the "AI rooms" and
 * "AI Projects" sections, so both are left out. VirtualRooms = 14 is the root that holds all of them and would leak
 * those two sections back in, so it is not a member either.
 */
export const ROOMS_SECTION_FOLDER_TYPES = [
  FolderType.EditingRoom,
  FolderType.CustomRoom,
  FolderType.PublicRoom,
  FolderType.VirtualDataRoom,
];
