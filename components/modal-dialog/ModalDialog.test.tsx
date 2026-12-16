import React from "react";
import { flushSync } from "react-dom";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { screen, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ModalDialog } from ".";
import { ModalDialogType } from "./ModalDialog.enums";

vi.mock("react-device-detect", () => ({
  isSafari: false,
  isTablet: false,
  isMobileOnly: false,
  isMobile: false,
}));

describe("ModalDialog", () => {
  const mockOnClose = vi.fn();

  const defaultProps = {
    visible: true,
    onClose: mockOnClose,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders modal dialog with header, body and footer", () => {
    render(
      <ModalDialog {...defaultProps}>
        <ModalDialog.Header>Modal Header</ModalDialog.Header>
        <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        <ModalDialog.Footer>Modal Footer</ModalDialog.Footer>
      </ModalDialog>,
    );

    expect(screen.getByTestId("modal")).toBeInTheDocument();
    expect(screen.getByText("Modal Header")).toBeInTheDocument();
    expect(screen.getByText("Modal Body Content")).toBeInTheDocument();
    expect(screen.getByText("Modal Footer")).toBeInTheDocument();
  });

  it("renders where ResizeObserver does not exist", () => {
    vi.stubGlobal("ResizeObserver", undefined);

    try {
      render(
        <ModalDialog {...defaultProps}>
          <ModalDialog.Header>Modal Header</ModalDialog.Header>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
          <ModalDialog.Footer>Modal Footer</ModalDialog.Footer>
        </ModalDialog>,
      );

      expect(screen.getByText("Modal Footer")).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("calls onClose when close button is clicked", async () => {
    render(
      <ModalDialog {...defaultProps}>
        <ModalDialog.Header>Modal Header</ModalDialog.Header>
        <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
      </ModalDialog>,
    );

    const closeButton = screen.getByLabelText("Close");
    await userEvent.click(closeButton);

    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it("does not show close button when isCloseable is false", () => {
    render(
      <ModalDialog {...defaultProps} isCloseable={false}>
        <ModalDialog.Header>Modal Header</ModalDialog.Header>
        <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
      </ModalDialog>,
    );

    const closeButton = screen.queryByLabelText("Close");
    expect(closeButton).not.toBeInTheDocument();
  });

  it("shows loading state when isLoading is true", () => {
    render(
      <ModalDialog {...defaultProps} isLoading>
        <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
      </ModalDialog>,
    );

    const modal = screen.getByTestId("modal");
    const loaderElements = modal.getElementsByClassName("dialog-loader-header");
    expect(loaderElements.length).toBeGreaterThan(0);
    expect(screen.queryByText("Modal Body Content")).not.toBeInTheDocument();
  });

  it("renders container when containerVisible is true (aside only)", () => {
    render(
      <ModalDialog
        {...defaultProps}
        displayType={ModalDialogType.aside}
        containerVisible
      >
        <ModalDialog.Container>Container Content</ModalDialog.Container>
      </ModalDialog>,
    );

    expect(screen.getByText("Container Content")).toBeInTheDocument();
  });

  it("does not render container when containerVisible is false", () => {
    render(
      <ModalDialog
        {...defaultProps}
        displayType={ModalDialogType.aside}
        containerVisible={false}
      >
        <ModalDialog.Container>Container Content</ModalDialog.Container>
        <ModalDialog.Body>Body Content</ModalDialog.Body>
      </ModalDialog>,
    );

    expect(screen.queryByText("Container Content")).not.toBeInTheDocument();
    expect(screen.getByText("Body Content")).toBeInTheDocument();
  });

  it("does not render container for modal type even when containerVisible is true", () => {
    render(
      <ModalDialog
        {...defaultProps}
        displayType={ModalDialogType.modal}
        containerVisible
      >
        <ModalDialog.Container>Container Content</ModalDialog.Container>
        <ModalDialog.Body>Body Content</ModalDialog.Body>
      </ModalDialog>,
    );

    expect(screen.queryByText("Container Content")).not.toBeInTheDocument();
    expect(screen.getByText("Body Content")).toBeInTheDocument();
  });

  describe("Keyboard events", () => {
    it("calls onClose when Escape key is pressed", async () => {
      render(
        <ModalDialog {...defaultProps}>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      await userEvent.keyboard("{Escape}");

      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });

    it("calls onClose when Esc key is pressed", async () => {
      render(
        <ModalDialog {...defaultProps}>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      await userEvent.keyboard("{Escape}");

      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });

    it("does not call onClose on Escape when isCloseable is false", async () => {
      render(
        <ModalDialog {...defaultProps} isCloseable={false}>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      await userEvent.keyboard("{Escape}");

      expect(mockOnClose).not.toHaveBeenCalled();
    });

    it("closes only the last opened dialog on Escape", async () => {
      const onCloseFirst = vi.fn();
      const onCloseSecond = vi.fn();

      const renderDialogs = (firstVisible: boolean, secondVisible: boolean) => (
        <>
          <ModalDialog visible={firstVisible} onClose={onCloseFirst}>
            <ModalDialog.Body>First</ModalDialog.Body>
          </ModalDialog>
          <ModalDialog visible={secondVisible} onClose={onCloseSecond}>
            <ModalDialog.Body>Second</ModalDialog.Body>
          </ModalDialog>
        </>
      );

      const { rerender } = render(renderDialogs(true, true));

      await userEvent.keyboard("{Escape}");

      expect(onCloseSecond).toHaveBeenCalledTimes(1);
      expect(onCloseFirst).not.toHaveBeenCalled();

      rerender(renderDialogs(true, false));
      await userEvent.keyboard("{Escape}");

      expect(onCloseFirst).toHaveBeenCalledTimes(1);
      expect(onCloseSecond).toHaveBeenCalledTimes(1);
    });

    it("treats a mounted dialog opened later as the top one", async () => {
      const onCloseFirst = vi.fn();
      const onCloseSecond = vi.fn();

      const renderDialogs = (firstVisible: boolean) => (
        <>
          <ModalDialog visible={firstVisible} onClose={onCloseFirst}>
            <ModalDialog.Body>First</ModalDialog.Body>
          </ModalDialog>
          <ModalDialog visible onClose={onCloseSecond}>
            <ModalDialog.Body>Second</ModalDialog.Body>
          </ModalDialog>
        </>
      );

      const { rerender } = render(renderDialogs(false));
      rerender(renderDialogs(true));

      await userEvent.keyboard("{Escape}");

      expect(onCloseFirst).toHaveBeenCalledTimes(1);
      expect(onCloseSecond).not.toHaveBeenCalled();
    });

    it("closes only the top dialog when the one under it re-subscribed after it", async () => {
      const onCloseFirst = vi.fn();
      const onCloseSecond = vi.fn();

      const First = ({ revision }: { revision: number }) => (
        <ModalDialog visible onClose={() => onCloseFirst(revision)}>
          <ModalDialog.Body>First</ModalDialog.Body>
        </ModalDialog>
      );

      const Second = React.memo(() => {
        const [visible, setVisible] = React.useState(true);
        const close = React.useCallback(() => {
          onCloseSecond();
          flushSync(() => setVisible(false));
        }, []);

        return (
          <ModalDialog visible={visible} onClose={close}>
            <ModalDialog.Body>Second</ModalDialog.Body>
          </ModalDialog>
        );
      });

      const { rerender } = render(
        <>
          <First revision={0} />
          <Second />
        </>,
      );
      rerender(
        <>
          <First revision={1} />
          <Second />
        </>,
      );

      await userEvent.keyboard("{Escape}");

      expect(onCloseSecond).toHaveBeenCalledTimes(1);
      expect(onCloseFirst).not.toHaveBeenCalled();
    });

    it("calls onBackClick only on the last opened dialog", async () => {
      const onBackFirst = vi.fn();
      const onBackSecond = vi.fn();

      render(
        <>
          <ModalDialog visible onClose={vi.fn()} onBackClick={onBackFirst}>
            <ModalDialog.Body>First</ModalDialog.Body>
          </ModalDialog>
          <ModalDialog visible onClose={vi.fn()} onBackClick={onBackSecond}>
            <ModalDialog.Body>Second</ModalDialog.Body>
          </ModalDialog>
        </>,
      );

      await userEvent.keyboard("{Backspace}");

      expect(onBackSecond).toHaveBeenCalledTimes(1);
      expect(onBackFirst).not.toHaveBeenCalled();
    });

    it("does not call onClose on Escape when visible is false", async () => {
      render(
        <ModalDialog {...defaultProps} visible={false}>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      await userEvent.keyboard("{Escape}");

      expect(mockOnClose).not.toHaveBeenCalled();
    });

    it("calls onBackClick when Backspace key is pressed", async () => {
      const mockOnBackClick = vi.fn();
      render(
        <ModalDialog {...defaultProps} onBackClick={mockOnBackClick}>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      await userEvent.keyboard("{backspace}");

      expect(mockOnBackClick).toHaveBeenCalledTimes(1);
    });

    it("does not call onBackClick when Backspace is pressed in input", async () => {
      const mockOnBackClick = vi.fn();
      render(
        <ModalDialog {...defaultProps} onBackClick={mockOnBackClick}>
          <ModalDialog.Body>
            <input type="text" data-testid="test-input" />
          </ModalDialog.Body>
        </ModalDialog>,
      );

      const input = screen.getByTestId("test-input");
      input.focus();

      await userEvent.keyboard("{backspace}");

      expect(mockOnBackClick).not.toHaveBeenCalled();
    });

    it("does not call onBackClick when Backspace is pressed in textarea", async () => {
      const mockOnBackClick = vi.fn();
      render(
        <ModalDialog {...defaultProps} onBackClick={mockOnBackClick}>
          <ModalDialog.Body>
            <textarea data-testid="test-textarea" />
          </ModalDialog.Body>
        </ModalDialog>,
      );

      const textarea = screen.getByTestId("test-textarea");
      textarea.focus();

      await userEvent.keyboard("{backspace}");

      expect(mockOnBackClick).not.toHaveBeenCalled();
    });
  });

  describe("Display types and sizes", () => {
    it("renders as modal type by default", () => {
      render(
        <ModalDialog {...defaultProps}>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      const content = modal.querySelector(".content");
      expect(content).toHaveClass("displayTypeModal");
    });

    it("renders as aside type when displayType is aside", () => {
      render(
        <ModalDialog {...defaultProps} displayType={ModalDialogType.aside}>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      const content = modal.querySelector(".content");
      expect(content).toHaveClass("displayTypeAside");
    });

    it("applies large class when isLarge is true", () => {
      render(
        <ModalDialog {...defaultProps} isLarge>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      const content = modal.querySelector(".content");
      expect(content).toHaveClass("large");
    });

    it("applies huge class when isHuge is true", () => {
      render(
        <ModalDialog {...defaultProps} isHuge>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      const content = modal.querySelector(".content");
      expect(content).toHaveClass("huge");
    });

    it("applies autoMaxHeight class when autoMaxHeight is true", () => {
      render(
        <ModalDialog {...defaultProps} autoMaxHeight>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      const content = modal.querySelector(".content");
      expect(content).toHaveClass("autoMaxHeight");
    });

    it("applies autoMaxWidth class when autoMaxWidth is true", () => {
      render(
        <ModalDialog {...defaultProps} autoMaxWidth>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      const content = modal.querySelector(".content");
      expect(content).toHaveClass("autoMaxWidth");
    });
  });

  describe("Backdrop and visibility", () => {
    it("shows backdrop when backdropVisible is true (default)", () => {
      render(
        <ModalDialog {...defaultProps}>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      const backdrop = modal.querySelector(".modalBackdropActive");
      expect(backdrop).toBeInTheDocument();
      expect(backdrop).not.toHaveClass("hideBackdrop");
    });

    it("hides backdrop when backdropVisible is false", () => {
      render(
        <ModalDialog {...defaultProps} backdropVisible={false}>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      const backdrop = modal.querySelector(".modalBackdropActive");
      expect(backdrop).toHaveClass("hideBackdrop");
    });

    it("applies visible class when visible is true", () => {
      render(
        <ModalDialog {...defaultProps} visible>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      expect(modal).toHaveClass("modalActive");
    });

    it("does not apply visible class when visible is false", () => {
      render(
        <ModalDialog {...defaultProps} visible={false}>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      expect(modal).not.toHaveClass("modalActive");
    });

    it("calls onClose when backdrop is clicked and closeOnBackdropClick is true", async () => {
      render(
        <ModalDialog {...defaultProps}>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      const backdrop = document.getElementById("modal-onMouseDown-close");
      if (!backdrop) throw new Error("no click-to-close layer");
      await userEvent.click(backdrop);

      expect(mockOnClose).toHaveBeenCalled();
    });

    // The role sits on the content, not on the click-to-close layer that spans
    // the viewport, and the caller's name reaches it. Before, `aria-label` was
    // swept into the rest props and landed on the header -- and only when a
    // header was rendered -- so the dialog could not be named at all.
    it("names the dialog on the element that carries the role", () => {
      render(
        <ModalDialog {...defaultProps} aria-label="Delete room">
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      const dialog = screen.getByRole("dialog");
      expect(dialog).toHaveAttribute("id", "modal-dialog");
      expect(dialog).toHaveAccessibleName("Delete room");
      expect(dialog).toHaveAttribute("aria-modal", "true");
    });

    // Closed, the dialog stays mounted; it used to stay a `role="dialog"`
    // with `aria-modal="true"` as well, telling a screen reader that the
    // whole page behind an invisible dialog was out of bounds.
    it("takes a closed dialog out of the accessibility tree and the Tab order", () => {
      const { rerender } = render(
        <ModalDialog {...defaultProps} visible={false} aria-label="Delete room">
          <ModalDialog.Body>
            <button type="button">Inside</button>
          </ModalDialog.Body>
        </ModalDialog>,
      );

      expect(screen.queryByRole("dialog")).toBeNull();
      const outer = screen.getByTestId("modal");
      expect(outer).toHaveAttribute("aria-hidden", "true");
      expect(outer).toHaveAttribute("inert");
      expect(screen.getByTestId("modal-dialog")).not.toHaveAttribute(
        "aria-modal",
      );

      rerender(
        <ModalDialog {...defaultProps} visible aria-label="Delete room">
          <ModalDialog.Body>
            <button type="button">Inside</button>
          </ModalDialog.Body>
        </ModalDialog>,
      );

      expect(screen.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
      expect(outer).not.toHaveAttribute("aria-hidden");
      expect(outer).not.toHaveAttribute("inert");
    });

    // Opened from the keyboard, the dialog used to leave the focus on the
    // trigger behind it, so Tab walked the page before reaching the dialog.
    it("takes the focus when it opens and hands it back when it closes", () => {
      const Harness = ({ visible }: { visible: boolean }) => (
        <>
          <button type="button">Trigger</button>
          <ModalDialog {...defaultProps} visible={visible} aria-label="Room">
            <ModalDialog.Body>
              <button type="button">Inside</button>
            </ModalDialog.Body>
          </ModalDialog>
        </>
      );
      const { rerender } = render(<Harness visible={false} />);
      const trigger = screen.getByRole("button", { name: "Trigger" });
      trigger.focus();

      rerender(<Harness visible />);
      expect(screen.getByRole("dialog")).toHaveFocus();

      rerender(<Harness visible={false} />);
      expect(trigger).toHaveFocus();
    });

    // A dialog mounted only while it is open, with a field that takes the
    // focus as it mounts (the passphrase dialogs of the client): the field had
    // the focus before the dialog's own effect ran, which used to pass for
    // "nothing to hand back".
    it("hands the focus back after a field inside took it on open", () => {
      const Harness = ({ visible }: { visible: boolean }) => (
        <>
          <button type="button">Trigger</button>
          {visible ? (
            <ModalDialog {...defaultProps} visible aria-label="Room">
              <ModalDialog.Body>
                <input autoFocus aria-label="Name" />
              </ModalDialog.Body>
            </ModalDialog>
          ) : null}
        </>
      );
      const { rerender } = render(<Harness visible={false} />);
      const trigger = screen.getByRole("button", { name: "Trigger" });
      trigger.focus();

      rerender(<Harness visible />);
      expect(screen.getByLabelText("Name")).toHaveFocus();

      rerender(<Harness visible={false} />);
      expect(trigger).toHaveFocus();
    });

    // `hideContent` swaps the content node while the dialog is open (a nested
    // picker in CreateRoomDialog); closing afterwards must still find the
    // focus inside the dialog and hand it back.
    it("hands the focus back after hideContent recreated the content", () => {
      const Harness = ({
        visible,
        hideContent = false,
      }: {
        visible: boolean;
        hideContent?: boolean;
      }) => (
        <>
          <button type="button">Trigger</button>
          <ModalDialog
            {...defaultProps}
            visible={visible}
            hideContent={hideContent}
            aria-label="Room"
          >
            <ModalDialog.Body>
              <input aria-label="Name" />
            </ModalDialog.Body>
          </ModalDialog>
        </>
      );
      const { rerender } = render(<Harness visible={false} />);
      const trigger = screen.getByRole("button", { name: "Trigger" });
      trigger.focus();

      rerender(<Harness visible />);
      rerender(<Harness visible hideContent />);
      rerender(<Harness visible />);
      screen.getByLabelText("Name").focus();

      rerender(<Harness visible={false} />);
      expect(trigger).toHaveFocus();
    });

    it("leaves the focus on a field the dialog's content focused itself", () => {
      const AutoFocused = () => {
        const ref = React.useRef<HTMLInputElement>(null);
        React.useEffect(() => ref.current?.focus(), []);
        return <input ref={ref} aria-label="Name" />;
      };
      render(
        <ModalDialog {...defaultProps}>
          <ModalDialog.Body>
            <AutoFocused />
          </ModalDialog.Body>
        </ModalDialog>,
      );

      expect(screen.getByLabelText("Name")).toHaveFocus();
    });

    it("hides content when hideContent is true", () => {
      render(
        <ModalDialog {...defaultProps} hideContent>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      expect(screen.queryByText("Modal Body Content")).not.toBeInTheDocument();
    });
  });

  describe("Embedded mode", () => {
    it("does not call onClose when embedded is true", async () => {
      render(
        <ModalDialog {...defaultProps} embedded>
          <ModalDialog.Header>Modal Header</ModalDialog.Header>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      const closeButton = screen.queryByLabelText("Close");
      expect(closeButton).not.toBeInTheDocument();
    });

    it("does not call onClose on Escape when embedded is true", async () => {
      render(
        <ModalDialog {...defaultProps} embedded>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      await userEvent.keyboard("{Escape}");

      expect(mockOnClose).not.toHaveBeenCalled();
    });

    it("calls onBackClick on Backspace when embedded is true", async () => {
      const mockOnBackClick = vi.fn();
      render(
        <ModalDialog {...defaultProps} embedded onBackClick={mockOnBackClick}>
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      await userEvent.keyboard("{backspace}");

      expect(mockOnBackClick).toHaveBeenCalledTimes(1);
    });

    it("leaves Backspace to a modal dialog open over the embedded one", async () => {
      const onBackEmbedded = vi.fn();
      const onBackModal = vi.fn();
      render(
        <>
          <ModalDialog visible embedded onBackClick={onBackEmbedded}>
            <ModalDialog.Body>Embedded</ModalDialog.Body>
          </ModalDialog>
          <ModalDialog visible onClose={vi.fn()} onBackClick={onBackModal}>
            <ModalDialog.Body>Modal</ModalDialog.Body>
          </ModalDialog>
        </>,
      );

      await userEvent.keyboard("{backspace}");

      expect(onBackModal).toHaveBeenCalledTimes(1);
      expect(onBackEmbedded).not.toHaveBeenCalled();
    });
  });

  describe("Form functionality", () => {
    it("wraps content in form when withForm is true", () => {
      render(
        <ModalDialog {...defaultProps} withForm>
          <ModalDialog.Body>
            <input type="text" data-testid="form-input" />
          </ModalDialog.Body>
        </ModalDialog>,
      );

      const input = screen.getByTestId("form-input");
      const form = input.closest("form");
      expect(form).toBeInTheDocument();
    });

    it("calls onSubmit when form is submitted", async () => {
      const mockOnSubmit = vi.fn((e) => e.preventDefault());
      render(
        <ModalDialog {...defaultProps} withForm onSubmit={mockOnSubmit}>
          <ModalDialog.Body>
            <button type="submit" data-testid="submit-btn">
              Submit
            </button>
          </ModalDialog.Body>
        </ModalDialog>,
      );

      const submitBtn = screen.getByTestId("submit-btn");
      await userEvent.click(submitBtn);

      expect(mockOnSubmit).toHaveBeenCalledTimes(1);
    });
  });

  describe("Footer and body styling", () => {
    it("applies withFooterBorder class when withFooterBorder is true", () => {
      render(
        <ModalDialog {...defaultProps} withFooterBorder>
          <ModalDialog.Body>Body</ModalDialog.Body>
          <ModalDialog.Footer>Footer</ModalDialog.Footer>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      const footer = modal.querySelector(".footer");
      expect(footer).toHaveClass("withFooterBorder");
    });

    it("applies doubleFooterLine class when isDoubleFooterLine is true", () => {
      render(
        <ModalDialog {...defaultProps} isDoubleFooterLine>
          <ModalDialog.Body>Body</ModalDialog.Body>
          <ModalDialog.Footer>Footer</ModalDialog.Footer>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      const footer = modal.querySelector(".footer");
      expect(footer).toHaveClass("doubleFooterLine");
    });

    it("applies withoutPadding class when withoutPadding is true", () => {
      render(
        <ModalDialog {...defaultProps} withoutPadding>
          <ModalDialog.Body>Body</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      const body = modal.querySelector(".body");
      expect(body).toHaveClass("withoutPadding");
    });

    it("applies withoutHeaderMargin class when withoutHeaderMargin is true", () => {
      render(
        <ModalDialog {...defaultProps} withoutHeaderMargin>
          <ModalDialog.Header>Header</ModalDialog.Header>
          <ModalDialog.Body>Body</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      const header = modal.querySelector(".header");
      expect(header).toHaveClass("withoutHeaderMargin");
    });

    it("applies withBodyScroll class when withBodyScroll is true for aside", () => {
      render(
        <ModalDialog
          {...defaultProps}
          displayType={ModalDialogType.aside}
          withBodyScroll
        >
          <ModalDialog.Body>Body</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      const body = modal.querySelector(".body");
      expect(body).toHaveClass("withBodyScroll");
    });

    it("applies scrollLocked class when isScrollLocked is true", () => {
      render(
        <ModalDialog
          {...defaultProps}
          displayType={ModalDialogType.aside}
          withBodyScroll
          isScrollLocked
        >
          <ModalDialog.Body>Body</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      const body = modal.querySelector(".body");
      expect(body).toHaveClass("scrollLocked");
    });
  });

  describe("Loading states", () => {
    it("shows aside loading skeleton when isLoading is true for aside", () => {
      render(
        <ModalDialog
          {...defaultProps}
          displayType={ModalDialogType.aside}
          isLoading
        >
          <ModalDialog.Body>Modal Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      const skeleton = screen.getByTestId("dialog-aside-skeleton");
      expect(skeleton).toBeInTheDocument();

      const modal = screen.getByTestId("modal");
      const loaderElements = modal.getElementsByClassName(
        "dialog-loader-header",
      );
      expect(loaderElements.length).toBeGreaterThan(0);
      expect(screen.queryByText("Modal Body Content")).not.toBeInTheDocument();
    });
  });

  describe("Custom props", () => {
    it("applies custom className", () => {
      render(
        <ModalDialog {...defaultProps} className="custom-modal">
          <ModalDialog.Body>Body</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      const dialog = modal.querySelector(".dialog");
      expect(dialog).toHaveClass("custom-modal");
    });

    it("applies custom id", () => {
      render(
        <ModalDialog {...defaultProps} id="custom-modal-id">
          <ModalDialog.Body>Body</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = document.getElementById("custom-modal-id");
      expect(modal).toBeInTheDocument();
    });

    it("applies custom zIndex", () => {
      render(
        <ModalDialog {...defaultProps} zIndex={999}>
          <ModalDialog.Body>Body</ModalDialog.Body>
        </ModalDialog>,
      );

      const modal = screen.getByTestId("modal");
      const backdrop = modal.querySelector(".modalBackdropActive");
      expect(backdrop).toHaveStyle({ zIndex: "999" });
    });

    it("uses custom dataTestId", () => {
      render(
        <ModalDialog {...defaultProps} dataTestId="custom-test-id">
          <ModalDialog.Body>Body</ModalDialog.Body>
        </ModalDialog>,
      );

      expect(screen.getByTestId("custom-test-id")).toBeInTheDocument();
    });
  });

  describe("Modal without sections", () => {
    it("renders modal without header", () => {
      render(
        <ModalDialog {...defaultProps}>
          <ModalDialog.Body>Body Content</ModalDialog.Body>
          <ModalDialog.Footer>Footer Content</ModalDialog.Footer>
        </ModalDialog>,
      );

      expect(screen.getByText("Body Content")).toBeInTheDocument();
      expect(screen.getByText("Footer Content")).toBeInTheDocument();
      const modal = screen.getByTestId("modal");
      const header = modal.querySelector(".header");
      expect(header).not.toBeInTheDocument();
    });

    it("renders modal without footer", () => {
      render(
        <ModalDialog {...defaultProps}>
          <ModalDialog.Header>Header Content</ModalDialog.Header>
          <ModalDialog.Body>Body Content</ModalDialog.Body>
        </ModalDialog>,
      );

      expect(screen.getByText("Header Content")).toBeInTheDocument();
      expect(screen.getByText("Body Content")).toBeInTheDocument();
      const modal = screen.getByTestId("modal");
      const footer = modal.querySelector(".footer");
      expect(footer).not.toBeInTheDocument();
    });

    it("renders modal with only body", () => {
      render(
        <ModalDialog {...defaultProps}>
          <ModalDialog.Body>Body Content Only</ModalDialog.Body>
        </ModalDialog>,
      );

      expect(screen.getByText("Body Content Only")).toBeInTheDocument();
      const modal = screen.getByTestId("modal");
      const header = modal.querySelector(".header");
      const footer = modal.querySelector(".footer");
      expect(header).not.toBeInTheDocument();
      expect(footer).not.toBeInTheDocument();
    });
  });

  describe("Body overflow", () => {
    const stubRects = (contentBottom: number, footerBottom: number) =>
      vi
        .spyOn(HTMLElement.prototype, "getBoundingClientRect")
        .mockImplementation(function (this: HTMLElement) {
          const bottom = this.classList.contains("modal-footer")
            ? footerBottom
            : this.id === "modal-dialog"
              ? contentBottom
              : 0;
          return {
            top: 0,
            left: 0,
            right: 400,
            bottom,
            width: 400,
            height: bottom,
            x: 0,
            y: 0,
            toJSON: () => ({}),
          };
        });

    it("makes an overflowing body focusable so the keyboard can scroll it", () => {
      const spy = stubRects(280, 420);

      try {
        render(
          <ModalDialog {...defaultProps}>
            <ModalDialog.Header>Header</ModalDialog.Header>
            <ModalDialog.Body>Long content</ModalDialog.Body>
            <ModalDialog.Footer>Footer</ModalDialog.Footer>
          </ModalDialog>,
        );

        const content = screen.getByTestId("modal-dialog");
        const body = content.querySelector(".modal-body");
        expect(content).toHaveClass("overflowing");
        expect(body).toHaveAttribute("tabindex", "0");
      } finally {
        spy.mockRestore();
      }
    });

    it("does not mark a fitting modal as overflowing or focusable", () => {
      const spy = stubRects(280, 280);

      try {
        render(
          <ModalDialog {...defaultProps}>
            <ModalDialog.Header>Header</ModalDialog.Header>
            <ModalDialog.Body>Short content</ModalDialog.Body>
            <ModalDialog.Footer>Footer</ModalDialog.Footer>
          </ModalDialog>,
        );

        const content = screen.getByTestId("modal-dialog");
        const body = content.querySelector(".modal-body");
        expect(content).not.toHaveClass("overflowing");
        expect(body).not.toHaveAttribute("tabindex");
      } finally {
        spy.mockRestore();
      }
    });

    it("preserves body scrollTop when a DOM mutation re-measures an overflowing modal", async () => {
      const spy = stubRects(280, 420);

      try {
        const { rerender } = render(
          <ModalDialog {...defaultProps}>
            <ModalDialog.Header>Header</ModalDialog.Header>
            <ModalDialog.Body>
              <div>Initial</div>
            </ModalDialog.Body>
            <ModalDialog.Footer>Footer</ModalDialog.Footer>
          </ModalDialog>,
        );

        const content = screen.getByTestId("modal-dialog");
        const body = content.querySelector(".modal-body") as HTMLElement;
        expect(content).toHaveClass("overflowing");

        // Simulate browser resetting scrollTop to 0 whenever the overflowing
        // class is removed before layout is read.
        const origRemove = content.classList.remove.bind(content.classList);
        vi.spyOn(content.classList, "remove").mockImplementation(
          (...tokens) => {
            origRemove(...tokens);
            if (tokens.includes("overflowing")) body.scrollTop = 0;
          },
        );

        body.scrollTop = 180;
        rerender(
          <ModalDialog {...defaultProps}>
            <ModalDialog.Header>Header</ModalDialog.Header>
            <ModalDialog.Body>
              <div>Initial</div>
              <div>Added</div>
            </ModalDialog.Body>
            <ModalDialog.Footer>Footer</ModalDialog.Footer>
          </ModalDialog>,
        );

        await Promise.resolve();
        expect(body.scrollTop).toBe(180);
      } finally {
        spy.mockRestore();
      }
    });

    it("skips overflow detection when withBodyScrollForcibly is enabled", () => {
      const spy = stubRects(280, 420);

      try {
        render(
          <ModalDialog {...defaultProps} withBodyScrollForcibly>
            <ModalDialog.Header>Header</ModalDialog.Header>
            <ModalDialog.Body>Long content</ModalDialog.Body>
            <ModalDialog.Footer>Footer</ModalDialog.Footer>
          </ModalDialog>,
        );

        const content = screen.getByTestId("modal-dialog");
        const body = content.querySelector(".modal-body");
        expect(content).not.toHaveClass("overflowing");
        expect(body).not.toHaveAttribute("tabindex");
      } finally {
        spy.mockRestore();
      }
    });
  });
});
