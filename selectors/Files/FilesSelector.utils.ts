import React from "react";

import {
  ApplyFilterOption,
  FilterType,
  FolderType,
} from "@onlyoffice/docspace-api-sdk";
import type { FileDtoInteger } from "@onlyoffice/docspace-api-sdk";
import { FilesSelectorFilterTypes, RoomsType } from "../../enums";
import { TEMPLATE_GALLERY_FORMATS } from "../../constants";
import type { TSelectorItem } from "../../components/selector";
import { getTitleWithoutExtension } from "../../utils/getTitleWithoutExtension";
import FolderSvg from "../../assets/icons/32/folder.svg";
import { DEFAULT_FILE_EXTS } from "../utils/constants";
import type {
  TFilesSelectorFile,
  TFilesSelectorSection,
  TFilesSelectorSectionEntry,
  TFilesSelectorSectionFile,
  TSectionScope,
  TSelectedFileInfo,
} from "./FilesSelector.types";

const SECTION_ROW_PREFIX = "section:";
const SECTION_FILE_ROW_PREFIX = "section-file:";

type TGetFileIcon = (
  fileExst: string,
) => React.FC<React.SVGProps<SVGSVGElement>> | string | null;

/**
 * Id of a row of a host's section. The host's own ids may repeat the ids of
 * portal folders or of another section, so they never reach the list as is.
 */
export const getSectionRowId = ({ sectionId, folderId }: TSectionScope) =>
  `${SECTION_ROW_PREFIX}${JSON.stringify(
    folderId === undefined ? [sectionId] : [sectionId, folderId],
  )}`;

export const parseSectionRowId = (
  id: string | number | undefined,
): TSectionScope | null => {
  if (typeof id !== "string" || !id.startsWith(SECTION_ROW_PREFIX)) return null;

  const [sectionId, folderId] = JSON.parse(id.slice(SECTION_ROW_PREFIX.length));

  return { sectionId, folderId };
};

/** The file picked in a section, null for a file of the portal. */
export const getSectionFile = (
  file: TSelectedFileInfo,
): TFilesSelectorSectionFile | null => {
  if (typeof file?.id !== "string") return null;
  if (!file.id.startsWith(SECTION_FILE_ROW_PREFIX)) return null;

  const [, id] = JSON.parse(file.id.slice(SECTION_FILE_ROW_PREFIX.length));

  return { id, label: `${file.title}${file.fileExst ?? ""}` };
};

const toSectionRow = (scope: TSectionScope, row: Partial<TSelectorItem>) => {
  const id = getSectionRowId(scope);

  return {
    ...row,
    id,
    key: id,
    isFolder: true,
    disableMultiSelect: true,
  } as TSelectorItem;
};

// An svg right inside the avatar is repainted in the avatar's own colour, so
// the host's icon is kept one level deeper.
const wrapSectionIcon = (icon: React.ReactElement) =>
  React.createElement("span", { style: { display: "flex" } }, icon);

export const convertSectionsToItems = (
  sections: TFilesSelectorSection[] = [],
): TSelectorItem[] =>
  sections.map(({ id, label, icon }) =>
    toSectionRow({ sectionId: id }, { label, avatar: wrapSectionIcon(icon) }),
  );

/** The root's rows with the host's sections as they are now. */
export const updateSectionRows = (
  items: TSelectorItem[],
  sections?: TFilesSelectorSection[],
): TSelectorItem[] => {
  const isSection = ({ id }: TSelectorItem) => !!parseSectionRowId(id);
  const rows = convertSectionsToItems(sections);
  const listed = items.filter(isSection);

  const isSame =
    rows.length === listed.length &&
    rows.every(
      ({ id, label }, i) => id === listed[i].id && label === listed[i].label,
    );

  return isSame ? items : [...items.filter((i) => !isSection(i)), ...rows];
};

const toSectionFileRow = (
  sectionId: string,
  { id, label: title, icon, isDisabled }: TFilesSelectorSectionEntry,
  getIcon: TGetFileIcon,
  filterParam?: string | number,
) => {
  // As the portal's files: greyed out in a selector that picks folders.
  const picksFiles = !!filterParam && filterParam !== FilterType.FoldersOnly;
  const rowId = `${SECTION_FILE_ROW_PREFIX}${JSON.stringify([sectionId, id])}`;
  const fileExst = title.match(/.(\.[^.\s]+)$/)?.[1] ?? "";

  const row: Partial<TSelectorItem> = {
    id: rowId,
    key: rowId,
    label: getTitleWithoutExtension({ title, fileExst }, false),
    fileExst,
    icon:
      icon ?? getIcon(fileExst.toLowerCase() || DEFAULT_FILE_EXTS) ?? undefined,
    isDisabled: isDisabled || !picksFiles,
  };

  return row as TSelectorItem;
};

export const convertSectionEntriesToItems = (
  sectionId: string,
  entries: TFilesSelectorSectionEntry[],
  getIcon: TGetFileIcon,
  filterParam?: string | number,
): TSelectorItem[] =>
  entries.map((entry) =>
    entry.isFile
      ? toSectionFileRow(sectionId, entry, getIcon, filterParam)
      : toSectionRow(
          { sectionId, folderId: entry.id },
          {
            label: entry.label,
            icon: entry.icon ?? FolderSvg,
            isDisabled: entry.isDisabled,
          },
        ),
  );

export const getFilterParams = (
  filterParam: string | number,
  extsWebEdited: string[],
  applyFilterOption?: ApplyFilterOption,
): {
  filterType?: FilterType;
  extension?: string;
  applyFilterOption?: ApplyFilterOption;
} => {
  const result: {
    filterType?: FilterType;
    extension?: string;
    applyFilterOption?: ApplyFilterOption;
  } = {
    applyFilterOption: applyFilterOption,
  };

  switch (filterParam) {
    case FilesSelectorFilterTypes.DOCX:
      result.extension = FilesSelectorFilterTypes.DOCX;
      break;

    case FilesSelectorFilterTypes.IMG:
      result.filterType = FilterType.ImagesOnly;
      break;

    case FilesSelectorFilterTypes.BackupOnly:
      result.extension = "gz,tar";
      break;

    case FilesSelectorFilterTypes.XLSX:
      result.extension = FilesSelectorFilterTypes.XLSX;
      break;

    case FilesSelectorFilterTypes.PDF:
    case FilterType.Pdf:
      result.filterType = FilterType.Pdf;
      break;

    case FilterType.DocumentsOnly:
      result.filterType = FilterType.DocumentsOnly;
      break;

    case FilterType.DiagramsOnly:
      result.filterType = FilterType.DiagramsOnly;
      break;

    case FilesSelectorFilterTypes.PDFForm:
    case FilterType.PdfForm:
      result.filterType = FilterType.PdfForm;
      break;

    case FilesSelectorFilterTypes.PPTX:
      result.extension = FilesSelectorFilterTypes.PPTX;
      break;

    case FilterType.PresentationsOnly:
      result.filterType = FilterType.PresentationsOnly;
      break;

    case FilterType.SpreadsheetsOnly:
      result.filterType = FilterType.SpreadsheetsOnly;
      break;

    case FilterType.ImagesOnly:
      result.filterType = FilterType.ImagesOnly;
      break;

    case FilterType.MediaOnly:
      result.filterType = FilterType.MediaOnly;
      break;

    case FilterType.ArchiveOnly:
      result.filterType = FilterType.ArchiveOnly;
      break;

    case FilterType.FoldersOnly:
      result.filterType = FilterType.FoldersOnly;
      break;

    case FilterType.FilesOnly:
      result.filterType = FilterType.FilesOnly;
      break;

    case FilesSelectorFilterTypes.ALL:
      result.applyFilterOption = ApplyFilterOption.All;
      result.filterType = FilterType.None;
      break;

    case "EditorSupportedTypes":
      result.extension = extsWebEdited
        .map((extension) => extension.slice(1))
        .join(",");
      break;

    case "TemplateGalleryTypes":
      result.extension = TEMPLATE_GALLERY_FORMATS.map((extension) =>
        extension.slice(1),
      ).join(",");
      break;

    default:
      result.extension = filterParam.toString();
      break;
  }

  return result;
};

/** One entry of a folder's `pathParts`, with the fields the checks below read. */
export type TPathPart = { folderType?: FolderType; roomType?: number };

/**
 * Whether the folder at the end of `path` takes no new folder: anything in a
 * Knowledge or Result storage folder, a skill set or a knowledge base.
 */
export const isCreateBlockedPath = (path: TPathPart[] = []): boolean =>
  path.some(
    (part) =>
      part.folderType === FolderType.Knowledge ||
      part.folderType === FolderType.ResultStorage ||
      part.roomType === RoomsType.InstructionsRoom ||
      part.roomType === RoomsType.KnowledgeRoom,
  );

/** A file of the server's folder listing, as the host callbacks see it. */
export const toSelectorFile = (file: FileDtoInteger): TFilesSelectorFile => ({
  id: file.id!,
  title: file.title ?? "",
  fileExst: file.fileExst ?? undefined,
  encrypted: file.encrypted ?? undefined,
  viewUrl: file.viewUrl ?? undefined,
});

/**
 * The rows with the titles `resolveItemTitle` supplies for files. Folders,
 * rooms and files it leaves undefined keep their own titles.
 */
export const applyResolvedTitles = (
  items: TSelectorItem[],
  resolveItemTitle?: (file: TFilesSelectorFile) => string | undefined,
): TSelectorItem[] => {
  if (!resolveItemTitle) return items;

  return items.map((item) => {
    if (item.isFolder || item.fileExst === undefined) return item;
    if (getSectionFile({ id: item.id!, title: item.label })) return item;

    const title = (item as { title?: string }).title ?? item.label;
    const resolved = resolveItemTitle({
      id: item.id!,
      title,
      fileExst: item.fileExst,
      encrypted: item.encrypted,
      viewUrl: item.viewUrl,
    });
    if (!resolved || resolved === title) return item;

    return {
      ...item,
      title: resolved,
      label: getTitleWithoutExtension(
        { title: resolved, fileExst: item.fileExst },
        false,
      ),
    } as TSelectorItem;
  });
};
