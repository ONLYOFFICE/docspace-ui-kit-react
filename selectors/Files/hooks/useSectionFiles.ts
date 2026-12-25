import React from "react";

import type {
  TFilesSelectorSectionFile,
  TSelectedFileInfo,
} from "../FilesSelector.types";
import { getSectionFile } from "../FilesSelector.utils";

/** The files picked in the open section; every section keeps its own ones. */
const useSectionFiles = (sectionId?: string, isMultiSelect?: boolean) => {
  const [tickedFiles, setTickedFiles] = React.useState<
    Record<string, TFilesSelectorSectionFile[]>
  >({});

  const toggleSectionFile = React.useCallback(
    (file: TFilesSelectorSectionFile, isTicked: boolean) => {
      if (!isMultiSelect || !sectionId) return;

      setTickedFiles((value) => {
        const rest = (value[sectionId] ?? []).filter(
          ({ id }) => id !== file.id,
        );

        return { ...value, [sectionId]: isTicked ? [...rest, file] : rest };
      });
    },
    [isMultiSelect, sectionId],
  );

  const getSectionFiles = React.useCallback(
    (selectedFileInfo: TSelectedFileInfo) => {
      if (isMultiSelect) return tickedFiles[sectionId ?? ""] ?? [];

      const file = getSectionFile(selectedFileInfo);

      return file ? [file] : [];
    },
    [isMultiSelect, sectionId, tickedFiles],
  );

  return { getSectionFiles, toggleSectionFile };
};

export default useSectionFiles;
