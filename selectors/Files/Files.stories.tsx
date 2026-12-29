import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor } from "storybook/test";
import {
  FolderType,
  RoomType,
  FilterType,
  ApplyFilterOption,
} from "@onlyoffice/docspace-api-sdk";
import type { TFileEntrySecurity } from "../../types";

import { Toast } from "../../components/toast";
import { toastr } from "../../components/toast/sub-components/Toastr";

import { DeviceType } from "../../enums";
import FilesSelector from ".";
import type {
  FilesSelectorProps,
  TFilesSelectorSection,
  TFilesSelectorSectionEntry,
  TSelectedFileInfo,
} from "./FilesSelector.types";

import { withPortalGate } from "../../.storybook/decorators/PortalGate";

type StoryArgs = {
  // Panel
  isPanelVisible: boolean;
  embedded: boolean;
  currentDeviceType: DeviceType;

  // Navigation
  currentFolderId: number | string;
  rootFolderType: FolderType;
  isRoomsOnly: boolean;
  isThirdParty: boolean;
  roomType?: RoomType | RoomType[];
  isUserOnly?: boolean;
  openRoot?: boolean;
  roomsFolderId?: number;
  extraSections?: TFilesSelectorSection[];

  // Header
  withHeader?: boolean;
  headerProps?: { headerLabel: string; onCloseClick: () => void };

  // Search & breadcrumbs
  withSearch: boolean;
  withBreadCrumbs: boolean;
  withoutBackButton: boolean;

  // Footer
  withCancelButton: boolean;
  cancelButtonLabel: string;
  withFooterInput: boolean;
  withFooterCheckbox: boolean;
  footerInputHeader: string;
  currentFooterInputValue: string;
  footerCheckboxLabel: string;
  descriptionText: string;
  submitButtonLabel: string;

  // Creation
  withCreate: boolean;
  createDefineRoomLabel?: string;
  createDefineRoomType?: RoomType;

  // Filtering
  disabledItems: (string | number)[];
  filterParam?: string | number;
  applyFilterOption?: ApplyFilterOption;
  disableThirdParty?: boolean;
  disableBySecurity?: string;

  // Misc
  withPadding?: boolean;
  checkCreating?: boolean;
};

const meta: Meta<StoryArgs> = {
  title: "Components/Selectors/FilesSelector",
  decorators: [withPortalGate("Files selector")],
  tags: ["!autodocs"],
  argTypes: {
    // Panel
    isPanelVisible: {
      control: "boolean",
      description: "Controls visibility of the Aside panel (non-embedded mode)",
      table: { defaultValue: { summary: "true" } },
    },
    embedded: {
      control: "boolean",
      description:
        "Render inline without the Aside/Backdrop wrapper — useful for embedding inside dialogs",
      table: { defaultValue: { summary: "false" } },
    },
    currentDeviceType: {
      control: "select",
      options: [DeviceType.desktop, DeviceType.tablet, DeviceType.mobile],
      description:
        "Current device type — affects portal rendering on mobile/tablet",
      table: { defaultValue: { summary: "DeviceType.desktop" } },
    },

    // Navigation
    currentFolderId: {
      control: "text",
      description: "ID of the initially opened folder (0 = rooms root)",
      table: { defaultValue: { summary: "0" } },
    },
    rootFolderType: {
      control: "select",
      options: [
        FolderType.VirtualRooms,
        FolderType.USER,
        FolderType.RoomTemplates,
      ],
      description: "Root folder context type",
    },
    isRoomsOnly: {
      control: "boolean",
      description:
        "Restrict navigation to rooms level — do not allow descending into folders",
      table: { defaultValue: { summary: "false" } },
    },
    isThirdParty: {
      control: "boolean",
      description: "Whether navigating a third-party storage provider",
      table: { defaultValue: { summary: "false" } },
    },
    roomType: {
      control: "select",
      options: [
        undefined,
        RoomType.CustomRoom,
        RoomType.EditingRoom,
        RoomType.PublicRoom,
        RoomType.VirtualDataRoom,
      ],
      description: "Filter the root rooms list by type",
    },
    isUserOnly: {
      control: "boolean",
      description: "Show only the current user's personal folder tree",
      table: { defaultValue: { summary: "false" } },
    },
    openRoot: {
      control: "boolean",
      description:
        "Open the selector at the root tree view instead of a specific folder",
      table: { defaultValue: { summary: "false" } },
    },
    extraSections: {
      control: false,
      description:
        "The host's own sections, listed at the root after the portal's ones",
    },

    // Header
    withHeader: {
      control: "boolean",
      description: "Show the header bar with a label and close button",
      table: { defaultValue: { summary: "false" } },
    },

    // Search & breadcrumbs
    withSearch: {
      control: "boolean",
      description: "Show a search input (hidden at root level)",
      table: { defaultValue: { summary: "true" } },
    },
    withBreadCrumbs: {
      control: "boolean",
      description: "Show the breadcrumb navigation trail",
      table: { defaultValue: { summary: "true" } },
    },
    withoutBackButton: {
      control: "boolean",
      description: "Hide the back button in the breadcrumb bar",
      table: { defaultValue: { summary: "false" } },
    },

    // Footer
    withCancelButton: {
      control: "boolean",
      description: "Show a cancel button in the footer",
      table: { defaultValue: { summary: "true" } },
    },
    cancelButtonLabel: {
      control: "text",
      description: "Label for the cancel button",
    },
    withFooterInput: {
      control: "boolean",
      description:
        "Show a text input in the footer (e.g., for file/folder name)",
      table: { defaultValue: { summary: "false" } },
    },
    footerInputHeader: {
      control: "text",
      description: "Header label for the footer input",
    },
    currentFooterInputValue: {
      control: "text",
      description: "Default value pre-filled in the footer input",
    },
    withFooterCheckbox: {
      control: "boolean",
      description: "Show a checkbox in the footer",
      table: { defaultValue: { summary: "false" } },
    },
    footerCheckboxLabel: {
      control: "text",
      description: "Label for the footer checkbox",
    },
    descriptionText: {
      control: "text",
      description: "Description text shown below the selector list",
    },
    submitButtonLabel: {
      control: "text",
      description: "Label for the submit / confirm button",
    },

    // Creation
    withCreate: {
      control: "boolean",
      description: "Show a create-room button at the top of the rooms list",
      table: { defaultValue: { summary: "false" } },
    },
    createDefineRoomLabel: {
      control: "text",
      description: "Label for the create-room button (requires withCreate)",
    },
    createDefineRoomType: {
      control: "select",
      options: [
        undefined,
        RoomType.CustomRoom,
        RoomType.EditingRoom,
        RoomType.PublicRoom,
        RoomType.VirtualDataRoom,
      ],
      description: "Room type to pre-select on create (requires withCreate)",
    },

    // Filtering
    disabledItems: {
      control: "object",
      description: "IDs of folders that are disabled as selection targets",
    },
    filterParam: {
      control: "select",
      options: [
        undefined,
        "DOCX",
        "PDF",
        "PDFForm",
        "IMG",
        "XLSX",
        "PPTX",
        "ALL",
        FilterType.DocumentsOnly,
        FilterType.SpreadsheetsOnly,
        FilterType.PresentationsOnly,
        FilterType.ImagesOnly,
        FilterType.MediaOnly,
        FilterType.FoldersOnly,
      ],
      description:
        "File type filter — restricts the items shown inside folders",
    },
    applyFilterOption: {
      control: "select",
      options: [undefined, ApplyFilterOption.Files, ApplyFilterOption.All],
      description: "Whether filter applies to files only or all items",
    },
    disableBySecurity: {
      control: "text",
      description:
        "Security key — items without this security permission are disabled",
    },

    // Misc
    withPadding: {
      control: "boolean",
      description: "Add padding inside the selector body",
      table: { defaultValue: { summary: "false" } },
    },
    checkCreating: {
      control: "boolean",
      description:
        "Validate folder write access by creating and deleting a test file on folder open",
      table: { defaultValue: { summary: "false" } },
    },
  },
};

export default meta;

type Story = StoryObj<StoryArgs>;

type PlayContext = Parameters<NonNullable<Story["play"]>>[0];

/** Shared helpers */
const getIsDisabled = (
  isFirstLoad: boolean,
  isSelectedParentFolder: boolean,
  selectedItemId: string | number | undefined,
  selectedItemType: "rooms" | "files" | undefined,
  isRoot: boolean,
  _selectedItemSecurity: TFileEntrySecurity | undefined,
  _selectedFileInfo: TSelectedFileInfo,
  isDisabledFolder?: boolean,
) => {
  if (isFirstLoad) return true;
  if (isSelectedParentFolder) return true;
  if (isDisabledFolder) return true;
  if (isRoot) return true;
  if (!selectedItemId) return true;
  if (selectedItemType === "rooms") return true;
  return false;
};

// The story's own handlers answer with a toast, so a submit is read back
// from it. The demo portal holds the rooms and folders.
const row = (label: string) => {
  const found = Array.from(
    document.querySelectorAll<HTMLElement>('[data-testid^="selector-item-"]'),
  ).find((item) => item.textContent?.includes(label));
  if (!found) throw new Error(`No row labelled ${label}`);
  return found;
};

const shown = (label: string) =>
  waitFor(() => expect(row(label)).toBeVisible(), { timeout: 3000 });

const submit = () => screen.getByTestId("selector_submit_button");

// While a folder loads, its list stays on screen dimmed and takes no clicks.
const pick = async (label: string, userEvent: PlayContext["userEvent"]) => {
  const target = await waitFor(
    () => {
      const found = row(label);
      expect(getComputedStyle(found).pointerEvents).not.toBe("none");
      return found;
    },
    { timeout: 3000 },
  );
  await userEvent.click(target);
};

// Opens a room or folder and waits for something inside it.
const opens = async (
  label: string,
  inside: string,
  userEvent: PlayContext["userEvent"],
) => {
  await pick(label, userEvent);
  await shown(inside);
};

const toast = (text: string) =>
  waitFor(() => expect(screen.getByText(text)).toBeVisible(), {
    timeout: 3000,
  });

const getFilesArchiveError = (name: string) =>
  `"${name}" is in the archive and cannot be used as a destination.`;

const Template = (props: StoryArgs) => (
  <div
    style={{
      width: "700px",
      height: "600px",
      border: "4px dashed #d0d5dd",
      position: "relative",
      overflow: "hidden",
    }}
  >
    <Toast />
    <FilesSelector
      {...(props as unknown as FilesSelectorProps)}
      getIsDisabled={getIsDisabled}
      getFilesArchiveError={getFilesArchiveError}
      onSubmit={(
        selectedItemId,
        folderTitle,
        _isPublic,
        _breadCrumbs,
        fileName,
        isChecked,
      ) => {
        toastr.success(
          `Saved to "${folderTitle}"${fileName ? ` as "${fileName}"` : ""}${isChecked ? " (checked)" : ""}`,
        );
      }}
      onCancel={() => {
        toastr.info("Cancelled");
      }}
    />
  </div>
);

// ─── Stories ────────────────────────────────────────────────────────────────

export const Default: Story = {
  render: (args: StoryArgs) => <Template {...args} />,
  play: async ({ userEvent }: PlayContext) => {
    await shown("Contracts 2026");
    // The rooms list itself is not a destination.
    await expect(submit()).toBeDisabled();

    // Inside a room the room itself is the destination.
    await opens("Contracts 2026", "Signed", userEvent);
    await expect(submit()).toBeEnabled();
    await userEvent.click(submit());
    await toast('Saved to "Contracts 2026"');

    await userEvent.click(screen.getByTestId("selector_cancel_button"));
    await toast("Cancelled");
  },
  args: {
    isPanelVisible: true,
    embedded: true,
    currentDeviceType: DeviceType.desktop,
    currentFolderId: 0,
    rootFolderType: FolderType.VirtualRooms,
    isRoomsOnly: false,
    isThirdParty: false,
    withSearch: true,
    withBreadCrumbs: true,
    withoutBackButton: false,
    withCancelButton: true,
    cancelButtonLabel: "Cancel",
    withCreate: false,
    withFooterInput: false,
    withFooterCheckbox: false,
    submitButtonLabel: "Select",
    footerInputHeader: "",
    currentFooterInputValue: "",
    footerCheckboxLabel: "",
    descriptionText: "",
    disabledItems: [],
  },
};

export const RoomsOnly: Story = {
  render: (args: StoryArgs) => <Template {...args} />,
  play: async () => {
    await shown("Contracts 2026");
    await expect(submit()).toHaveTextContent("Move here");
    await expect(submit()).toBeDisabled();
  },
  args: {
    isPanelVisible: true,
    embedded: true,
    currentDeviceType: DeviceType.desktop,
    currentFolderId: 0,
    rootFolderType: FolderType.VirtualRooms,
    isRoomsOnly: true,
    isThirdParty: false,
    withSearch: true,
    withBreadCrumbs: true,
    withoutBackButton: false,
    withCancelButton: true,
    cancelButtonLabel: "Cancel",
    withCreate: false,
    withFooterInput: false,
    withFooterCheckbox: false,
    submitButtonLabel: "Move here",
    footerInputHeader: "",
    currentFooterInputValue: "",
    footerCheckboxLabel: "",
    descriptionText: "",
    disabledItems: [],
  },
};

export const WithFooterInput: Story = {
  render: (args: StoryArgs) => <Template {...args} />,
  play: async ({ userEvent }: PlayContext) => {
    await shown("Contracts 2026");
    const name = screen.getByDisplayValue("My Document");
    await expect(screen.getByText("File name")).toBeVisible();

    await opens("Contracts 2026", "Signed", userEvent);
    await userEvent.clear(name);
    await userEvent.type(name, "Signed copy");
    await userEvent.click(submit());
    await toast('Saved to "Contracts 2026" as "Signed copy"');
  },
  args: {
    isPanelVisible: true,
    embedded: true,
    currentDeviceType: DeviceType.desktop,
    currentFolderId: 0,
    rootFolderType: FolderType.VirtualRooms,
    isRoomsOnly: false,
    isThirdParty: false,
    withSearch: true,
    withBreadCrumbs: true,
    withoutBackButton: false,
    withCancelButton: true,
    cancelButtonLabel: "Cancel",
    withCreate: false,
    withFooterInput: true,
    footerInputHeader: "File name",
    currentFooterInputValue: "My Document",
    withFooterCheckbox: false,
    submitButtonLabel: "Save",
    footerCheckboxLabel: "",
    descriptionText: "",
    disabledItems: [],
  },
};

export const WithFileTypeFilter: Story = {
  render: (args: StoryArgs) => <Template {...args} />,
  play: async ({ userEvent }: PlayContext) => {
    await shown("Contracts 2026");
    await expect(screen.getByText("Select a PDF file")).toBeVisible();

    // Only PDFs are offered inside a folder.
    await opens("Contracts 2026", "Signed", userEvent);
    // File rows drop the extension.
    await opens("Signed", "Contoso supply agreement", userEvent);
    await pick("Contoso supply agreement", userEvent);
    await expect(submit()).toBeEnabled();
  },
  args: {
    isPanelVisible: true,
    embedded: true,
    currentDeviceType: DeviceType.desktop,
    currentFolderId: 0,
    rootFolderType: FolderType.VirtualRooms,
    isRoomsOnly: false,
    isThirdParty: false,
    withSearch: true,
    withBreadCrumbs: true,
    withoutBackButton: false,
    withCancelButton: true,
    cancelButtonLabel: "Cancel",
    withCreate: false,
    withFooterInput: false,
    withFooterCheckbox: false,
    submitButtonLabel: "Select file",
    footerInputHeader: "",
    currentFooterInputValue: "",
    footerCheckboxLabel: "",
    descriptionText: "Select a PDF file",
    disabledItems: [],
    filterParam: "PDF",
    applyFilterOption: ApplyFilterOption.Files,
  },
};

export const WithRoomCreation: Story = {
  render: (args: StoryArgs) => <Template {...args} />,
  play: async () => {
    await shown("Contracts 2026");
    await expect(screen.getByText("Create new room")).toBeVisible();
  },
  args: {
    isPanelVisible: true,
    embedded: true,
    currentDeviceType: DeviceType.desktop,
    currentFolderId: 0,
    rootFolderType: FolderType.VirtualRooms,
    isRoomsOnly: false,
    isThirdParty: false,
    withSearch: true,
    withBreadCrumbs: true,
    withoutBackButton: false,
    withCancelButton: true,
    cancelButtonLabel: "Cancel",
    withCreate: true,
    createDefineRoomLabel: "Create new room",
    createDefineRoomType: RoomType.CustomRoom,
    withFooterInput: false,
    withFooterCheckbox: false,
    submitButtonLabel: "Select",
    footerInputHeader: "",
    currentFooterInputValue: "",
    footerCheckboxLabel: "",
    descriptionText: "",
    disabledItems: [],
  },
};

export const AsidePanel: Story = {
  play: async ({ userEvent }: PlayContext) => {
    await shown("Contracts 2026");
    await opens("Contracts 2026", "Signed", userEvent);
    await userEvent.click(submit());
    await toast('Saved to "Contracts 2026"');
  },
  render: (props: StoryArgs) => (
    <div
      style={{
        width: "700px",
        height: "600px",
        border: "4px dashed #d0d5dd",
        position: "relative",
      }}
    >
      <Toast />
      <FilesSelector
        {...(props as unknown as FilesSelectorProps)}
        getIsDisabled={getIsDisabled}
        getFilesArchiveError={getFilesArchiveError}
        onSubmit={(selectedItemId, folderTitle) => {
          toastr.success(`Saved to "${folderTitle}"`);
        }}
        onCancel={() => {
          toastr.info("Cancelled");
        }}
      />
    </div>
  ),
  args: {
    isPanelVisible: true,
    embedded: false,
    currentDeviceType: DeviceType.desktop,
    currentFolderId: 0,
    rootFolderType: FolderType.VirtualRooms,
    isRoomsOnly: false,
    isThirdParty: false,
    withSearch: true,
    withBreadCrumbs: true,
    withoutBackButton: false,
    withCancelButton: true,
    cancelButtonLabel: "Cancel",
    withCreate: false,
    withFooterInput: false,
    withFooterCheckbox: false,
    submitButtonLabel: "Select",
    footerInputHeader: "",
    currentFooterInputValue: "",
    footerCheckboxLabel: "",
    descriptionText: "",
    disabledItems: [],
  },
};

export const WithHeader: Story = {
  render: (args: StoryArgs) => <Template {...args} />,
  play: async ({ userEvent }: PlayContext) => {
    await shown("Contracts 2026");
    await expect(screen.getByText("Select destination")).toBeVisible();
    // The header's close calls headerProps.onCloseClick, not onCancel.
    await userEvent.click(screen.getByTestId("aside_header_close_icon_button"));
    await toast("Closed from the header");
    await expect(screen.queryByText("Cancelled")).toBeNull();
  },
  args: {
    isPanelVisible: true,
    embedded: true,
    currentDeviceType: DeviceType.desktop,
    currentFolderId: 0,
    rootFolderType: FolderType.VirtualRooms,
    isRoomsOnly: false,
    isThirdParty: false,
    withHeader: true,
    headerProps: {
      headerLabel: "Select destination",
      onCloseClick: () => {
        toastr.info("Closed from the header");
      },
    },
    withSearch: true,
    withBreadCrumbs: true,
    withoutBackButton: false,
    withCancelButton: true,
    cancelButtonLabel: "Cancel",
    withCreate: false,
    withFooterInput: false,
    withFooterCheckbox: false,
    submitButtonLabel: "Move here",
    footerInputHeader: "",
    currentFooterInputValue: "",
    footerCheckboxLabel: "",
    descriptionText: "",
    disabledItems: [],
  },
};

const CRM_FOLDERS: Record<string, TFilesSelectorSectionEntry[]> = {
  crm: [
    { id: "deals", label: "Deals" },
    { id: "contacts", label: "Contacts" },
  ],
  deals: [
    { id: "northwind", label: "Northwind renewal" },
    { id: "contoso", label: "Contoso pilot", isDisabled: true },
    { id: "prices", label: "Price list.xlsx", isFile: true },
  ],
};

const crmSection: TFilesSelectorSection = {
  id: "crm",
  label: "CRM",
  icon: (
    <svg viewBox="0 0 16 16" width="16" height="16">
      <path d="M6 2h4v2h4v9H2V4h4V2Z" fill="currentColor" />
    </svg>
  ),
  getItems: async ({ folderId = "crm", search }) => ({
    items: (CRM_FOLDERS[folderId] ?? []).filter(({ label }) =>
      label.toLowerCase().includes(search.toLowerCase()),
    ),
    isSubmitDisabled: folderId === "crm",
    isCreateDisabled: folderId === "crm",
  }),
  createFolder: async ({ title }) => ({ id: title, label: title }),
  onSubmit: ({ folderTitle }) => {
    toastr.success(`Copied to "${folderTitle}"`);
  },
};

export const WithExtraSections: Story = {
  render: (args: StoryArgs) => <Template {...args} />,
  play: async ({ userEvent }: PlayContext) => {
    await shown("CRM");
    // An icon drawn with currentColor looks like the portal's own.
    const iconFill = (label: string) =>
      getComputedStyle(row(label).querySelector("svg path")!).fill;
    await expect(iconFill("CRM")).toBe(iconFill("Rooms"));

    // The top level of the section only leads to its folders.
    await opens("CRM", "Deals", userEvent);
    await expect(submit()).toBeDisabled();

    await opens("Deals", "Northwind renewal", userEvent);
    await expect(row("Price list")).toHaveAttribute("aria-disabled", "true");
    await expect(submit()).toBeEnabled();
    await userEvent.click(submit());
    await toast('Copied to "Deals"');
  },
  args: {
    isPanelVisible: true,
    embedded: true,
    currentDeviceType: DeviceType.desktop,
    currentFolderId: 0,
    rootFolderType: FolderType.VirtualRooms,
    openRoot: true,
    extraSections: [crmSection],
    isRoomsOnly: false,
    isThirdParty: false,
    withSearch: true,
    withBreadCrumbs: true,
    withoutBackButton: false,
    withCancelButton: true,
    cancelButtonLabel: "Cancel",
    withCreate: false,
    withFooterInput: false,
    withFooterCheckbox: false,
    submitButtonLabel: "Copy here",
    footerInputHeader: "",
    currentFooterInputValue: "",
    footerCheckboxLabel: "",
    descriptionText: "",
    disabledItems: [],
  },
};
