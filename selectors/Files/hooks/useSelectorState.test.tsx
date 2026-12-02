import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  FolderType,
  type FolderDtoInteger,
} from "@onlyoffice/docspace-api-sdk";

import { RoomsType } from "../../../enums";
import useSelectorState from "./useSelectorState";

const getWithCreate = (
  path: { folderType?: FolderType; roomType?: number }[],
) => {
  const { result } = renderHook(() =>
    useSelectorState({ withCreate: true, disabledItems: [] }),
  );
  const node: FolderDtoInteger & { path: typeof path } = { id: 5, path };

  act(() => {
    result.current.setSelectedTreeNode(node);
  });

  return result.current.withCreateState;
};

describe("useSelectorState withCreateState", () => {
  it("keeps creation in an ordinary room", () => {
    expect(
      getWithCreate([
        { folderType: FolderType.VirtualRooms },
        { roomType: RoomsType.CustomRoom },
      ]),
    ).toBe(true);
  });

  it("turns creation off inside a Knowledge folder", () => {
    expect(getWithCreate([{ folderType: FolderType.Knowledge }])).toBe(false);
  });

  it("turns creation off inside a skill set", () => {
    expect(getWithCreate([{ roomType: RoomsType.InstructionsRoom }])).toBe(
      false,
    );
  });

  it("turns creation off inside a knowledge base", () => {
    expect(getWithCreate([{ roomType: RoomsType.KnowledgeRoom }])).toBe(false);
  });
});
