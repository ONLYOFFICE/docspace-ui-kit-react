import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { screen, render, waitFor, fireEvent } from "@testing-library/react";

import { DeviceType } from "../../enums";
import { Context } from "../../utils/context";

import Section from "./index";
import SectionBody from "./sub-components/SectionBody";
import SectionFilter from "./sub-components/SectionFilter";
import SectionFooter from "./sub-components/SectionFooter";
import SectionHeader from "./sub-components/SectionHeader";
import SectionWarning from "./sub-components/SectionWarning";
import SectionSubmenu from "./sub-components/SectionSubmenu";

// Mock ResizeObserver
class ResizeObserverMock {
  observe() {}

  unobserve() {}

  disconnect() {}
}

global.ResizeObserver = ResizeObserverMock;

describe("<Section />", () => {
  const defaultProps = {
    withBodyScroll: true,
    isHeaderVisible: true,
    isInfoPanelAvailable: false,
    settingsStudio: false,
    isEmptyPage: false,
    maintenanceExist: false,
    snackbarExist: false,
    showText: true,
    secondaryActiveOperations: [],
    primaryOperationsArray: [],
    clearSecondaryProgressData: () => {},
    clearPrimaryProgressData: () => {},
  };

  it("hands its ref the section container", () => {
    const ref = React.createRef<HTMLDivElement>();
    render(
      <Section {...defaultProps} ref={ref}>
        <SectionBody withScroll autoFocus={false} settingsStudio={false}>
          Body Content
        </SectionBody>
      </Section>,
    );

    expect(ref.current).toBe(document.getElementById("section"));
  });

  it("puts a passed aria-* on the section container", () => {
    render(
      <Section {...defaultProps} aria-describedby="section-hint">
        <SectionBody withScroll autoFocus={false} settingsStudio={false}>
          Body Content
        </SectionBody>
      </Section>,
    );

    expect(document.getElementById("section")).toHaveAttribute(
      "aria-describedby",
      "section-hint",
    );
  });

  it("renders all section components correctly", () => {
    render(
      <Section {...defaultProps}>
        <SectionHeader className="header-class">Header Content</SectionHeader>
        <SectionFilter>Filter Content</SectionFilter>
        <SectionBody withScroll autoFocus={false} settingsStudio={false}>
          Body Content
        </SectionBody>
        <SectionFooter>Footer Content</SectionFooter>
        <SectionWarning>Warning Content</SectionWarning>
        <SectionSubmenu>Submenu Content</SectionSubmenu>
      </Section>,
    );

    expect(screen.getByText("Header Content")).toBeInTheDocument();
    expect(screen.getByText("Filter Content")).toBeInTheDocument();
    expect(screen.getByText("Body Content")).toBeInTheDocument();
    expect(screen.getByText("Footer Content")).toBeInTheDocument();
    expect(screen.getByText("Warning Content")).toBeInTheDocument();
    expect(screen.getByText("Submenu Content")).toBeInTheDocument();
  });

  describe("files from the computer dragged over the body", () => {
    const DragProbe = () => {
      const { isFileDragOver } = React.useContext(Context);

      return <span data-testid="drag-probe">{String(!!isFileDragOver)}</span>;
    };

    const fileDrag = (file: File) => ({
      dataTransfer: {
        files: [file],
        items: [{ kind: "file", type: file.type, getAsFile: () => file }],
        types: ["Files"],
      },
    });

    const renderDropSection = (props: Record<string, unknown>) =>
      render(
        <Section {...defaultProps} {...props}>
          <SectionBody withScroll autoFocus={false} settingsStudio={false}>
            <DragProbe />
          </SectionBody>
        </Section>,
      );

    const body = () => document.querySelector(".section-body") as HTMLElement;

    it("tells the content and shows the drop preview while the files are over it", async () => {
      renderDropSection({ dropPreviewLabel: "Plugins", onDrop: vi.fn() });
      const file = new File(["zip"], "plugin.zip", { type: "application/zip" });

      fireEvent.dragEnter(body(), fileDrag(file));
      fireEvent.dragOver(body(), fileDrag(file));

      await waitFor(() =>
        expect(screen.getByTestId("drag-probe")).toHaveTextContent("true"),
      );
      expect(await screen.findByText("Drop to: Plugins")).toBeInTheDocument();
    });

    it("hands the dropped files to onDrop and stops reporting the drag", async () => {
      const onDrop = vi.fn();
      renderDropSection({ dropPreviewLabel: "Plugins", onDrop });
      const file = new File(["zip"], "plugin.zip", { type: "application/zip" });

      fireEvent.dragEnter(body(), fileDrag(file));
      fireEvent.dragOver(body(), fileDrag(file));
      await waitFor(() =>
        expect(screen.getByTestId("drag-probe")).toHaveTextContent("true"),
      );
      fireEvent.drop(body(), fileDrag(file));

      await waitFor(() => expect(onDrop).toHaveBeenCalledWith([file]));
      expect(screen.getByTestId("drag-probe")).toHaveTextContent("false");
    });

    it("hands the drag event to onDragLeaveEmpty when the files leave the body", async () => {
      const onDragLeaveEmpty = vi.fn();
      renderDropSection({
        dropPreviewLabel: "Plugins",
        onDrop: vi.fn(),
        onDragLeaveEmpty,
      });
      const file = new File(["zip"], "plugin.zip", { type: "application/zip" });

      fireEvent.dragEnter(body(), fileDrag(file));
      fireEvent.dragOver(body(), fileDrag(file));
      fireEvent.dragLeave(body(), fileDrag(file));

      await waitFor(() => expect(onDragLeaveEmpty).toHaveBeenCalled());
      expect(onDragLeaveEmpty.mock.calls[0][0]).toHaveProperty(
        "type",
        "dragleave",
      );
    });

    it("reports nothing for a drag that carries no files, such as a link dragged inside the page", () => {
      renderDropSection({ dropPreviewLabel: "Plugins", onDrop: vi.fn() });
      const linkDrag = {
        dataTransfer: { files: [], items: [], types: ["text/uri-list"] },
      };

      fireEvent.dragEnter(body(), linkDrag);
      fireEvent.dragOver(body(), linkDrag);

      expect(screen.getByTestId("drag-probe")).toHaveTextContent("false");
      expect(screen.queryByText("Drop to: Plugins")).toBeNull();
    });

    it("reports nothing without a dropPreviewLabel", async () => {
      renderDropSection({ onDrop: vi.fn() });
      const file = new File(["zip"], "plugin.zip", { type: "application/zip" });

      fireEvent.dragEnter(body(), fileDrag(file));
      fireEvent.dragOver(body(), fileDrag(file));

      await waitFor(() =>
        expect(screen.getByTestId("drag-probe")).toHaveTextContent("false"),
      );
      expect(screen.queryByText("Drop to: Plugins")).toBeNull();
    });
  });

  describe("the width the floating corner moves clear of", () => {
    const renderWithInfoPanel = (props: Record<string, unknown>) =>
      render(
        <Section
          {...defaultProps}
          currentDeviceType={DeviceType.desktop}
          isInfoPanelAvailable
          canDisplay
          isInfoPanelVisible
          isInfoPanelResizable
          {...props}
        >
          <SectionBody withScroll autoFocus={false} settingsStudio={false}>
            Body Content
          </SectionBody>
        </Section>,
      );

    afterEach(() => {
      vi.restoreAllMocks();
    });

    const progressOffset = () =>
      document
        .getElementById("section")
        ?.style.getPropertyValue("--operations-progress-info-panel-width");

    it("reports the info panel's width on a desktop, narrowed to fit the window", async () => {
      vi.spyOn(
        HTMLElement.prototype,
        "getBoundingClientRect",
      ).mockImplementation(function mock(this: HTMLElement) {
        const width = this.id === "section" ? 300 : 700;
        return { width, height: 800, top: 0, left: 0 } as DOMRect;
      });
      const onShownInfoPanelWidthChange = vi.fn();

      renderWithInfoPanel({ infoPanelWidth: 700, onShownInfoPanelWidthChange });

      await waitFor(() =>
        expect(onShownInfoPanelWidthChange).toHaveBeenLastCalledWith(584),
      );
      expect(progressOffset()).toBe("584px");
    });

    it("reports the host's width at once, not a default before the panel measures", async () => {
      vi.spyOn(
        HTMLElement.prototype,
        "getBoundingClientRect",
      ).mockImplementation(function mock(this: HTMLElement) {
        const width = this.id === "section" ? 1000 : 720;
        return { width, height: 800, top: 0, left: 0 } as DOMRect;
      });
      const onShownInfoPanelWidthChange = vi.fn();

      renderWithInfoPanel({ infoPanelWidth: 720, onShownInfoPanelWidthChange });
      await waitFor(() => expect(progressOffset()).toBe("720px"));

      expect(onShownInfoPanelWidthChange.mock.calls).toEqual([[720]]);
    });

    it("moves the progress button and reports the width during a drag", async () => {
      vi.spyOn(
        HTMLElement.prototype,
        "getBoundingClientRect",
      ).mockImplementation(function mock(this: HTMLElement) {
        const width = this.id === "section" ? 1000 : 400;
        return { width, height: 800, top: 0, left: 0 } as DOMRect;
      });
      const onShownInfoPanelWidthChange = vi.fn();
      renderWithInfoPanel({ infoPanelWidth: 400, onShownInfoPanelWidthChange });
      await waitFor(() => expect(progressOffset()).toBe("400px"));

      fireEvent.pointerDown(screen.getByTestId("info-panel-resizer"), {
        clientX: 800,
        button: 0,
      });
      fireEvent.pointerMove(window, { clientX: 650 });

      expect(progressOffset()).toBe("550px");
      await waitFor(() =>
        expect(onShownInfoPanelWidthChange).toHaveBeenLastCalledWith(550),
      );

      fireEvent.pointerUp(window);
    });

    it("counts the info panel at its default width below a desktop", () => {
      const onShownInfoPanelWidthChange = vi.fn();

      renderWithInfoPanel({
        currentDeviceType: DeviceType.tablet,
        infoPanelWidth: 651,
        onShownInfoPanelWidthChange,
      });

      expect(onShownInfoPanelWidthChange).toHaveBeenLastCalledWith(400);
    });

    it("reports 0 once the section goes away", () => {
      const onShownInfoPanelWidthChange = vi.fn();
      const { unmount } = renderWithInfoPanel({
        infoPanelWidth: 600,
        onShownInfoPanelWidthChange,
      });

      unmount();

      expect(onShownInfoPanelWidthChange).toHaveBeenLastCalledWith(0);
    });
  });
});
