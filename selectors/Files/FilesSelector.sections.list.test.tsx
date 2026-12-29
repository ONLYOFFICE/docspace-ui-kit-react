import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FilterType,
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

const file = (label: string) => ({ id: label, label, isFile: true });

const onSubmit = vi.fn<TFilesSelectorSection["onSubmit"]>();

const disk: TFilesSelectorSection = {
  id: "disk",
  label: "Disk",
  icon: <i />,
  getItems: async ({ folderId }) => ({
    items: folderId
      ? [file("Plan.docx")]
      : [{ id: "team", label: "Team" }, file("Offer.docx"), file("Draft.docx")],
    isSubmitDisabled: true,
  }),
  onSubmit,
};

const submitButton = () => screen.getByTestId("selector_submit_button");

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

  it("gives a section the files ticked in all of its folders", async () => {
    render(
      <FilesSelector
        {...props}
        submitButtonLabel="Attach"
        isMultiSelect
        filterParam={FilterType.DocumentsOnly}
        extraSections={[disk]}
      />,
    );
    await click("Disk");
    await click("Offer");
    await click("Draft");
    expect(submitButton()).toHaveTextContent("Attach (2)");
    await click("Draft");

    await click("Team");
    await row("Plan");
    expect(submitButton()).toBeEnabled();
    await click("Plan");
    await act(async () => {
      fireEvent.click(submitButton());
    });

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        folderId: "team",
        files: [
          { id: "Offer.docx", label: "Offer.docx" },
          { id: "Plan.docx", label: "Plan.docx" },
        ],
      }),
    );
  });

  it("keeps the files ticked in one section out of another", async () => {
    render(
      <FilesSelector
        {...props}
        submitButtonLabel="Attach"
        isMultiSelect
        filterParam={FilterType.DocumentsOnly}
        extraSections={[disk, { ...disk, id: "cloud", label: "Cloud" }]}
      />,
    );
    const goToRoot = async () => {
      await act(async () => {
        fireEvent.click(screen.getByTestId("selector_bread_crumb_item_0"));
      });
    };
    await click("Disk");
    await click("Offer");
    await goToRoot();

    await click("Cloud");
    await row("Offer");
    expect(submitButton()).toHaveTextContent(/^Attach$/);
    expect(submitButton()).toBeDisabled();
    await goToRoot();

    await click("Disk");
    await row("Offer");
    expect(submitButton()).toHaveTextContent("Attach (1)");
    expect(submitButton()).toBeEnabled();
  });

  describe("with several files", () => {
    const pickMany = {
      ...props,
      submitButtonLabel: "Attach",
      isMultiSelect: true,
      filterParam: FilterType.DocumentsOnly,
      extraSections: [disk],
    } as FilesSelectorProps;

    const doubleClick = async (label: string) => {
      for (const detail of [1, 2]) {
        const target = await row(label);
        await act(async () => {
          fireEvent.click(target, { detail });
        });
      }
    };

    it("gives a section the ticked file that is double-clicked, with the others", async () => {
      render(<FilesSelector {...pickMany} />);
      await click("Disk");
      await click("Offer");
      await click("Draft");
      onSubmit.mockClear();
      await doubleClick("Offer");

      expect(onSubmit).toHaveBeenCalledOnce();
      expect(onSubmit.mock.calls[0][0].files).toEqual([
        { id: "Draft.docx", label: "Draft.docx" },
        { id: "Offer.docx", label: "Offer.docx" },
      ]);
    });

    it.each([
      [
        "hidden and shown in a portal",
        { renderInPortal: true, isPanelVisible: false },
        { renderInPortal: true },
      ],
      [
        "moved to a portal",
        { currentDeviceType: DeviceType.tablet },
        { currentDeviceType: DeviceType.tablet },
      ],
    ])("has no file to submit once the list is %s", async (_, away, back) => {
      const first = { ...pickMany, embedded: false, ...back };
      const { rerender } = render(
        <FilesSelector {...first} currentDeviceType={DeviceType.desktop} />,
      );
      await click("Disk");
      await click("Offer");
      expect(submitButton()).toBeEnabled();

      await act(async () => {
        rerender(<FilesSelector {...first} {...away} />);
      });
      await act(async () => {
        rerender(<FilesSelector {...first} />);
      });

      expect(await row("Offer")).toHaveAttribute("aria-selected", "false");
      expect(submitButton()).toBeDisabled();
    });

    it("keeps the files ticked while the panel beside the page is hidden", async () => {
      const panel = { ...pickMany, embedded: false };
      const { rerender } = render(<FilesSelector {...panel} />);
      await click("Disk");
      await click("Offer");

      await act(async () => {
        rerender(<FilesSelector {...panel} isPanelVisible={false} />);
      });
      await act(async () => {
        rerender(<FilesSelector {...panel} />);
      });

      expect(await row("Offer")).toHaveAttribute("aria-selected", "true");
      expect(submitButton()).toHaveTextContent("Attach (1)");
      expect(submitButton()).toBeEnabled();
    });
  });
});
