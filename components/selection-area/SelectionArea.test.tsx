import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { screen, render, fireEvent, waitFor } from "@testing-library/react";

import type { TViewAs } from "../../types";

import { SelectionArea } from ".";

const mockOnMove = vi.fn();

const defaultProps = {
  containerClass: "container-class",
  selectableClass: "selectable-class",
  scrollClass: "scroll-class",
  viewAs: "tile" as TViewAs,
  itemsContainerClass: "items-container",
  isRooms: false,
  folderHeaderHeight: 40,
  countTilesInRow: 4,
  defaultHeaderHeight: 48,
  arrayTypes: [
    {
      type: "folders",
      rowGap: 16,
      countOfMissingTiles: 0,
      rowCount: 2,
    },
    {
      type: "files",
      rowGap: 16,
      countOfMissingTiles: 0,
      rowCount: 2,
    },
  ],
  itemClass: "item-class",
  onMove: mockOnMove,
};

const renderComponent = (props = {}) => {
  return render(<SelectionArea {...defaultProps} {...props} />);
};

// A one-column row listing: three rows of 40px from the top of the page, in a
// region carrying `regionClass`. Nothing carries `scrollClass`, so the page's
// own scroller is used.
const mountRows = (regionAttrs: { id?: string; className?: string }) => {
  const region = document.createElement("div");
  if (regionAttrs.id) region.id = regionAttrs.id;
  if (regionAttrs.className) region.className = regionAttrs.className;

  const list = document.createElement("div");
  list.className = "items-container";
  list.getBoundingClientRect = () =>
    ({ top: 0, left: 0, width: 200, height: 120 }) as DOMRect;

  for (let i = 0; i < 3; i += 1) {
    const row = document.createElement("div");
    row.className = "selectable-class";
    row.textContent = `Row ${i + 1}`;
    row.getBoundingClientRect = () =>
      ({ top: i * 40, left: 0, width: 200, height: 40 }) as DOMRect;

    const value = document.createElement("span");
    value.className = "item-class";
    value.setAttribute("value", `row_${i}`);
    row.appendChild(value);
    list.appendChild(row);
  }

  region.appendChild(list);
  document.body.appendChild(region);
  return list.firstElementChild as HTMLElement;
};

const dragDown = (from: HTMLElement, toY: number) => {
  fireEvent.mouseDown(from, { button: 0, clientX: 10, clientY: 5 });
  fireEvent.mouseMove(document, { clientX: 10, clientY: toY });
};

describe("SelectionArea", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    fireEvent.mouseUp(document);
    document.body.innerHTML = "";
  });

  it("renders without crashing", () => {
    renderComponent();
    expect(screen.getByTestId("selection-area")).toBeInTheDocument();
  });

  it("reports clear once a drag passes the threshold", () => {
    const first = mountRows({ id: "sectionScroll" });
    renderComponent({ viewAs: "row" });

    fireEvent.mouseDown(first, { button: 0, clientX: 10, clientY: 5 });
    fireEvent.mouseMove(document, { clientX: 12, clientY: 8 });
    expect(mockOnMove).not.toHaveBeenCalled();

    fireEvent.mouseMove(document, { clientX: 10, clientY: 60 });
    expect(mockOnMove).toHaveBeenNthCalledWith(1, {
      added: [],
      removed: [],
      clear: true,
    });
  });

  it("schedules one report per frame and cancels it on release", () => {
    const scheduled: FrameRequestCallback[] = [];
    const raf = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((callback) => scheduled.push(callback));
    const caf = vi
      .spyOn(window, "cancelAnimationFrame")
      .mockImplementation(() => {});

    const first = mountRows({ id: "sectionScroll" });
    renderComponent({ viewAs: "row" });

    dragDown(first, 60);
    fireEvent.mouseMove(document, { clientX: 10, clientY: 90 });
    expect(scheduled).toHaveLength(1);

    fireEvent.mouseUp(document);
    expect(caf).toHaveBeenCalledWith(1);

    raf.mockRestore();
    caf.mockRestore();
  });

  it("ignores a mouse-down outside #sectionScroll by default", () => {
    const first = mountRows({ className: "my-region" });
    renderComponent({ viewAs: "row" });

    dragDown(first, 60);
    expect(mockOnMove).not.toHaveBeenCalled();
  });

  it("starts in the region named by startAreaSelector", async () => {
    const first = mountRows({ className: "my-region" });
    renderComponent({ viewAs: "row", startAreaSelector: ".my-region" });

    dragDown(first, 60);
    expect(mockOnMove).toHaveBeenCalledWith(
      expect.objectContaining({ clear: true }),
    );

    // Without an element carrying `scrollClass` the page's scroller is used,
    // and the rows the rectangle covers are still worked out.
    await waitFor(() =>
      expect(mockOnMove).toHaveBeenCalledWith(
        expect.objectContaining({
          added: expect.arrayContaining([first]),
        }),
      ),
    );
  });

  it("reports a frame only when the rows it covers change", async () => {
    const first = mountRows({ id: "sectionScroll" });
    // The rectangle is clipped to `containerClass`; jsdom's <html> has no size.
    const container = document.createElement("div");
    container.className = "container-class";
    container.getBoundingClientRect = () =>
      ({ top: 0, left: 0, right: 400, bottom: 400 }) as DOMRect;
    document.body.appendChild(container);
    renderComponent({ viewAs: "row" });
    const reports = () =>
      mockOnMove.mock.calls.filter(([report]) => !report.clear).length;

    dragDown(first, 30);
    await waitFor(() => expect(reports()).toBe(1));

    // Still inside the first row: nothing new to report.
    fireEvent.mouseMove(document, { clientX: 10, clientY: 35 });
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(reports()).toBe(1);

    // Into the second row.
    fireEvent.mouseMove(document, { clientX: 10, clientY: 60 });
    await waitFor(() => expect(reports()).toBe(2));
    expect(mockOnMove).toHaveBeenLastCalledWith({
      added: [first, first.nextElementSibling],
      removed: [first.nextElementSibling?.nextElementSibling],
    });

    // A new drag reports again, even over the same rows.
    fireEvent.mouseUp(document);
    dragDown(first, 60);
    await waitFor(() => expect(reports()).toBe(3));
  });

  it("reports each row once after a scroll during the drag", async () => {
    const first = mountRows({ id: "sectionScroll" });
    const container = document.createElement("div");
    container.className = "container-class";
    container.getBoundingClientRect = () =>
      ({ top: 0, left: 0, right: 400, bottom: 400 }) as DOMRect;
    document.body.appendChild(container);
    renderComponent({ viewAs: "row" });

    dragDown(first, 60);
    // The scroll keeps the rows on screen aside; they are still in the
    // document, so before the fix each one came twice.
    fireEvent.scroll(document);
    fireEvent.mouseMove(document, { clientX: 10, clientY: 70 });

    await waitFor(() =>
      expect(mockOnMove).toHaveBeenLastCalledWith({
        added: [first, first.nextElementSibling],
        removed: [first.nextElementSibling?.nextElementSibling],
      }),
    );
  });
});
