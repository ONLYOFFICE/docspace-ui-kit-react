import React from "react";

import type {
  TFilesSelectorSectionFile,
  TSelectedFileInfo,
} from "../FilesSelector.types";
import { getSectionFile } from "../FilesSelector.utils";

const NO_FILES: Record<string, TFilesSelectorSectionFile[]> = {};

/** The files picked in the open section; every section keeps its own ones. */
const useSectionFiles = (sectionId?: string, isMultiSelect?: boolean) => {
  const [tickedFiles, setTickedFiles] = React.useState(NO_FILES);

  const resetSectionFiles = React.useCallback(
    () => setTickedFiles(NO_FILES),
    [],
  );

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
      const file = getSectionFile(selectedFileInfo);
      const ticked = (isMultiSelect && tickedFiles[sectionId ?? ""]) || [];

      // A double click submits before its own tick is rendered.
      return file && !ticked.some(({ id }) => id === file.id)
        ? [...ticked, file]
        : ticked;
    },
    [isMultiSelect, sectionId, tickedFiles],
  );

  return { getSectionFiles, toggleSectionFile, resetSectionFiles };
};

export default useSectionFiles;
