import type { FC, SVGProps } from "react";
import classNames from "classnames";

import type { ImageOverrides } from "@onlyoffice/ai-chat";

import CrossIcon from "../../../assets/icons/16/cross.react.svg";
import CopyIcon from "../../../assets/icons/16/copy.react.svg";
import DownloadIcon from "../../../assets/icons/16/download.react.svg";
import TrashIcon from "../../../assets/icons/16/trash.react.svg";
import RefreshIcon from "../../../assets/icons/16/refresh.react.svg";
import VerticalDotsIcon from "../../../assets/icons/16/vertical-dots.react.svg";
import PenEditIcon from "../../../assets/icons/12/pen-edit.react.svg";
import PencilIcon from "../../../assets/pencil.react.svg";
import SaveIcon from "../../../assets/icons/16/download-file.svg";
import PlusIcon from "../../../assets/icons/16/plus.svg";
import PromptIcon from "../../../assets/icons/16/prompt.svg";
import ArrowUpIcon from "../../../assets/icons/16/upgrade.react.svg";
import ClearIcon from "../../../assets/icons/16/clear.react.svg";
import ChatIcon from "../../../assets/icons/16/chat.react.svg";
import DropdownIcon from "../../../assets/triangle.down.react.svg";
import ArrowDownIcon from "../../../assets/icons/16/output-tokens.svg";
import CodeIcon from "../../../assets/icons/16/code.react.svg";
import RoomsIcon from "../../../assets/icons/16/catalog.rooms.react.svg";
import FolderIcon from "../../../assets/icons/16/catalog.folder.react.svg";
import SkillSetsIcon from "../../../assets/icons/16/catalog.skill-sets.react.svg";
import KnowledgeBasesIcon from "../../../assets/icons/16/catalog.knowledge-bases.react.svg";
import WebSearchIcon from "../../../assets/icons/16/web-search.react.svg";
import DataSourcesIcon from "../../../assets/icons/16/data-sources.react.svg";
import EyeIcon from "../../../assets/eye.react.svg";
import EyeOffIcon from "../../../assets/eye.off.react.svg";

import styles from "./Icon.module.scss";

// The widget renders a component override as `<Icon size className />` and
// drops everything else (color/width/height). Adapt a DocSpace SVG to that
// contract: map `size` onto width/height and attach the recolor class.

const getSize = (size?: number): number | undefined => {
  if (!size) return undefined;

  if (size >= 20) return 16;

  return size;
};

const makeIcon = (
  Svg: FC<SVGProps<SVGSVGElement>>,
  // Extra class for glyphs that have to carry their own color (see `.tertiary`).
  colorClassName?: string,
): FC<{ size?: number; className?: string }> =>
  function ChatIcon({ size, className }) {
    return (
      <Svg
        width={getSize(size)}
        height={getSize(size)}
        className={classNames(styles.icon, colorClassName, className)}
      />
    );
  };

// DocSpace icons for the widget's UI-control glyphs. Only controls with a
// clean single-shape DocSpace equivalent are remapped; file-format and
// AI-capability glyphs, plus controls with no neutral equivalent
// (search/settings/send), keep the widget defaults.
export const imageOverrides: ImageOverrides = {
  "btn-close": makeIcon(CrossIcon),
  "btn-close.small": makeIcon(CrossIcon),
  "clear.search": makeIcon(CrossIcon),
  "btn-copy": makeIcon(CopyIcon),
  "btn-download": makeIcon(DownloadIcon),
  "btn-remove": makeIcon(TrashIcon),
  "btn-reset": makeIcon(RefreshIcon),
  more: makeIcon(VerticalDotsIcon),
  "btn-more.small": makeIcon(VerticalDotsIcon),
  // The outlined pencil of the DocSpace menus: it sits beside the outlined
  // copy glyph under a message, where the filled 12px pen looked out of place.
  "btn-edit": makeIcon(PencilIcon),
  "btn-rename": makeIcon(PenEditIcon),
  "btn-save": makeIcon(SaveIcon),
  "btn-save.small": makeIcon(SaveIcon),
  "btn-attach.small": makeIcon(PlusIcon),
  "btn-prompt": makeIcon(PromptIcon),
  send: makeIcon(ArrowUpIcon),
  "btn-clear": makeIcon(ClearIcon),
  "btn-open": makeIcon(ChatIcon),
  arrow: makeIcon(DropdownIcon),
  "dropdown-toggle": makeIcon(ArrowDownIcon),
  // Tool-call header in the thread. The widget draws its own stroked glyph
  // colored with `--text-tertiary`; DocSpace has the same `</>` mark, so use it
  // and reproduce that color through `.tertiary`.
  code: makeIcon(CodeIcon, styles.tertiary),
  // The composer's context picker (with `hideContextClouds` the widget
  // draws it as a room) and the room rows inside it: the rooms glyph of the
  // DocSpace catalog.
  "btn-room": makeIcon(RoomsIcon),
  // No "documents": it is the file-format image of every text document (the
  // chip of an attached file draws it), not a knowledge base's - those rows
  // use "source-knowledge".
  // The connected context folder chip: the folder glyph of the catalog.
  folder: makeIcon(FolderIcon),
  // The sources of the composer's "+" menu and of the source chips. The
  // widget's own glyphs are line icons (stroke and fill="none" on the root
  // <svg>, nothing on the paths); its menu rows paint every path without its
  // own paint with `fill`, which fills those outlines in. Skill sets,
  // knowledge bases and the context folder take the glyphs of the DocSpace
  // catalog; web search and data sources have no DocSpace glyph, so they get
  // the widget's shapes with the stroke on each path, which recolors cleanly.
  "source-skills": makeIcon(SkillSetsIcon),
  "source-knowledge": makeIcon(KnowledgeBasesIcon),
  "source-context": makeIcon(FolderIcon),
  "source-web-search": makeIcon(WebSearchIcon),
  "source-data": makeIcon(DataSourcesIcon),
  eye: makeIcon(EyeIcon),
  "eye.closed": makeIcon(EyeOffIcon),
};
