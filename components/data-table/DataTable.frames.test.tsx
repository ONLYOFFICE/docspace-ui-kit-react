import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { DataTable } from "./DataTable";
import type { DataTableColumn } from "./DataTable.types";

vi.hoisted(() => {
  // Without it React skips the props logging this test exercises.
  console.timeStamp ??= () => {};
});

type Item = { id: number; name: string };

const ITEMS: Item[] = Array.from({ length: 100 }, (_, i) => ({
  id: i,
  name: `File ${i}`,
}));

const COLUMNS: DataTableColumn<Item>[] = [
  { id: "Name", title: "Name", width: { type: "fill" }, cell: (r) => r.name },
];

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(window, "otherOriginFrame");
});

it("follows the window while it holds a frame from another origin", () => {
  vi.spyOn(window, "innerHeight", "get").mockReturnValue(480);
  Object.defineProperty(window, "otherOriginFrame", {
    configurable: true,
    enumerable: true,
    get() {
      throw new DOMException("Blocked a cross-origin frame.", "SecurityError");
    },
  });

  render(
    <DataTable<Item>
      columns={COLUMNS}
      rows={ITEMS}
      getRowKey={(r) => r.id}
      virtualize
    />,
  );

  expect(screen.getByText("File 0")).toBeInTheDocument();
});
