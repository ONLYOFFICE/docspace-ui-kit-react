import { useCallback, useMemo, useRef, useState } from "react";

import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor, within } from "storybook/test";

import Cell32SvgUrl from "../../assets/icons/32/cell.svg?url";
import Pdf32SvgUrl from "../../assets/icons/32/pdf.svg?url";
import Slide32SvgUrl from "../../assets/icons/32/slide.svg?url";
import Word32SvgUrl from "../../assets/icons/32/word.svg?url";
import InvitationLinkReactSvg from "../../assets/invitation.link.react.svg";
import { useSectionPinnedHeight } from "../../.storybook/utils/useSectionPinnedHeight";
import { DeviceType } from "../../enums";
import { globalColors } from "../../providers/theme";
import { Button, ButtonSize } from "../button";
import { IconButton } from "../icon-button";
import { Link, LinkType } from "../link";
import Navigation from "../navigation";
import { IndexIconButtons } from "../rows";
import Section from "../section";
import { Text } from "../text";

import {
  DataTable,
  type DataTableApi,
  type DataTableColumn,
  DataTableRow,
  DataTableRowActions,
  DataTableRowCheckbox,
  type DataTableRowState,
  type DataTableSort,
  createLocalStorageWidths,
  createMemoryWidths,
  settingsColumn,
} from ".";
import styles from "./DataTable.stories.module.scss";

type FileRow = {
  id: number;
  name: string;
  author: string;
  modified: string;
  size: string;
  type: string;
};

const AUTHORS = ["Ann Smith", "Bob Lee", "Chen Wei", "Dana Cruz"];

// An <img>, as in the client: inline copies of one SVG share its clip-path
// id, so the first copy hidden under a checkbox would blank the others.
const fileIcon = (src: string) => (
  <img className={styles.fileIcon} src={src} alt="" />
);

// Each type with the extension its files carry and the portal's icon for it.
const FILE_TYPES = [
  { type: "Document", extension: ".docx", icon: fileIcon(Word32SvgUrl) },
  { type: "Spreadsheet", extension: ".xlsx", icon: fileIcon(Cell32SvgUrl) },
  { type: "Presentation", extension: ".pptx", icon: fileIcon(Slide32SvgUrl) },
  { type: "PDF form", extension: ".pdf", icon: fileIcon(Pdf32SvgUrl) },
];

const fileType = (i: number) => FILE_TYPES[i % FILE_TYPES.length];

const iconOf = (row: FileRow) =>
  FILE_TYPES.find(({ type }) => type === row.type)?.icon;

const ROWS: FileRow[] = Array.from({ length: 30 }, (_, i) => ({
  id: i + 1,
  name: `Quarterly report ${String(i + 1).padStart(2, "0")}${fileType(i).extension}`,
  author: AUTHORS[i % AUTHORS.length],
  modified: `2026-10-${String((i % 28) + 1).padStart(2, "0")}`,
  size: `${(i * 37) % 900} KB`,
  type: fileType(i).type,
}));

/** A file's name without its extension: the text the name cell holds itself. */
const baseName = (row: FileRow) => row.name.slice(0, row.name.lastIndexOf("."));

/**
 * The name cell of the client's files table: the file's icon, then its name
 * with the extension greyed. With `checkbox` the icon is the row's checkbox,
 * shown under the pointer and on a selected row.
 */
const FileName = ({
  row,
  checkbox,
  children,
}: {
  row: FileRow;
  checkbox?: {
    checked: boolean;
    loading?: boolean;
    onChange: (checked: boolean) => void;
  };
  children?: React.ReactNode;
}) => (
  <div className={styles.nameCell}>
    {checkbox ? (
      <DataTableRowCheckbox
        icon={iconOf(row)}
        label={`Select ${row.name}`}
        {...checkbox}
      />
    ) : (
      <span className={styles.icon} aria-hidden="true">
        {iconOf(row)}
      </span>
    )}
    <Link
      type={LinkType.page}
      title={row.name}
      fontSize="13px"
      fontWeight={600}
      className={styles.name}
      isTextOverflow
      truncate
    >
      {baseName(row)}
      <span className={styles.extension}>
        {row.name.slice(row.name.lastIndexOf("."))}
      </span>
    </Link>
    {children}
  </div>
);

/** A secondary cell, in the grey the client's files table uses. */
const side = (value: React.ReactNode) => (
  <Text
    className={styles.side}
    fontSize="12px"
    fontWeight={600}
    color={globalColors.gray}
    truncate
  >
    {value}
  </Text>
);

const COLUMNS: DataTableColumn<FileRow>[] = [
  {
    id: "Name",
    title: "Name",
    width: { type: "fill" },
    sortKey: "title",
    cell: (row) => <FileName row={row} />,
  },
  {
    id: "Author",
    title: "Author",
    width: { type: "flex" },
    sortKey: "author",
    hideable: true,
    cell: (row) => side(row.author),
  },
  {
    id: "Modified",
    title: "Modified",
    width: { type: "flex" },
    sortKey: "modified",
    hideable: true,
    cell: (row) => side(row.modified),
  },
  {
    id: "Size",
    title: "Size",
    width: { type: "flex" },
    sortKey: "size",
    hideable: true,
    // <bdi>, as user data in a table should be: in right-to-left "0 KB" stays
    // "0 KB" instead of turning into "KB 0".
    cell: (row) => side(<bdi>{row.size}</bdi>),
  },
  {
    id: "Type",
    title: "Type",
    width: { type: "flex" },
    hideable: true,
    cell: (row) => side(row.type),
  },
  settingsColumn<FileRow>({ title: "Choose columns" }),
];

/** Holds which columns are hidden, as a consumer's store would. */
const useColumnVisibility = (columns: DataTableColumn<FileRow>[]) => {
  const [hidden, setHidden] = useState<string[]>(() =>
    columns.filter((c) => c.visible === false).map((c) => c.id),
  );

  const visibleColumns = useMemo(
    () => columns.map((c) => ({ ...c, visible: !hidden.includes(c.id) })),
    [columns, hidden],
  );

  const onColumnVisibilityChange = useCallback(
    (id: string, visible: boolean) =>
      setHidden((prev) =>
        visible ? prev.filter((x) => x !== id) : [...prev, id],
      ),
    [],
  );

  return { columns: visibleColumns, onColumnVisibilityChange };
};

// An instantiation of the generic component, so that the story's args are
// typed for these rows.
const FilesTable = DataTable<FileRow>;

/**
 * The table as the client draws it: under the pointer a file's icon turns
 * into its checkbox, and a click on the row or the box selects it. The
 * `getRowProps` given adds to that state.
 */
const SelectableTable = ({
  getRowProps,
  initialSelected = [],
  ...args
}: React.ComponentProps<typeof FilesTable> & {
  initialSelected?: number[];
}) => {
  const [selected, setSelected] = useState(initialSelected);

  const toggle = useCallback(
    (id: number, checked?: boolean) =>
      setSelected((prev) => {
        const rest = prev.filter((x) => x !== id);
        return (checked ?? !prev.includes(id)) ? [...rest, id] : rest;
      }),
    [],
  );

  const columns = useMemo(
    () =>
      args.columns.map((column) =>
        column.id === "Name"
          ? {
              ...column,
              cell: (row: FileRow) => (
                <FileName
                  row={row}
                  checkbox={{
                    checked: selected.includes(row.id),
                    onChange: (checked) => toggle(row.id, checked),
                  }}
                />
              ),
            }
          : column,
      ),
    [args.columns, selected, toggle],
  );

  const rowProps = useCallback(
    (row: FileRow, index: number): DataTableRowState => ({
      checked: selected.includes(row.id),
      onClick: () => toggle(row.id),
      ...getRowProps?.(row, index),
    }),
    [selected, toggle, getRowProps],
  );

  return <FilesTable {...args} columns={columns} getRowProps={rowProps} />;
};

const meta = {
  title: "UI/Data display/DataTable",
  component: FilesTable,
  parameters: {
    // The Docs page is README.md, rendered by .storybook/blocks/DocsPage.tsx;
    // there is no second description to keep in step with it.
  },
  argTypes: {
    columns: {
      control: false,
      description:
        "Every column, in order, with how it is sized and how its cells render",
    },
    rows: { control: false, description: "The rows, in display order" },
    getRowKey: { control: false, description: "Stable key of a row" },
    sort: {
      control: "object",
      description: "Current sort, highlighted in the header",
    },
    widthStorage: {
      control: false,
      description: "Where the column widths are remembered",
    },
  },
  args: {
    columns: COLUMNS,
    rows: ROWS,
    getRowKey: (row: FileRow) => row.id,
    ariaLabel: "Files",
  },
  render: (args) => <SelectableTable {...args} />,
  decorators: [
    // A story that draws a whole page has gutters of its own.
    (Story, { parameters }) =>
      parameters.noPadding ? (
        <Story />
      ) : (
        <div className={styles.page}>
          <Story />
        </div>
      ),
  ],
} satisfies Meta<typeof FilesTable>;

type Story = StoryObj<typeof meta>;

export default meta;

const SortingTemplate = (args: React.ComponentProps<typeof FilesTable>) => {
  const [sort, setSort] = useState<DataTableSort>({
    key: "title",
    desc: false,
  });

  const rows = useMemo(() => {
    const field: Record<string, keyof FileRow> = {
      title: "name",
      author: "author",
      modified: "modified",
      size: "id",
    };
    const key = field[sort.key];
    const sorted = [...args.rows].sort((a, b) =>
      String(a[key]).localeCompare(String(b[key]), undefined, {
        numeric: true,
      }),
    );
    return sort.desc ? sorted.reverse() : sorted;
  }, [args.rows, sort]);

  const visibility = useColumnVisibility(args.columns);

  return (
    <SelectableTable
      {...args}
      {...visibility}
      rows={rows}
      sort={sort}
      onSortChange={(key) =>
        setSort((prev) => ({
          key,
          desc: prev.key === key ? !prev.desc : false,
        }))
      }
    />
  );
};

export const Default: Story = {
  render: (args) => <SortingTemplate {...args} />,
  parameters: {
    docs: {
      description: {
        story:
          "Name fills 40 % and the other columns share 60 %. A click on a sortable header sorts by it, a second click reverses the order; the table only reports the click, the story sorts the rows. The button at the end of the header shows and hides columns: a hidden column gives its width to its left neighbour, and a shown one takes its share back from there first, from the widest when that neighbour is at its minimum.",
      },
      source: {
        code: `const [sort, setSort] = useState<DataTableSort>({ key: "title", desc: false });
const [hidden, setHidden] = useState<string[]>([]);

const columns = useMemo(
  () => [
    ...allColumns.map((c) => ({ ...c, visible: !hidden.includes(c.id) })),
    settingsColumn({ title: "Choose columns" }),
  ],
  [hidden],
);

<DataTable
  columns={columns}
  rows={rows}
  getRowKey={(row) => row.id}
  sort={sort}
  onSortChange={(key) =>
    setSort((prev) => ({ key, desc: prev.key === key ? !prev.desc : false }))
  }
  onColumnVisibilityChange={(id, visible) =>
    setHidden((prev) => (visible ? prev.filter((x) => x !== id) : [...prev, id]))
  }
/>`,
      },
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const header = (id: string) =>
      canvas.queryByTestId(`data-table-header-${id}`);

    await expect(header("Name")).toHaveAttribute("aria-sort", "ascending");

    await userEvent.click(canvas.getByRole("button", { name: "Name" }));
    await waitFor(() =>
      expect(header("Name")).toHaveAttribute("aria-sort", "descending"),
    );

    await userEvent.click(canvas.getByRole("button", { name: "Author" }));
    await waitFor(() =>
      expect(header("Author")).toHaveAttribute("aria-sort", "ascending"),
    );
    await expect(header("Name")).not.toHaveAttribute("aria-sort");

    // Hide Type through the settings menu, then show it again.
    const typeItem = () =>
      within(screen.getByTestId("data-table-settings-Type")).getByRole(
        "checkbox",
      );
    await userEvent.click(
      canvas.getByRole("button", { name: "Choose columns" }),
    );
    await userEvent.click(typeItem());
    await waitFor(() => expect(header("Type")).toBeNull());
    await userEvent.click(typeItem());
    await waitFor(() => expect(header("Type")).not.toBeNull());
    await userEvent.keyboard("{Escape}");
    // Leave the table at rest, without the settings button's focus ring.
    (document.activeElement as HTMLElement | null)?.blur();
  },
};

const NarrowTemplate = (args: React.ComponentProps<typeof FilesTable>) => {
  const visibility = useColumnVisibility(args.columns);

  return (
    <div className={styles.narrow}>
      <SelectableTable {...args} {...visibility} />
    </div>
  );
};

export const Compact: Story = {
  render: (args) => <NarrowTemplate {...args} />,
  parameters: {
    docs: {
      description: {
        story:
          "560 px cannot hold Name at 210 px and four columns at 110 px, so only Name and the fixed columns render, and the settings button is disabled: the design's rule for a small screen or an open side panel. The columns come back, in their old proportions, as soon as they fit.",
      },
      source: {
        code: `<div className={styles.narrow}>
  <DataTable
    columns={columns}
    rows={rows}
    getRowKey={(row) => row.id}
    onCompactChange={setCompact}
  />
</div>`,
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await waitFor(() =>
      expect(
        canvas
          .getAllByRole("columnheader")
          .map((cell) => cell.getAttribute("data-column-id")),
      ).toEqual(["Name", "Settings"]),
    );
    await expect(
      canvas.getByRole("button", { name: "Choose columns" }),
    ).toBeDisabled();
  },
};

const InfoPanelTemplate = (args: React.ComponentProps<typeof FilesTable>) => {
  const visibility = useColumnVisibility(args.columns);
  // A real record, so that what the panel does not write can be checked.
  const widthStorage = useMemo(
    () => createLocalStorageWidths("storybook-data-table-info-panel"),
    [],
  );
  const [panel, setPanel] = useState(false);
  const [body, setBody] = useState<HTMLDivElement | null>(null);
  // The table's header sticks below what the section pins above its body.
  const pinnedHeight = useSectionPinnedHeight(body);
  const [file] = args.rows;

  return (
    <div className={styles.sectionPage}>
      <Section
        currentDeviceType={DeviceType.desktop}
        withBodyScroll
        settingsStudio={false}
        canDisplay
        isInfoPanelAvailable
        isInfoPanelVisible={panel}
        setIsInfoPanelVisible={setPanel}
      >
        <Section.SectionHeader>
          {/* The header and its toggle are siblings, laid out as the client's section lays them out. */}
          <div className={styles.sectionHeader}>
            <Navigation
              title="My documents"
              currentDeviceType={DeviceType.desktop}
              isRootFolder
              showTitle
              showRootFolderTitle
              titleIcon=""
              rootRoomTitle=""
              showNavigationButton={false}
              navigationItems={[]}
              canCreate={false}
              withMenu={false}
              isTrashFolder={false}
              isDesktop
              isFrame={false}
              isPublicRoom={false}
              withLogo={false}
              burgerLogo=""
              onClickFolder={() => {}}
              onBackToParentFolder={() => {}}
              getContextOptionsFolder={() => []}
              getContextOptionsPlus={() => []}
              onPlusClick={() => {}}
              isInfoPanelVisible={panel}
              toggleInfoPanel={() => setPanel((open) => !open)}
              titles={{
                infoPanel: "Info panel",
                actions: "Actions",
                contextMenu: "Context menu",
              }}
            />
          </div>
        </Section.SectionHeader>
        <Section.SectionBody>
          <div
            ref={setBody}
            style={
              {
                "--data-table-header-top": `${pinnedHeight}px`,
              } as React.CSSProperties
            }
          >
            <SelectableTable
              {...args}
              {...visibility}
              widthStorage={widthStorage}
            />
          </div>
        </Section.SectionBody>
        <Section.InfoPanelHeader>
          <div className={styles.infoPanelHeader}>
            <Text fontSize="16px" fontWeight={700}>
              {file.name}
            </Text>
          </div>
        </Section.InfoPanelHeader>
        <Section.InfoPanelBody>
          <div className={styles.infoPanelBody}>
            <Text>{`${file.type} · ${file.size} · modified ${file.modified}`}</Text>
          </div>
        </Section.InfoPanelBody>
      </Section>
    </div>
  );
};

export const WithInfoPanel: Story = {
  render: (args) => <InfoPanelTemplate {...args} />,
  parameters: {
    layout: "fullscreen",
    noPadding: true,
    docs: {
      description: {
        story:
          "The table in a section with its info panel. Opening the panel only narrows the table: its proportions are shares, so they stay and nothing is stored. A table too narrow for its columns turns compact until the panel closes.",
      },
      source: {
        code: `<Section
  currentDeviceType={DeviceType.desktop}
  withBodyScroll
  canDisplay
  isInfoPanelAvailable
  isInfoPanelVisible={infoPanelVisible}
  setIsInfoPanelVisible={setInfoPanelVisible}
>
  <Section.SectionHeader>
    <Navigation
      title="My documents"
      isInfoPanelVisible={infoPanelVisible}
      toggleInfoPanel={() => setInfoPanelVisible((open) => !open)}
    />
  </Section.SectionHeader>
  <Section.SectionBody>
    <DataTable columns={columns} rows={rows} getRowKey={(row) => row.id} widthStorage={widthStorage} />
  </Section.SectionBody>
  <Section.InfoPanelHeader>
    <InfoPanelHeader file={selectedFile} />
  </Section.InfoPanelHeader>
  <Section.InfoPanelBody>
    <InfoPanelBody file={selectedFile} />
  </Section.InfoPanelBody>
</Section>`,
      },
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const table = canvas.getByTestId("data-table");
    const grid = () => table.style.getPropertyValue("--data-table-grid");
    const before = grid();
    const wide = table.getBoundingClientRect().width;

    await userEvent.click(canvas.getByRole("button", { name: "Info panel" }));
    await waitFor(() =>
      expect(table.getBoundingClientRect().width).toBeLessThan(wide),
    );

    const toggle = canvas.getByRole("button", { name: "Info panel" });
    await userEvent.click(toggle);
    await waitFor(() => expect(grid()).toBe(before));
    // Leave the page at rest, without the toggle's focus ring.
    toggle.blur();
  },
};

const savedWidths = createMemoryWidths({
  Name: 0.3,
  Author: 0.3,
  Modified: 0.15,
  Size: 0.1,
  Type: 0.15,
});

export const SavedWidths: Story = {
  args: {
    widthStorage: savedWidths,
  },
  parameters: {
    docs: {
      description: {
        story:
          "Widths restored from a stored record, as shares of the table rather than pixels, so they look the same at any window width. The record here lives in memory; `createLocalStorageWidths(key)` keeps it between visits.",
      },
      source: {
        code: `const widthStorage = useMemo(
  () => createLocalStorageWidths(\`filesColumnsWidths=\${userId}\`),
  [userId],
);

<DataTable columns={columns} rows={rows} getRowKey={(row) => row.id} widthStorage={widthStorage} />`,
      },
    },
  },
};

const RememberedWidthsTemplate = (
  args: React.ComponentProps<typeof FilesTable>,
) => {
  const files = useMemo(
    () => createLocalStorageWidths("storybook-data-table-files"),
    [],
  );
  const trash = useMemo(
    () => createLocalStorageWidths("storybook-data-table-trash"),
    [],
  );

  return (
    <div className={styles.stack}>
      <SelectableTable
        {...args}
        rows={args.rows.slice(0, 4)}
        widthStorage={files}
        ariaLabel="Files"
        testId="data-table-files"
      />
      <SelectableTable
        {...args}
        rows={args.rows.slice(4, 8)}
        widthStorage={trash}
        ariaLabel="Trash"
        testId="data-table-trash"
      />
    </div>
  );
};

export const RememberedWidths: Story = {
  render: (args) => <RememberedWidthsTemplate {...args} />,
  parameters: {
    docs: {
      description: {
        story:
          "Two tables on one page, each remembering its widths in `localStorage` under its own key. Resize one and reload: each comes back as it was, and neither reads the other's record. A window of another width shows the same proportions.",
      },
      source: {
        code: `const files = useMemo(() => createLocalStorageWidths(\`filesColumnsWidths=\${userId}\`), [userId]);
const trash = useMemo(() => createLocalStorageWidths(\`trashColumnsWidths=\${userId}\`), [userId]);

<DataTable columns={columns} rows={files} getRowKey={(row) => row.id} widthStorage={files} />
<DataTable columns={columns} rows={trash} getRowKey={(row) => row.id} widthStorage={trash} />`,
      },
    },
  },
  // No play function: anything it did would be stored, and the story is about
  // what a visit finds. __tests__/data-table/data-table-storage.spec.ts drives
  // it across reloads and windows.
};

const ResizingTemplate = (args: React.ComponentProps<typeof FilesTable>) => {
  const visibility = useColumnVisibility(args.columns);
  const widthStorage = useMemo(() => createMemoryWidths(), []);

  return (
    <SelectableTable {...args} {...visibility} widthStorage={widthStorage} />
  );
};

export const Resizing: Story = {
  render: (args) => <ResizingTemplate {...args} />,
  parameters: {
    docs: {
      description: {
        story:
          "Drag the edge of a header: the column grows and the columns on the side the pointer moves to shrink, nearest first, down to 110 px (210 px for Name), so the table never gets wider. A focused edge moves with the arrow keys, 10 px a press or 50 px with Shift; a double click resets to 40/60. The widths are stored when the pointer is released.",
      },
      source: {
        code: `<DataTable
  columns={columns}
  rows={rows}
  getRowKey={(row) => row.id}
  widthStorage={widthStorage}
/>`,
      },
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const edge = canvas.getByTestId("data-table-resize-Name");
    const before = Number(edge.getAttribute("aria-valuenow"));

    edge.focus();
    await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");

    // ArrowRight grows the column in left-to-right and shrinks it in
    // right-to-left; either way the share moves.
    await waitFor(() =>
      expect(Number(edge.getAttribute("aria-valuenow"))).not.toBe(before),
    );

    await userEvent.dblClick(edge);
    await waitFor(() =>
      expect(Number(edge.getAttribute("aria-valuenow"))).toBe(before),
    );
  },
};

const MENU_OPTIONS = [
  { key: "open", label: "Open" },
  { key: "rename", label: "Rename" },
  { key: "delete", label: "Delete" },
];

const ROW_COLUMNS: DataTableColumn<FileRow>[] = [
  ...COLUMNS.slice(0, -1),
  settingsColumn<FileRow>({ title: "Choose columns", withContextMenu: true }),
];

const RowsTemplate = (args: React.ComponentProps<typeof FilesTable>) => {
  const [menuRow, setMenuRow] = useState<number | null>(null);
  const visibility = useColumnVisibility(args.columns);

  const getRowProps = useCallback(
    (row: FileRow): DataTableRowState => ({
      active: menuRow === row.id,
      contextMenu: {
        options: MENU_OPTIONS,
        title: "Actions",
        onOpen: () => setMenuRow(row.id),
        onClose: () => setMenuRow(null),
      },
    }),
    [menuRow],
  );

  return (
    <SelectableTable {...args} {...visibility} getRowProps={getRowProps} />
  );
};

export const RowsAndMenus: Story = {
  args: { columns: ROW_COLUMNS, rows: ROWS.slice(0, 8) },
  render: (args) => <RowsTemplate {...args} />,
  parameters: {
    docs: {
      description: {
        story:
          "`getRowProps` gives each row its state: a click selects it, and every row has a menu, opened by the button at its end or a right-click anywhere in it. The button shares the settings column, as in the old table; `contextMenuColumn()` gives it a column of its own in a table without settings.",
      },
      source: {
        code: `const getRowProps = useCallback(
  (row: FileRow): DataTableRowState => ({
    checked: selected.includes(row.id),
    active: menuRow === row.id,
    onClick: () => toggle(row.id),
    contextMenu: {
      options,
      title: "Actions",
      onOpen: () => setMenuRow(row.id),
      onClose: () => setMenuRow(null),
    },
  }),
  [selected, menuRow],
);

<DataTable
  columns={[...columns, settingsColumn({ title: "Choose columns", withContextMenu: true })]}
  rows={rows}
  getRowKey={(row) => row.id}
  getRowProps={getRowProps}
/>`,
      },
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const row = () => canvas.getAllByTestId("data-table-row")[1];

    // On a plain cell: the name is a link, which keeps the focus.
    await userEvent.click(within(row()).getByText(ROWS[1].modified));
    await waitFor(() => expect(row()).toHaveClass("checked"));

    await userEvent.pointer({
      keys: "[MouseRight]",
      target: within(row()).getByText(ROWS[1].author),
    });
    await waitFor(() => expect(screen.getByText("Rename")).toBeInTheDocument());
    await userEvent.keyboard("{Escape}");
  },
};

// One row in each state the table draws, named after it.
const STATE_ROWS: [string, DataTableRowState][] = [
  ["Plain", {}],
  ["Keyboard cursor (caret)", { caret: true }],
  ["Selected (checked)", { checked: true }],
  ["Menu open (active)", { active: true }],
  ["Folder taking a drop (dropTarget)", { dropTarget: true }],
  ["Folder under the drop (dropOver)", { dropTarget: true, dropOver: true }],
  ["Cannot take the drop (dimmed)", { dimmed: true }],
  ["Just created (highlight)", { highlight: true }],
  ["Operation running (busy)", { busy: true }],
  ["Plain", {}],
];

const StatesTemplate = () => {
  const [selected, setSelected] = useState<number[]>([]);
  const isChecked = useCallback(
    (row: FileRow) =>
      !!STATE_ROWS[row.id - 1][1].checked || selected.includes(row.id),
    [selected],
  );

  const rows = useMemo(
    () =>
      STATE_ROWS.map(([name], i) => ({
        ...ROWS[i],
        name: `${i}. ${name}${fileType(i).extension}`,
      })),
    [],
  );

  const columns = useMemo<DataTableColumn<FileRow>[]>(
    () => [
      {
        ...COLUMNS[0],
        cell: (row) => (
          <FileName
            row={row}
            checkbox={{
              checked: isChecked(row),
              loading: row.id === 9,
              onChange: (checked) =>
                setSelected((prev) =>
                  checked
                    ? [...prev, row.id]
                    : prev.filter((id) => id !== row.id),
                ),
            }}
          >
            <DataTableRowActions>
              <IconButton
                iconNode={<InvitationLinkReactSvg />}
                size={16}
                isClickable
                title="Copy link"
                ariaLabel={`Copy link to ${row.name}`}
              />
            </DataTableRowActions>
          </FileName>
        ),
      },
      ...ROW_COLUMNS.slice(1),
    ],
    [isChecked],
  );

  const getRowProps = useCallback(
    (row: FileRow): DataTableRowState => ({
      ...STATE_ROWS[row.id - 1][1],
      checked: isChecked(row),
      contextMenu: { options: MENU_OPTIONS, title: "Actions" },
      testId: `state-row-${row.id - 1}`,
    }),
    [isChecked],
  );

  return (
    <div className={styles.bleed}>
      <FilesTable
        columns={columns}
        rows={rows}
        getRowKey={(row) => row.id}
        getRowProps={getRowProps}
        ariaLabel="Files"
      />
    </div>
  );
};

export const RowStates: Story = {
  render: () => <StatesTemplate />,
  parameters: {
    docs: {
      description: {
        story:
          "Each row in one state the table draws. A row in a state stretches its strip into the page's gutters (`--data-table-row-bleed-start` / `-end`, 20 px here). The file's icon turns into the row's checkbox under the pointer, on a selected row and on keyboard focus. The link button shows only there.",
      },
      source: {
        code: `const getRowProps = (row: FileRow): DataTableRowState => ({
  checked: isSelected(row),
  active: row.id === menuRow,
  caret: row.id === cursorRow,
  hover: !isDragging,
  dropTarget: isDragging && row.isFolder,
  dimmed: isDragging && !row.isFolder,
  highlight: row.id === createdRow,
  busy: isRunning(row),
});

cell: (row) => (
  <>
    <DataTableRowCheckbox
      icon={<FileTypeIcon file={row} />}
      label={\`Select \${row.name}\`}
      checked={isSelected(row)}
      onChange={(checked) => select(row, checked)}
    />
    {row.name}
    <DataTableRowActions>
      <IconButton iconNode={<LinkIcon />} size={16} isClickable ariaLabel={\`Copy link to \${row.name}\`} />
    </DataTableRowActions>
  </>
)`,
      },
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const row = (i: number) => canvas.getByTestId(`state-row-${i}`);

    // The hidden checkbox is still in the tab order; focused, it shows, and
    // Space ticks the row through the consumer's state.
    const checkbox = within(row(0)).getByRole("checkbox", {
      name: /^Select 0\./,
    });
    checkbox.focus();
    await userEvent.keyboard(" ");
    await waitFor(() =>
      expect(row(0)).toHaveAttribute("aria-selected", "true"),
    );
    await userEvent.keyboard(" ");
    await waitFor(() =>
      expect(row(0)).toHaveAttribute("aria-selected", "false"),
    );
    checkbox.blur();

    // A row with an operation running shows a loader, not the checkbox.
    await expect(within(row(8)).queryByRole("checkbox")).toBeNull();
  },
};

type IndexedRow = FileRow & { index: number };

const INDEXED_ROWS: IndexedRow[] = ROWS.slice(0, 8).map((row, i) => ({
  ...row,
  index: i + 1,
}));

const indexColumn = (
  move?: (id: number, by: number) => void,
): DataTableColumn<IndexedRow> => ({
  id: "Index",
  title: "#",
  width: { type: "fixed", size: move ? 88 : 48 },
  cell: (row) =>
    move ? (
      <IndexIconButtons
        onUpIndexClick={() => move(row.id, -1)}
        onDownIndexClick={() => move(row.id, 1)}
      />
    ) : (
      side(row.index)
    ),
});

const IndexedTable = DataTable<IndexedRow>;

const IndexEditingTemplate = () => {
  const [rows, setRows] = useState(INDEXED_ROWS);
  const [editing, setEditing] = useState(false);

  const move = useCallback((id: number, by: number) => {
    setRows((prev) => {
      const from = prev.findIndex((row) => row.id === id);
      const to = from + by;
      if (to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      [next[from], next[to]] = [next[to], next[from]];
      return next.map((row, i) => ({ ...row, index: i + 1 }));
    });
  }, []);

  // Reordering is another set of columns, not a mode the table knows: the
  // index column grows its buttons, and the settings lose the row menu.
  const columns = useMemo<DataTableColumn<IndexedRow>[]>(
    () => [
      indexColumn(editing ? move : undefined),
      ...(COLUMNS.slice(0, -1) as DataTableColumn<IndexedRow>[]),
      settingsColumn<IndexedRow>({
        title: "Choose columns",
        withContextMenu: !editing,
        disabled: editing,
      }),
    ],
    [editing, move],
  );

  const getRowProps = useCallback(
    (): DataTableRowState => ({
      contextMenu: { options: MENU_OPTIONS, title: "Actions" },
    }),
    [],
  );

  return (
    <>
      <div className={styles.toolbar}>
        <Button
          size={ButtonSize.small}
          primary={editing}
          label={editing ? "Done" : "Reorder"}
          onClick={() => setEditing((value) => !value)}
        />
      </div>
      <IndexedTable
        columns={columns}
        rows={rows}
        getRowKey={(row) => row.id}
        getRowProps={getRowProps}
        renderRow={({ row, index, rowProps }) => (
          <DataTableRow
            row={row}
            index={index}
            {...rowProps}
            className={editing ? styles.grabbing : undefined}
          />
        )}
        ariaLabel="Files"
      />
    </>
  );
};

export const IndexEditing: Story = {
  render: () => <IndexEditingTemplate />,
  parameters: {
    docs: {
      description: {
        story:
          "A virtual data room numbers its files. Reordering them is a different set of columns rather than a mode of the table: a wider index column with buttons, the settings disabled and no row menu. `renderRow` changes the cursor of every row while it lasts.",
      },
      source: {
        code: `const columns = useMemo(
  () => [
    indexColumn(editing ? move : undefined),
    ...fileColumns,
    settingsColumn({ title: "Choose columns", withContextMenu: !editing, disabled: editing }),
  ],
  [editing],
);

<DataTable
  columns={columns}
  rows={rows}
  getRowKey={(row) => row.id}
  renderRow={({ row, index, rowProps }) => (
    <DataTableRow
      row={row}
      index={index}
      {...rowProps}
      className={editing ? styles.grabbing : undefined}
    />
  )}
/>`,
      },
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const menuButtons = () =>
      canvas.queryAllByTestId("data-table-context-menu-button");

    await expect(menuButtons()).toHaveLength(INDEXED_ROWS.length);

    await userEvent.click(canvas.getByRole("button", { name: "Reorder" }));
    await waitFor(() => expect(menuButtons()).toHaveLength(0));
    await expect(
      canvas.getByRole("button", { name: "Choose columns" }),
    ).toBeDisabled();

    const second = baseName(INDEXED_ROWS[1]);
    await userEvent.click(
      within(canvas.getAllByTestId("data-table-row")[1]).getByTestId(
        "index-up-icon",
      ),
    );
    await waitFor(() =>
      expect(
        within(canvas.getAllByTestId("data-table-row")[0]).getByText(second),
      ).toBeInTheDocument(),
    );

    await userEvent.click(canvas.getByRole("button", { name: "Done" }));
    await waitFor(() =>
      expect(menuButtons()).toHaveLength(INDEXED_ROWS.length),
    );
  },
};

const MANY_ROWS: FileRow[] = Array.from({ length: 10_000 }, (_, i) => ({
  id: i + 1,
  name: `Scan ${String(i + 1).padStart(5, "0")}${fileType(i).extension}`,
  author: AUTHORS[i % AUTHORS.length],
  modified: `2026-10-${String((i % 28) + 1).padStart(2, "0")}`,
  size: `${(i * 37) % 900} KB`,
  type: fileType(i).type,
}));

const VirtualizedTemplate = (args: React.ComponentProps<typeof FilesTable>) => {
  const visibility = useColumnVisibility(args.columns);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const apiRef = useRef<DataTableApi>(null);

  return (
    <>
      <div className={styles.toolbar}>
        <Button
          size={ButtonSize.small}
          label="Go to row 5000"
          onClick={() =>
            apiRef.current?.scrollToIndex(4999, { align: "start" })
          }
        />
      </div>
      <div ref={setScroller} data-testid="scroller" className={styles.scroller}>
        <div className={styles.filterBar}>
          <Text color={globalColors.gray}>
            A filter bar above the table, inside the same scroller
          </Text>
        </div>
        <SelectableTable
          {...args}
          {...visibility}
          virtualize={{ scrollElement: scroller }}
          apiRef={apiRef}
        />
      </div>
    </>
  );
};

export const Virtualized: Story = {
  args: { rows: MANY_ROWS },
  render: (args) => <VirtualizedTemplate {...args} />,
  parameters: {
    docs: {
      description: {
        story:
          "10 000 rows, of which only those in and near the view are in the DOM. The scroller is named by `virtualize.scrollElement`; the content above the table scrolls with it, and the header sticks to its top. `apiRef.scrollToIndex` brings a row into view.",
      },
      source: {
        code: `const apiRef = useRef<DataTableApi>(null);

<div ref={setScroller} className={styles.scroller}>
  <Filter />
  <DataTable
    columns={columns}
    rows={rows}
    getRowKey={(row) => row.id}
    virtualize={{ scrollElement: scroller }}
    apiRef={apiRef}
  />
</div>

apiRef.current?.scrollToIndex(4999, { align: "start" });`,
      },
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const rendered = () => canvas.getAllByTestId("data-table-row");

    await waitFor(() => expect(rendered().length).toBeGreaterThan(5));
    await expect(rendered().length).toBeLessThan(40);

    await userEvent.click(
      canvas.getByRole("button", { name: "Go to row 5000" }),
    );
    await waitFor(() =>
      expect(canvas.getByText("Scan 05000")).toBeInTheDocument(),
    );
    await expect(rendered().length).toBeLessThan(40);

    const scroller = canvas.getByTestId("scroller");
    scroller.scrollTop = scroller.scrollHeight;
    await waitFor(() =>
      expect(canvas.getByText("Scan 10000")).toBeInTheDocument(),
    );
  },
};

const PAGE_SIZE = 100;
const TOTAL = 1000;

const InfiniteScrollTemplate = (
  args: React.ComponentProps<typeof FilesTable>,
) => {
  const visibility = useColumnVisibility(args.columns);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [rows, setRows] = useState(() => MANY_ROWS.slice(0, PAGE_SIZE));
  const [requests, setRequests] = useState(0);

  // A server that answers in 600 ms.
  const onLoadMore = useCallback(async () => {
    setRequests((count) => count + 1);
    await new Promise((resolve) => setTimeout(resolve, 600));
    setRows((prev) => MANY_ROWS.slice(0, prev.length + PAGE_SIZE));
  }, []);

  return (
    <>
      <Text className={styles.toolbar} dataTestId="load-status">
        {`${rows.length} of ${TOTAL} loaded, ${requests} requests`}
      </Text>
      <div ref={setScroller} data-testid="scroller" className={styles.scroller}>
        <SelectableTable
          {...args}
          {...visibility}
          rows={rows}
          virtualize={{ scrollElement: scroller }}
          loadMore={{ hasMore: rows.length < TOTAL, onLoadMore }}
        />
      </div>
    </>
  );
};

export const InfiniteScroll: Story = {
  render: (args) => <InfiniteScrollTemplate {...args} />,
  parameters: {
    docs: {
      description: {
        story:
          "Pages of 100 rows from a server that takes 600 ms, 1 000 in all. Scrolling within 15 rows of the end asks for the next page, once; two skeleton rows stand at the end while it loads. Fling the list and the rows give way to skeletons until it slows down.",
      },
      source: {
        code: `<DataTable
  columns={columns}
  rows={files}
  getRowKey={(file) => file.id}
  virtualize={{ scrollElement: scroller }}
  loadMore={{ hasMore: files.length < total, onLoadMore: fetchMoreFiles }}
/>`,
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const scroller = canvas.getByTestId("scroller");
    const status = canvas.getByTestId("load-status");

    await waitFor(() =>
      expect(canvas.getAllByTestId("data-table-row").length).toBeGreaterThan(5),
    );
    await expect(status).toHaveTextContent("100 of 1000 loaded, 0 requests");

    scroller.scrollTop = scroller.scrollHeight;
    await waitFor(() =>
      expect(
        canvas.getAllByTestId("data-table-skeleton-row").length,
      ).toBeGreaterThan(0),
    );
    await waitFor(
      () => expect(status).toHaveTextContent("200 of 1000 loaded, 1 requests"),
      { timeout: 3000 },
    );
  },
};

export const HiddenColumns: Story = {
  args: {
    columns: COLUMNS.map((column) =>
      column.id === "Modified" || column.id === "Type"
        ? { ...column, visible: false }
        : column,
    ),
  },
  parameters: {
    docs: {
      description: {
        story:
          "Columns with `visible: false` render nothing, in the header or the rows, so the header and the rows always have the same cells.",
      },
      source: {
        code: `const columns = allColumns.map((column) =>
  hidden.includes(column.id) ? { ...column, visible: false } : column,
);`,
      },
    },
  },
};

const CustomizationTemplate = (
  args: React.ComponentProps<typeof FilesTable>,
) => (
  <div className={styles.stack}>
    <div>
      <Text className={styles.caption} fontWeight={600}>
        Default
      </Text>
      <SelectableTable
        {...args}
        initialSelected={[2]}
        testId="data-table-default"
      />
    </div>
    <div className={styles.accent}>
      <Text className={styles.caption} fontWeight={600}>
        With the variables set
      </Text>
      <SelectableTable
        {...args}
        initialSelected={[2]}
        testId="data-table-custom"
      />
    </div>
  </div>
);

export const CssCustomization: Story = {
  args: { rows: ROWS.slice(0, 4) },
  render: (args) => <CustomizationTemplate {...args} />,
  parameters: {
    docs: {
      description: {
        story:
          "The same table with the defaults and with six variables set on a wrapper, the second row selected in both. The variables recolour the header text, the lines and the resize edges, and tint a selected row and a row under the pointer.",
      },
      source: {
        code: `// FilesTable.module.scss, with the kit's palette (styles/variables/_colors.scss)
.accent {
  --data-table-header-text-color: #{$light-blue-main};
  --data-table-header-text-hover-color: #{$light-blue-main-pressed};
  --data-table-border-color: #{$light-blue-hover};
  --data-table-resize-color: #{$light-blue-main};
  --data-table-row-hover-background: #{$light-blue-dropzone-active};
  --data-table-row-selected-background: #{$light-blue-main-active};
}

// FilesTable.tsx
<div className={styles.accent}>
  <DataTable columns={columns} rows={rows} getRowKey={(row) => row.id} />
</div>`,
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const custom = within(canvas.getByTestId("data-table-custom"));

    await expect(custom.getByText("Author")).toHaveStyle({
      color: "rgb(71, 129, 209)",
    });
    await expect(custom.getByTestId("data-table-header")).toHaveStyle({
      borderBottomColor: "rgb(190, 211, 239)",
    });

    // The tint is on the strip behind the cells, the row's ::before.
    const row = custom.getAllByTestId("data-table-row")[1];
    await expect(row).toHaveClass("checked");
    await expect(getComputedStyle(row, "::before").backgroundColor).toBe(
      "rgba(71, 129, 209, 0.15)",
    );
  },
};
