import React, { use } from "react";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  LoadersContext,
  LoadersContextProvider,
} from "../../utils/contexts/Loaders";
import { RoomsType } from "../../../enums";
import { PRIVATE_SECTION_ID } from "../../utils/constants";
import type { UseFilesHelpersProps } from "../FilesSelector.types";
import useFilesHelper from "./useFilesHelper";

const mocks = vi.hoisted(() => {
  const getFolderByFolderId = vi.fn();
  const getFolderInfo = vi.fn();

  // Stable across renders, as the real provider's clients are: the helper
  // memoizes getFileList on them.
  return {
    getFolderByFolderId,
    getFolderInfo,
    api: {
      foldersApi: { getFolderByFolderId, getFolderInfo },
      apiClient: { request: vi.fn() },
    },
  };
});

vi.mock("../../../providers/api", () => ({ useApi: () => mocks.api }));
vi.mock("../../../providers/api/ApiProvider", () => ({
  useApi: () => mocks.api,
}));
vi.mock("../../../components/toast", () => ({ toastr: { error: vi.fn() } }));

const ROOM_ID = 50;

const roomListing = {
  folders: [],
  files: [
    {
      id: 7,
      title: "5b802921-dfc8-4007-9619-e604c0be4972.docx",
      fileExst: ".docx",
      encrypted: true,
      viewUrl: "https://portal/file/7",
      security: {},
    },
  ],
  total: 1,
  count: 1,
  pathParts: [
    { id: 2002, title: "Rooms" },
    { id: ROOM_ID, title: "Pirate room", roomType: 5 },
  ],
  current: { id: ROOM_ID, private: true, security: {} },
};

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <LoadersContextProvider>{children}</LoadersContextProvider>
);

const setup = (props: Partial<UseFilesHelpersProps> = {}) =>
  renderHook(
    () => ({
      loaders: use(LoadersContext),
      files: useFilesHelper({
        setBreadCrumbs: vi.fn(),
        setIsSelectedParentFolder: vi.fn(),
        setHasNextPage: vi.fn(),
        setTotal: vi.fn(),
        setItems: vi.fn(),
        selectedItemId: ROOM_ID,
        setIsRoot: vi.fn(),
        setIsInit: vi.fn(),
        disabledItems: [],
        setSelectedItemSecurity: vi.fn(),
        isThirdParty: false,
        setSelectedTreeNode: vi.fn(),
        isRoomsOnly: false,
        getFilesArchiveError: () => "error",
        getRootData: vi.fn(async () => {}),
        isInit: false,
        withCreate: false,
        setSelectedItemId: vi.fn(),
        setSelectedItemType: vi.fn(),
        setIsInsideKnowledge: vi.fn(),
        setIsInsideResultStorage: vi.fn(),
        setIsInsidePrivateRoom: vi.fn(),
        ...props,
      }),
    }),
    { wrapper },
  );

describe("useFilesHelper", () => {
  beforeEach(() => {
    mocks.getFolderByFolderId.mockReset();
    mocks.getFolderInfo.mockReset();
  });

  // The Selector asks for no further page while isNextPageLoading is set.
  it("ends the page load when the third-party fallback fails too", async () => {
    mocks.getFolderByFolderId.mockRejectedValue(new Error("request failed"));

    const { result } = setup({
      selectedItemId: 5,
      isThirdParty: true,
      rootThirdPartyId: "third-party-root",
    });

    await act(async () => {
      await result.current.files.getFileList(0);
    });

    expect(mocks.getFolderByFolderId).toHaveBeenCalledTimes(2);
    expect(result.current.loaders.isNextPageLoading).toBe(false);
  });

  it("ends the page load when the folder fails and no root loader is given", async () => {
    mocks.getFolderByFolderId.mockRejectedValue(new Error("request failed"));

    const { result } = setup({ selectedItemId: 5, getRootData: undefined });

    await act(async () => {
      await result.current.files.getFileList(0);
    });

    expect(result.current.loaders.isNextPageLoading).toBe(false);
  });

  it("hands the loaded files and their private room to onFilesLoaded", async () => {
    mocks.getFolderByFolderId.mockResolvedValue({
      data: { response: roomListing },
    });
    const onFilesLoaded = vi.fn();

    const { result } = setup({ onFilesLoaded });
    await act(async () => {
      await result.current.files.getFileList(0);
    });

    expect(onFilesLoaded).toHaveBeenCalledTimes(1);
    expect(onFilesLoaded).toHaveBeenCalledWith(
      [
        {
          id: 7,
          title: "5b802921-dfc8-4007-9619-e604c0be4972.docx",
          fileExst: ".docx",
          encrypted: true,
          viewUrl: "https://portal/file/7",
        },
      ],
      { folderId: ROOM_ID, roomId: ROOM_ID, isInsidePrivateRoom: true },
    );
    expect(mocks.getFolderInfo).not.toHaveBeenCalled();
  });

  const crumbIds = (setBreadCrumbs: ReturnType<typeof vi.fn>) =>
    (setBreadCrumbs.mock.calls.at(-1)?.[0] as { id: number | string }[]).map(
      (crumb) => crumb.id,
    );

  it("starts the path of a private room at the Private entry where the host lists it", async () => {
    mocks.getFolderByFolderId.mockResolvedValue({
      data: { response: roomListing },
    });
    // On its first load the helper reads the folder's own info before the list.
    mocks.getFolderInfo.mockResolvedValue({
      data: { response: { id: ROOM_ID, rootFolderType: 14, private: true } },
    });
    const setBreadCrumbs = vi.fn();
    const { result } = setup({
      isInit: true,
      withPrivateTreeFolder: true,
      setBreadCrumbs,
    });

    await act(async () => {
      await result.current.files.getFileList(0);
    });

    expect(crumbIds(setBreadCrumbs)).toEqual([0, PRIVATE_SECTION_ID, ROOM_ID]);
  });

  it("keeps the Rooms root in the path of a private room by default", async () => {
    mocks.getFolderByFolderId.mockResolvedValue({
      data: { response: roomListing },
    });
    // On its first load the helper reads the folder's own info before the list.
    mocks.getFolderInfo.mockResolvedValue({
      data: { response: { id: ROOM_ID, rootFolderType: 14, private: true } },
    });
    const setBreadCrumbs = vi.fn();
    const { result } = setup({ isInit: true, setBreadCrumbs });

    await act(async () => {
      await result.current.files.getFileList(0);
    });

    expect(crumbIds(setBreadCrumbs)).toEqual([0, 2002, ROOM_ID]);
  });
});

describe("useFilesHelper New folder row", () => {
  beforeEach(() => {
    mocks.getFolderByFolderId.mockReset();
    mocks.getFolderInfo.mockReset();
  });

  const listing = (roomType: number, nested = false) => ({
    folders: [],
    files: [],
    total: 0,
    count: 0,
    pathParts: [
      { id: 2002, title: "Rooms" },
      { id: ROOM_ID, title: "Room", roomType },
      ...(nested ? [{ id: 60, title: "Folder" }] : []),
    ],
    current: {
      id: nested ? 60 : ROOM_ID,
      parentId: nested ? ROOM_ID : 2002,
      security: { Create: true },
    },
  });

  // The first list the selector renders, with nothing re-requested after it.
  const loadItems = async (response: ReturnType<typeof listing>) => {
    mocks.getFolderByFolderId.mockResolvedValue({ data: { response } });
    const setItems = vi.fn();
    const { result } = setup({ withCreate: true, setItems });

    await act(async () => {
      await result.current.files.getFileList(0);
    });

    expect(mocks.getFolderByFolderId).toHaveBeenCalledTimes(1);
    return setItems.mock.calls.at(-1)?.[0] as { isCreateNewItem?: boolean }[];
  };

  const hasNewFolder = (items: { isCreateNewItem?: boolean }[]) =>
    items.some((item) => item.isCreateNewItem);

  it("offers it in an ordinary room", async () => {
    expect(hasNewFolder(await loadItems(listing(RoomsType.CustomRoom)))).toBe(
      true,
    );
  });

  it.each([
    ["a skill set", RoomsType.InstructionsRoom],
    ["a knowledge base", RoomsType.KnowledgeRoom],
  ])("leaves it out of %s and its folders", async (_, roomType) => {
    expect(hasNewFolder(await loadItems(listing(roomType)))).toBe(false);
    mocks.getFolderByFolderId.mockReset();
    expect(hasNewFolder(await loadItems(listing(roomType, true)))).toBe(false);
  });
});
