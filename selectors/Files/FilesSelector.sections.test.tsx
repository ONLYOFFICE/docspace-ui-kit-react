import React from "react";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  FilterType,
  FolderType,
  type FolderDtoInteger,
} from "@onlyoffice/docspace-api-sdk";

import type {
  SelectorProps,
  TBreadCrumb,
  TSelectorItem,
} from "../../components/selector";
import { DeviceType } from "../../enums";
import type {
  FilesSelectorProps,
  TFilesSelectorSection,
  TFilesSelectorSectionPage,
} from "./FilesSelector.types";

/** The subset of the Selector contract these tests observe. */
type CapturedProps = {
  items: TSelectorItem[];
  breadCrumbs: TBreadCrumb[];
  hasNextPage?: boolean;
  disableSubmitButton: boolean;
  isMultiSelect: boolean;
  onSelect: (item: TSelectorItem, isDoubleClick: boolean) => void;
  onSubmit: (...args: unknown[]) => Promise<void>;
  onSelectBreadCrumb: (item: TBreadCrumb) => void;
  onSearch: (value: string) => void;
  loadNextPage: (startIndex: number) => Promise<void>;
};

const mocks = vi.hoisted(() => ({
  toastError: vi.fn(),
  getFolderByFolderId: vi.fn(),
  api: {
    foldersApi: {} as Record<string, unknown>,
    filesApi: {},
    apiClient: {},
  },
  lastProps: null as unknown as CapturedProps,
}));

vi.mock("../../providers/api/ApiProvider", () => ({
  useApi: () => mocks.api,
}));

vi.mock("../../providers/api", () => ({ useApi: () => mocks.api }));

vi.mock("../../components/toast", () => ({
  toastr: { error: mocks.toastError, warning: vi.fn() },
}));

// The real Selector is virtualized and jsdom reports zero heights, so the stub
// only records what it is given.
vi.mock("../../components/selector", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../components/selector")>();

  return {
    ...actual,
    Selector: (props: SelectorProps) => {
      mocks.lastProps = props as unknown as CapturedProps;
      return null;
    },
  };
});

const { default: FilesSelector } = await import("./index");

const treeFolders = [
  { id: 1, parentId: 0, rootFolderType: FolderType.USER, security: {} },
] as FolderDtoInteger[];

const getItems = vi.fn<TFilesSelectorSection["getItems"]>();
const onSectionSubmit = vi.fn<TFilesSelectorSection["onSubmit"]>();
const createFolder =
  vi.fn<NonNullable<TFilesSelectorSection["createFolder"]>>();
const onSubmit = vi.fn();
const onSelectItem = vi.fn();
const getIsDisabled = vi.fn((..._args: { id?: unknown }[]) => true);

const crm = (): TFilesSelectorSection => ({
  id: "crm",
  label: "CRM",
  icon: <i />,
  getItems,
  onSubmit: onSectionSubmit,
});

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
  treeFolders,
  withBreadCrumbs: true,
  withSearch: true,
  withFormsTreeFolder: false,
  getIcon: (size: number, fileExst: string) => `${size}/${fileExst}.svg`,
  getIsDisabled,
  onSelectItem,
  getFilesArchiveError: () => "",
  onSubmit,
  onCancel: vi.fn(),
} as unknown as FilesSelectorProps;

const labels = () => mocks.lastProps.items.map(({ label }) => label);
const trail = () => mocks.lastProps.breadCrumbs.slice(1).map((b) => b.label);

const open = async (label: string) => {
  const item = mocks.lastProps.items.find((row) => row.label === label)!;
  await act(async () => mocks.lastProps.onSelect(item, false));
};

// A new array on every render, as a host that maps its sections gives.
const Host = ({
  sections,
  ...rest
}: Partial<FilesSelectorProps> & {
  sections: Partial<TFilesSelectorSection>[] | null;
}) => {
  const hostProps = {
    ...props,
    ...rest,
    extraSections: sections?.map((section) => ({ ...crm(), ...section })),
  } as FilesSelectorProps;

  return <FilesSelector {...hostProps} />;
};

const openSelector = async (
  rest: Partial<TFilesSelectorSection> = {},
  hostProps: Partial<FilesSelectorProps> = {},
) => {
  const { rerender } = render(<Host sections={[rest]} {...hostProps} />);

  await waitFor(() => expect(labels()).toContain("CRM"));

  return async (sections: Partial<TFilesSelectorSection>[] | null = [rest]) =>
    act(async () => rerender(<Host sections={sections} {...hostProps} />));
};

const page = (
  names: string[],
  rest: Partial<TFilesSelectorSectionPage> = {},
): TFilesSelectorSectionPage => ({
  items: names.map((name) => ({ id: name.toLowerCase(), label: name })),
  ...rest,
});

beforeEach(() => {
  mocks.toastError.mockReset();
  getItems.mockReset().mockResolvedValue(page(["Deals", "Contacts"]));
  onSectionSubmit.mockReset();
  createFolder.mockReset();
  onSubmit.mockReset();
  onSelectItem.mockReset();
});

describe("<FilesSelector /> host sections", () => {
  it("lists the section after the portal's own and opens its folders", async () => {
    const rerender = await openSelector();

    expect(labels()).toEqual(["Files", "CRM"]);
    expect(getItems).not.toHaveBeenCalled();

    await open("CRM");

    expect(getItems).toHaveBeenLastCalledWith({
      folderId: undefined,
      search: "",
      startIndex: 0,
    });
    expect(labels()).toEqual(["Deals", "Contacts"]);
    expect(trail()).toEqual(["CRM"]);

    getItems.mockResolvedValueOnce(page(["Renewal"]));
    await open("Deals");

    expect(getItems).toHaveBeenLastCalledWith({
      folderId: "deals",
      search: "",
      startIndex: 0,
    });
    expect(trail()).toEqual(["CRM", "Deals"]);

    await rerender();
    expect(getItems).toHaveBeenCalledTimes(2);
  });

  it("gives the submit to the section with its own folder id", async () => {
    await openSelector();
    await open("CRM");
    await open("Deals");
    expect(mocks.lastProps.disableSubmitButton).toBe(false);

    await act(async () => mocks.lastProps.onSubmit([], null, "", false));

    expect(onSectionSubmit).toHaveBeenCalledWith({
      folderId: "deals",
      folderTitle: "Deals",
      file: undefined,
      fileName: "",
      isChecked: false,
    });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows the error of a failed submit and settles the button", async () => {
    await openSelector();
    await open("CRM");
    onSectionSubmit.mockRejectedValueOnce(new Error("No space left"));

    await act(async () => mocks.lastProps.onSubmit([], null, "", false));

    expect(mocks.toastError).toHaveBeenCalledWith(new Error("No space left"));
    expect(trail()).toEqual(["CRM"]);
  });

  it("keeps the submit off in a folder that only leads further", async () => {
    getItems.mockResolvedValueOnce(page(["Deals"], { isSubmitDisabled: true }));
    await openSelector();

    await open("CRM");
    expect(mocks.lastProps.disableSubmitButton).toBe(true);

    await open("Deals");
    expect(mocks.lastProps.disableSubmitButton).toBe(false);
  });

  it("shows a file for reference only, apart from a folder with its id", async () => {
    getItems.mockResolvedValueOnce({
      items: [
        { id: 1, label: "Contracts" },
        { id: 1, label: "Offer v1.2.DOCX", isFile: true },
        { id: 2, label: "README", isFile: true },
      ],
    });
    await openSelector();
    await open("CRM");

    const [folder, file, noExtension] = mocks.lastProps.items;
    expect(folder.isDisabled).toBeFalsy();
    expect(file).toMatchObject({
      label: "Offer v1.2",
      fileExst: ".DOCX",
      icon: "32/.docx.svg",
      isDisabled: true,
    });
    expect(file.isFolder).toBeFalsy();
    expect(file.id).not.toBe(folder.id);
    expect(noExtension).toMatchObject({ label: "README", icon: "32/file.svg" });
  });

  it("gives the picked file to the section where the selector picks files", async () => {
    getItems.mockResolvedValue({
      items: [
        { id: 7, label: "Offer v1.2.DOCX", isFile: true },
        { id: 8, label: "Draft.docx", isFile: true, isDisabled: true },
      ],
      isSubmitDisabled: true,
    });
    await openSelector({}, { filterParam: FilterType.DocumentsOnly });
    await open("CRM");
    expect(mocks.lastProps.items.map((i) => !!i.isDisabled)).toEqual([
      false,
      true,
    ]);
    expect(mocks.lastProps.disableSubmitButton).toBe(true);

    await open("Offer v1.2");
    expect(mocks.lastProps.disableSubmitButton).toBe(false);
    await act(async () => mocks.lastProps.onSubmit([], null, "Copy", true));

    expect(onSectionSubmit).toHaveBeenCalledWith({
      folderId: undefined,
      folderTitle: "CRM",
      file: { id: 7, label: "Offer v1.2.DOCX" },
      fileName: "Copy",
      isChecked: true,
    });
  });

  it("takes one file in a section where the portal's folders take many", async () => {
    getItems.mockResolvedValue({
      items: [
        { id: 7, label: "Offer.docx", isFile: true },
        { id: 8, label: "Draft.docx", isFile: true },
      ],
    });
    await openSelector(
      {},
      { filterParam: FilterType.DocumentsOnly, isMultiSelect: true },
    );
    expect(mocks.lastProps.isMultiSelect).toBe(true);

    await open("CRM");
    expect(mocks.lastProps.isMultiSelect).toBe(false);

    await act(async () =>
      mocks.lastProps.onSelectBreadCrumb(mocks.lastProps.breadCrumbs[0]),
    );
    expect(mocks.lastProps.isMultiSelect).toBe(true);
  });

  it("shows the names a section gives, not the ones the host resolves for the portal's files", async () => {
    getItems.mockResolvedValue({
      items: [{ id: 7, label: "Offer.docx", isFile: true }],
    });
    const resolveItemTitle = vi.fn(() => "Resolved.docx");
    await openSelector({}, { resolveItemTitle });

    await open("CRM");

    expect(labels()).toEqual(["Offer"]);
    expect(resolveItemTitle).not.toHaveBeenCalled();
  });

  it("keeps the rows of a section and its picked file from the host's callbacks", async () => {
    getItems.mockResolvedValue({
      items: [{ id: 7, label: "Offer.docx", isFile: true }],
    });
    await openSelector({}, { filterParam: FilterType.DocumentsOnly });
    await open("CRM");
    await open("Offer");
    getIsDisabled.mockClear();

    await act(async () =>
      mocks.lastProps.onSelectBreadCrumb(mocks.lastProps.breadCrumbs[0]),
    );
    await waitFor(() => expect(labels()).toContain("CRM"));

    expect(onSelectItem).not.toHaveBeenCalled();
    expect(getIsDisabled).toHaveBeenCalled();
    getIsDisabled.mock.lastCall?.forEach((arg) =>
      expect(String(arg?.id ?? arg)).not.toContain("section"),
    );
  });

  it("adds the next page after the rows already loaded", async () => {
    getItems.mockResolvedValueOnce(page(["A", "B"], { hasNextPage: true }));
    await openSelector();
    await open("CRM");
    expect(mocks.lastProps.hasNextPage).toBe(true);

    getItems.mockResolvedValueOnce(page(["C"]));
    await act(async () => mocks.lastProps.loadNextPage(1));

    expect(getItems).toHaveBeenLastCalledWith(
      expect.objectContaining({ startIndex: 2 }),
    );
    expect(labels()).toEqual(["A", "B", "C"]);
    expect(mocks.lastProps.hasNextPage).toBe(false);
  });

  it("greys out a folder that cannot be opened", async () => {
    getItems.mockResolvedValueOnce({
      items: [
        { id: 1, label: "Open" },
        { id: 2, label: "Locked", isDisabled: true },
      ],
    });
    await openSelector();
    await open("CRM");

    const [opened, locked] = mocks.lastProps.items;
    expect(opened.isDisabled).toBeFalsy();
    expect(locked.isDisabled).toBe(true);
  });

  it("offers a new folder only where the section can create it", async () => {
    await openSelector();
    await open("CRM");
    expect(labels()).toEqual(["Deals", "Contacts"]);
    cleanup();

    getItems.mockResolvedValueOnce(page(["Deals"], { isCreateDisabled: true }));
    await openSelector({ createFolder });
    await open("CRM");
    expect(labels()).toEqual(["Deals"]);

    await open("Deals");
    expect(mocks.lastProps.items[0].isCreateNewItem).toBe(true);
  });

  it("lists the created folder once and opens it", async () => {
    getItems.mockResolvedValueOnce(page(["A"], { hasNextPage: true }));
    createFolder.mockResolvedValueOnce({ id: "new", label: "Q1" });
    await openSelector({ createFolder });
    await open("CRM");

    await act(async () => mocks.lastProps.items[0].onCreateClick?.());
    expect(mocks.lastProps.items[1].isInputItem).toBe(true);
    await act(async () => mocks.lastProps.items[1].onAcceptInput?.("Q1 "));

    expect(createFolder).toHaveBeenCalledWith({
      folderId: undefined,
      title: "Q1",
    });
    expect(labels().slice(1)).toEqual(["Q1", "A"]);

    getItems.mockResolvedValueOnce({
      items: [
        { id: "b", label: "B" },
        { id: "new", label: "Q1" },
      ],
    });
    await act(async () => mocks.lastProps.loadNextPage(1));
    expect(labels().slice(1)).toEqual(["Q1", "A", "B"]);

    await open("Q1");
    expect(getItems).toHaveBeenLastCalledWith(
      expect.objectContaining({ folderId: "new" }),
    );
  });

  it("shows the error of a folder that was not created", async () => {
    createFolder.mockRejectedValueOnce(new Error("The name is taken"));
    await openSelector({ createFolder });
    await open("CRM");

    await act(async () => mocks.lastProps.items[0].onCreateClick?.());
    await act(async () => mocks.lastProps.items[1].onAcceptInput?.("Deals"));

    expect(mocks.toastError).toHaveBeenCalledWith(
      new Error("The name is taken"),
    );
    expect(labels().slice(1)).toEqual(["Deals", "Contacts"]);
  });

  it.each([
    ["answer", () => Promise.resolve({ id: "new", label: "Q1" }), false],
    ["error", () => Promise.reject(new Error("The name is taken")), true],
  ])(
    "keeps the new folder's input from a late %s of the folder left",
    async (_, settle, isErrorShown) => {
      let finish = () => {};
      createFolder.mockReturnValueOnce(
        new Promise<void>((resolve) => {
          finish = resolve;
        }).then(settle),
      );
      await openSelector({ createFolder });
      await open("CRM");
      await act(async () => mocks.lastProps.items[0].onCreateClick?.());
      await act(async () => {
        mocks.lastProps.items[1].onAcceptInput?.("Q1");
      });

      await open("Deals");
      await act(async () => mocks.lastProps.items[0].onCreateClick?.());
      await act(async () => finish());

      expect(mocks.lastProps.items[1].isInputItem).toBe(true);
      expect(labels().slice(2)).toEqual(["Deals", "Contacts"]);
      expect(
        mocks.toastError.mock.calls.some(
          ([error]) => error.message === "The name is taken",
        ),
      ).toBe(isErrorShown);
    },
  );

  it("searches in the open folder", async () => {
    await openSelector();
    await open("CRM");
    await open("Deals");

    getItems.mockResolvedValueOnce(page(["Renewal"]));
    await act(async () => mocks.lastProps.onSearch("ren"));

    expect(getItems).toHaveBeenLastCalledWith({
      folderId: "deals",
      search: "ren",
      startIndex: 0,
    });
    expect(labels()).toEqual(["Renewal"]);
  });

  it("goes back to the root when the section fails to load", async () => {
    await openSelector();
    getItems.mockRejectedValueOnce(new Error("Sign in to CRM"));

    await open("CRM");

    expect(mocks.toastError).toHaveBeenCalledWith(new Error("Sign in to CRM"));
    expect(labels()).toEqual(["Files", "CRM"]);
    expect(trail()).toEqual([]);

    await open("CRM");
    expect(labels()).toEqual(["Deals", "Contacts"]);
  });

  it("keeps the folder and its rows when a search or a next page fails", async () => {
    await openSelector();
    await open("CRM");
    getItems.mockResolvedValueOnce(page(["Renewal"], { hasNextPage: true }));
    await open("Deals");

    getItems.mockRejectedValueOnce(new Error("No next page"));
    await act(async () => mocks.lastProps.loadNextPage(1));
    expect(mocks.toastError).toHaveBeenLastCalledWith(
      new Error("No next page"),
    );
    expect(labels()).toEqual(["Renewal"]);
    expect(mocks.lastProps.hasNextPage).toBe(false);

    getItems.mockRejectedValueOnce(new Error("Search timed out"));
    await act(async () => mocks.lastProps.onSearch("ren"));

    expect(mocks.toastError).toHaveBeenLastCalledWith(
      new Error("Search timed out"),
    );
    expect(trail()).toEqual(["CRM", "Deals"]);
    expect(labels()).toEqual(["Renewal"]);
    expect(mocks.lastProps.disableSubmitButton).toBe(false);
  });

  it("keeps the folder when it fails to load again after a search", async () => {
    await openSelector();
    await open("CRM");
    await open("Deals");
    getItems.mockResolvedValueOnce(page(["Renewal"]));
    await act(async () => mocks.lastProps.onSearch("ren"));

    getItems.mockRejectedValueOnce(new Error("Timed out"));
    await act(async () => mocks.lastProps.onSearch(""));

    expect(mocks.toastError).toHaveBeenLastCalledWith(new Error("Timed out"));
    expect(trail()).toEqual(["CRM", "Deals"]);
    expect(labels()).toEqual(["Renewal"]);
  });

  it("goes up to the section by its breadcrumb", async () => {
    await openSelector();
    await open("CRM");
    getItems.mockResolvedValueOnce(page(["Renewal"]));
    await open("Deals");

    await act(async () =>
      mocks.lastProps.onSelectBreadCrumb(mocks.lastProps.breadCrumbs[1]),
    );

    expect(getItems).toHaveBeenLastCalledWith(
      expect.objectContaining({ folderId: undefined }),
    );
    expect(trail()).toEqual(["CRM"]);
    expect(labels()).toEqual(["Deals", "Contacts"]);
  });

  it("follows the sections the host adds, renames and takes away", async () => {
    const rerender = await openSelector();

    await rerender([{}, { id: "disk", label: "Disk" }]);
    expect(labels()).toEqual(["Files", "CRM", "Disk"]);

    await rerender([{ label: "Sales" }]);
    expect(labels()).toEqual(["Files", "Sales"]);

    await rerender([]);
    expect(labels()).toEqual(["Files"]);

    await rerender();
    await rerender(null);
    expect(labels()).toEqual(["Files"]);
  });

  it("goes back to the root when the host takes the open section away", async () => {
    const rerender = await openSelector();
    await open("CRM");

    await rerender([]);

    expect(trail()).toEqual([]);
    expect(labels()).toEqual(["Files"]);
  });

  it("can be left while it loads, and its late answer is dropped", async () => {
    await openSelector();
    let answer = (_: TFilesSelectorSectionPage) => {};
    getItems.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    await open("CRM");

    await act(async () =>
      mocks.lastProps.onSelectBreadCrumb(mocks.lastProps.breadCrumbs[0]),
    );
    expect(labels()).toEqual(["Files", "CRM"]);

    await act(async () => answer(page(["Late"])));

    expect(labels()).toEqual(["Files", "CRM"]);
  });
});
