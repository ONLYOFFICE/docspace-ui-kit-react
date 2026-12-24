import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FolderType,
  type FolderDtoInteger,
} from "@onlyoffice/docspace-api-sdk";

import { DeviceType } from "../../enums";
import type {
  FilesSelectorProps,
  TFilesSelectorSection,
} from "./FilesSelector.types";

const mocks = vi.hoisted(() => ({
  api: { foldersApi: {}, filesApi: {}, roomsApi: {}, apiClient: {} },
}));

vi.mock("../../providers/api/ApiProvider", () => ({
  useApi: () => mocks.api,
}));

vi.mock("../../providers/api", () => ({ useApi: () => mocks.api }));

const { default: FilesSelector } = await import("./index");

const props = {
  isPanelVisible: true,
  embedded: true,
  openRoot: true,
  currentFolderId: "",
  rootFolderType: FolderType.USER,
  currentDeviceType: DeviceType.desktop,
  disabledItems: [],
  isRoomsOnly: false,
  isThirdParty: false,
  treeFolders: [
    { id: 1, parentId: 0, rootFolderType: FolderType.USER, security: {} },
  ] as FolderDtoInteger[],
  withBreadCrumbs: true,
  withSearch: true,
  withFormsTreeFolder: false,
  getIcon: () => "",
  getIsDisabled: () => true,
  getFilesArchiveError: () => "",
  onSubmit: vi.fn(),
  onCancel: vi.fn(),
} as unknown as FilesSelectorProps;

const createFolder = vi.fn<NonNullable<TFilesSelectorSection["createFolder"]>>(
  async ({ title }) => ({ id: "new", label: title }),
);

const crm: TFilesSelectorSection = {
  id: "crm",
  label: "CRM",
  icon: <i />,
  getItems: async ({ folderId }) => ({
    items: folderId
      ? [{ id: "q1", label: "Q1" }]
      : [{ id: "d", label: "Deals" }],
  }),
  createFolder,
  onSubmit: () => {},
};

const row = (label: string) => screen.findByRole("option", { name: label });

const click = async (label: string) => {
  const target = await row(label);
  await act(async () => {
    fireEvent.click(target);
  });
};

// With the real list, whose rows are memoized and keep their first handlers.
describe("<FilesSelector /> host sections in the real list", () => {
  beforeEach(() => {
    // jsdom reports zero heights, and the virtualized list draws no rows then.
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(700);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates a folder in the folder that is open, not in the one opened first", async () => {
    render(<FilesSelector {...props} extraSections={[crm]} />);

    await click("CRM");
    await click("Deals");
    await row("Q1");

    await click("New folder");
    const accept = await screen.findByTestId("selector_new_item_accept");
    await act(async () => {
      fireEvent.click(accept.parentElement!);
    });

    await waitFor(() => expect(createFolder).toHaveBeenCalledOnce());
    expect(createFolder.mock.calls[0][0].folderId).toBe("d");
  });
});
