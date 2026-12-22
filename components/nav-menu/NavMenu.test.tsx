import React, { createRef } from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { NavMenu } from "./NavMenu";
import { NavMenuGroup } from "./NavMenu.types";

const groups: NavMenuGroup[] = [
  {
    id: "enabled",
    label: "Enabled Apps",
    items: [
      {
        id: "ai-files",
        label: "AI Files",
        children: [
          { id: "shared", label: "Shared with me" },
          { id: "favorites", label: "Favorites" },
        ],
      },
      {
        id: "ai-rooms",
        label: "AI Rooms",
        children: [{ id: "rooms-recent", label: "Recent" }],
      },
    ],
  },
  {
    id: "available",
    label: "Available Apps",
    items: [{ id: "ai-agents", label: "AI Agents" }],
  },
];

describe("<NavMenu />", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("rendering", () => {
    it("puts a passed aria-* on the navigation element", () => {
      render(<NavMenu groups={groups} aria-label="Apps" />);
      expect(
        screen.getByRole("navigation", { name: "Apps" }),
      ).toBeInTheDocument();
    });

    it("renders a navigation element", () => {
      render(<NavMenu groups={groups} />);
      expect(screen.getByRole("navigation")).toBeInTheDocument();
    });

    it("renders all group labels", () => {
      render(<NavMenu groups={groups} />);
      expect(screen.getByText("Enabled Apps")).toBeInTheDocument();
      expect(screen.getByText("Available Apps")).toBeInTheDocument();
    });

    it("renders all top-level item labels", () => {
      render(<NavMenu groups={groups} />);
      expect(
        screen.getByRole("button", { name: "AI Files" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "AI Rooms" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "AI Agents" }),
      ).toBeInTheDocument();
    });

    it("renders sub-items expanded when defaultExpandedId is set", () => {
      render(<NavMenu groups={groups} defaultExpandedId="ai-files" />);
      expect(
        screen.getByRole("button", { name: "Shared with me" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Favorites" }),
      ).toBeInTheDocument();
    });

    it("does not render group label element when label is omitted", () => {
      const groupsNoLabel: NavMenuGroup[] = [
        {
          id: "g1",
          items: [{ id: "item-1", label: "Item One" }],
        },
      ];
      render(<NavMenu groups={groupsNoLabel} />);
      expect(screen.queryByText("Enabled Apps")).not.toBeInTheDocument();
    });

    it("applies custom className to the root element", () => {
      render(<NavMenu groups={groups} className="custom-nav" />);
      expect(screen.getByRole("navigation")).toHaveClass("custom-nav");
    });

    it("forwards ref to the nav element", () => {
      const ref = createRef<HTMLElement>();
      render(<NavMenu groups={groups} ref={ref} />);
      expect(ref.current).toBe(screen.getByRole("navigation"));
    });
  });

  describe("expand / collapse", () => {
    it("expands item children on click", async () => {
      render(<NavMenu groups={groups} />);
      const button = screen.getByRole("button", { name: "AI Files" });

      expect(button).toHaveAttribute("aria-expanded", "false");

      await userEvent.click(button);

      expect(button).toHaveAttribute("aria-expanded", "true");
      expect(
        screen.getByRole("button", { name: "Shared with me" }),
      ).toBeInTheDocument();
    });

    it("keeps active item expanded on second click", async () => {
      render(
        <NavMenu
          groups={groups}
          defaultExpandedId="ai-files"
          activeItemId="ai-files"
        />,
      );
      const button = screen.getByRole("button", { name: "AI Files" });

      expect(button).toHaveAttribute("aria-expanded", "true");

      await userEvent.click(button);

      expect(button).toHaveAttribute("aria-expanded", "true");
    });

    it("keeps the section expanded when clicking the parent of the active sub-item", async () => {
      // The selection sits on a sub-item, so its parent is still the active
      // section: clicking it must not collapse the section. Collapsing here
      // used to flicker - the navigation that follows re-expands it.
      render(
        <NavMenu
          groups={groups}
          defaultExpandedId="ai-files"
          activeItemId="shared"
        />,
      );
      const button = screen.getByRole("button", { name: "AI Files" });

      expect(button).toHaveAttribute("aria-expanded", "true");

      await userEvent.click(button);

      expect(button).toHaveAttribute("aria-expanded", "true");
    });

    it("collapses already-expanded item on second click when it is not active", async () => {
      // Active selection is outside this section (an id the menu does not
      // know, so the auto-expand effect leaves the expanded state alone).
      render(
        <NavMenu
          groups={groups}
          defaultExpandedId="ai-files"
          activeItemId="somewhere-else"
        />,
      );
      const button = screen.getByRole("button", { name: "AI Files" });

      expect(button).toHaveAttribute("aria-expanded", "true");

      await userEvent.click(button);

      expect(button).toHaveAttribute("aria-expanded", "false");
    });

    it("collapses previous item when a different item is expanded", async () => {
      render(<NavMenu groups={groups} defaultExpandedId="ai-files" />);

      const filesButton = screen.getByRole("button", { name: "AI Files" });
      const roomsButton = screen.getByRole("button", { name: "AI Rooms" });

      expect(filesButton).toHaveAttribute("aria-expanded", "true");
      expect(roomsButton).toHaveAttribute("aria-expanded", "false");

      await userEvent.click(roomsButton);

      expect(filesButton).toHaveAttribute("aria-expanded", "false");
      expect(roomsButton).toHaveAttribute("aria-expanded", "true");
    });

    it("makes a collapsed section's sub-items inert", async () => {
      // jsdom ignores `inert` when tabbing, so the attribute is what is
      // checked here; the Tab order itself is covered in the browser.
      render(<NavMenu groups={groups} />);
      const filesButton = screen.getByRole("button", { name: "AI Files" });
      const subItem = () =>
        screen.getByText("Shared with me").closest("ul")?.parentElement;

      expect(subItem()).toHaveAttribute("inert");

      await userEvent.click(filesButton);

      expect(subItem()).not.toHaveAttribute("inert");
    });

    it("does not add aria-expanded to items without children", () => {
      render(<NavMenu groups={groups} />);
      const button = screen.getByRole("button", { name: "AI Agents" });
      expect(button).not.toHaveAttribute("aria-expanded");
    });

    it("does not expand when onClick returns false (e.g. opens a modal)", async () => {
      const onClick = vi.fn(() => false);
      const groupsWithModal: NavMenuGroup[] = [
        {
          id: "g1",
          items: [
            {
              id: "ai-files",
              label: "AI Files",
              onClick,
              children: [{ id: "shared", label: "Shared with me" }],
            },
          ],
        },
      ];
      render(<NavMenu groups={groupsWithModal} />);
      const button = screen.getByRole("button", { name: "AI Files" });

      await userEvent.click(button);

      expect(onClick).toHaveBeenCalledOnce();
      expect(button).toHaveAttribute("aria-expanded", "false");
    });

    it("collapses the expanded section when a childless item becomes active", () => {
      const { rerender } = render(
        <NavMenu groups={groups} activeItemId="shared" />,
      );
      const filesButton = screen.getByRole("button", { name: "AI Files" });
      expect(filesButton).toHaveAttribute("aria-expanded", "true");

      // Navigate to a top-level item with no sub-menu (e.g. Overview).
      rerender(<NavMenu groups={groups} activeItemId="ai-agents" />);

      expect(filesButton).toHaveAttribute("aria-expanded", "false");
    });
  });

  describe("keepExpanded", () => {
    it("leaves the open section open when another one is clicked", async () => {
      const user = userEvent.setup();
      render(<NavMenu groups={groups} keepExpanded />);
      const filesButton = screen.getByRole("button", { name: "AI Files" });
      const roomsButton = screen.getByRole("button", { name: "AI Rooms" });

      await user.click(filesButton);
      await user.click(roomsButton);

      expect(filesButton).toHaveAttribute("aria-expanded", "true");
      expect(roomsButton).toHaveAttribute("aria-expanded", "true");
    });

    it("leaves a section open when it is clicked again while not active", async () => {
      const user = userEvent.setup();
      render(<NavMenu groups={groups} keepExpanded />);
      const filesButton = screen.getByRole("button", { name: "AI Files" });

      await user.click(filesButton);
      await user.click(filesButton);

      expect(filesButton).toHaveAttribute("aria-expanded", "true");
    });

    it("leaves the open section open when another section becomes active", () => {
      const { rerender } = render(
        <NavMenu groups={groups} activeItemId="shared" keepExpanded />,
      );
      const filesButton = screen.getByRole("button", { name: "AI Files" });
      const roomsButton = screen.getByRole("button", { name: "AI Rooms" });

      rerender(
        <NavMenu groups={groups} activeItemId="rooms-recent" keepExpanded />,
      );

      expect(filesButton).toHaveAttribute("aria-expanded", "true");
      expect(roomsButton).toHaveAttribute("aria-expanded", "true");
    });

    it("leaves the open section open when a childless item becomes active", () => {
      const { rerender } = render(
        <NavMenu groups={groups} activeItemId="shared" keepExpanded />,
      );
      const filesButton = screen.getByRole("button", { name: "AI Files" });

      rerender(
        <NavMenu groups={groups} activeItemId="ai-agents" keepExpanded />,
      );

      expect(filesButton).toHaveAttribute("aria-expanded", "true");
    });
  });

  describe("keepExpanded: click on a section", () => {
    const withFilesHandler = (onClick: () => void): NavMenuGroup[] => [
      {
        ...groups[0],
        items: groups[0].items.map((item) =>
          item.id === "ai-files" ? { ...item, onClick } : item,
        ),
      },
      ...groups.slice(1),
    ];

    it("opens a closed section and runs its onClick on the first click", async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(<NavMenu groups={withFilesHandler(onClick)} keepExpanded />);
      const filesButton = screen.getByRole("button", { name: "AI Files" });

      await user.click(filesButton);

      expect(filesButton).toHaveAttribute("aria-expanded", "true");
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("runs onClick on the open active section and leaves it open", async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(
        <NavMenu
          groups={withFilesHandler(onClick)}
          activeItemId="ai-files"
          keepExpanded
        />,
      );
      const filesButton = screen.getByRole("button", { name: "AI Files" });

      await user.click(filesButton);
      await user.click(filesButton);

      expect(filesButton).toHaveAttribute("aria-expanded", "true");
      expect(onClick).toHaveBeenCalledTimes(2);
    });

    it("opens the active section closed by its chevron again on a click", async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(
        <NavMenu
          groups={withFilesHandler(onClick)}
          activeItemId="ai-files"
          keepExpanded
        />,
      );
      const filesButton = screen.getByRole("button", { name: "AI Files" });
      await user.click(screen.getByTestId("nav-menu-expand-ai-files"));
      expect(filesButton).toHaveAttribute("aria-expanded", "false");

      await user.click(filesButton);

      expect(filesButton).toHaveAttribute("aria-expanded", "true");
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("leaves the section open and runs onClick when one of its sub-items is active", async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(
        <NavMenu
          groups={withFilesHandler(onClick)}
          activeItemId="shared"
          keepExpanded
        />,
      );
      const filesButton = screen.getByRole("button", { name: "AI Files" });

      await user.click(filesButton);

      expect(filesButton).toHaveAttribute("aria-expanded", "true");
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("keeps the closed active section closed when the host hands over new groups", async () => {
      const user = userEvent.setup();
      const { rerender } = render(
        <NavMenu groups={groups} activeItemId="ai-files" keepExpanded />,
      );
      const filesButton = screen.getByRole("button", { name: "AI Files" });
      await user.click(screen.getByTestId("nav-menu-expand-ai-files"));

      rerender(
        <NavMenu groups={[...groups]} activeItemId="ai-files" keepExpanded />,
      );

      expect(filesButton).toHaveAttribute("aria-expanded", "false");
    });

    it("opens the closed section again when one of its sub-items becomes active", async () => {
      const user = userEvent.setup();
      const { rerender } = render(
        <NavMenu groups={groups} activeItemId="ai-files" keepExpanded />,
      );
      const filesButton = screen.getByRole("button", { name: "AI Files" });
      await user.click(screen.getByTestId("nav-menu-expand-ai-files"));

      rerender(
        <NavMenu groups={groups} activeItemId="favorites" keepExpanded />,
      );

      expect(filesButton).toHaveAttribute("aria-expanded", "true");
    });

    it("opens the closed section again when the user comes back to it", async () => {
      const user = userEvent.setup();
      const { rerender } = render(
        <NavMenu groups={groups} activeItemId="ai-files" keepExpanded />,
      );
      const filesButton = screen.getByRole("button", { name: "AI Files" });
      await user.click(screen.getByTestId("nav-menu-expand-ai-files"));

      rerender(
        <NavMenu groups={groups} activeItemId="ai-agents" keepExpanded />,
      );
      rerender(
        <NavMenu groups={groups} activeItemId="ai-files" keepExpanded />,
      );

      expect(filesButton).toHaveAttribute("aria-expanded", "true");
    });

    it("closes an open section from the keyboard with the arrow to the start of the line", async () => {
      const user = userEvent.setup();
      render(<NavMenu groups={groups} activeItemId="shared" keepExpanded />);
      const filesButton = screen.getByRole("button", { name: "AI Files" });
      filesButton.focus();

      await user.keyboard("{ArrowLeft}");
      expect(filesButton).toHaveAttribute("aria-expanded", "false");

      await user.keyboard("{Enter}");
      expect(filesButton).toHaveAttribute("aria-expanded", "true");
    });

    it("keeps a section shut over its active sub-item when the host hands over new groups", async () => {
      const user = userEvent.setup();
      const { rerender } = render(
        <NavMenu groups={groups} activeItemId="shared" keepExpanded />,
      );
      const filesButton = screen.getByRole("button", { name: "AI Files" });
      filesButton.focus();
      await user.keyboard("{ArrowLeft}");

      // The same entries in a new array, as a host that recounts a badge.
      rerender(
        <NavMenu groups={[...groups]} activeItemId="shared" keepExpanded />,
      );

      expect(filesButton).toHaveAttribute("aria-expanded", "false");
    });

    it("opens a shut section again when its sub-item becomes active after a gap with no active entry", async () => {
      const user = userEvent.setup();
      const { rerender } = render(
        <NavMenu groups={groups} activeItemId="shared" keepExpanded />,
      );
      const filesButton = screen.getByRole("button", { name: "AI Files" });
      filesButton.focus();
      await user.keyboard("{ArrowLeft}");

      // A page the menu has no entry for, and back.
      rerender(<NavMenu groups={groups} keepExpanded />);
      expect(filesButton).toHaveAttribute("aria-expanded", "false");
      rerender(<NavMenu groups={groups} activeItemId="shared" keepExpanded />);

      expect(filesButton).toHaveAttribute("aria-expanded", "true");
    });

    it("leaves the section open on two presses of Enter while a sub-item is active", async () => {
      const user = userEvent.setup();
      render(<NavMenu groups={groups} activeItemId="shared" keepExpanded />);
      const filesButton = screen.getByRole("button", { name: "AI Files" });
      filesButton.focus();

      await user.keyboard("{Enter}{Enter}");

      expect(filesButton).toHaveAttribute("aria-expanded", "true");
    });

    it("does not close the active section on a click without keepExpanded", async () => {
      const user = userEvent.setup();
      render(<NavMenu groups={groups} activeItemId="ai-files" />);
      const filesButton = screen.getByRole("button", { name: "AI Files" });

      await user.click(filesButton);

      expect(filesButton).toHaveAttribute("aria-expanded", "true");
    });
  });

  describe("keepExpanded: chevron", () => {
    it("draws a chevron only for the sections, hidden from the keyboard and screen readers", () => {
      render(<NavMenu groups={groups} keepExpanded />);
      const chevron = screen.getByTestId("nav-menu-expand-ai-files");

      expect(chevron).toHaveAttribute("tabindex", "-1");
      expect(chevron).toHaveAttribute("aria-hidden", "true");
      expect(
        screen.getByTestId("nav-menu-expand-ai-rooms"),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId("nav-menu-expand-ai-agents"),
      ).not.toBeInTheDocument();
    });

    it("opens and closes a section without running its onClick", async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(
        <NavMenu
          groups={[
            {
              ...groups[0],
              items: groups[0].items.map((item) =>
                item.id === "ai-files" ? { ...item, onClick } : item,
              ),
            },
          ]}
          keepExpanded
        />,
      );
      const filesButton = screen.getByRole("button", { name: "AI Files" });
      const chevron = screen.getByTestId("nav-menu-expand-ai-files");

      await user.click(chevron);
      expect(filesButton).toHaveAttribute("aria-expanded", "true");

      await user.click(chevron);
      expect(filesButton).toHaveAttribute("aria-expanded", "false");
      expect(onClick).not.toHaveBeenCalled();
    });

    it("keeps the active section it closed closed when the host hands over new groups", async () => {
      const user = userEvent.setup();
      const { rerender } = render(
        <NavMenu groups={groups} activeItemId="shared" keepExpanded />,
      );
      const filesButton = screen.getByRole("button", { name: "AI Files" });

      await user.click(screen.getByTestId("nav-menu-expand-ai-files"));
      rerender(
        <NavMenu groups={[...groups]} activeItemId="shared" keepExpanded />,
      );

      expect(filesButton).toHaveAttribute("aria-expanded", "false");
    });

    it("draws no chevron in the collapsed rail or without keepExpanded", () => {
      const { rerender } = render(
        <NavMenu groups={groups} keepExpanded iconOnly />,
      );
      expect(
        screen.queryByTestId("nav-menu-expand-ai-files"),
      ).not.toBeInTheDocument();

      rerender(<NavMenu groups={groups} />);
      expect(
        screen.queryByTestId("nav-menu-expand-ai-files"),
      ).not.toBeInTheDocument();
    });
  });

  describe("click handlers", () => {
    it("calls item onClick with the item data", async () => {
      const onClick = vi.fn();
      const groupsWithHandler: NavMenuGroup[] = [
        {
          id: "g1",
          label: "Group",
          items: [{ id: "item-1", label: "Item One", onClick }],
        },
      ];

      render(<NavMenu groups={groupsWithHandler} />);
      await userEvent.click(screen.getByRole("button", { name: "Item One" }));

      expect(onClick).toHaveBeenCalledOnce();
      expect(onClick).toHaveBeenCalledWith(
        expect.objectContaining({ id: "item-1", label: "Item One" }),
        { isLink: false },
      );
    });

    it("calls sub-item onClick with the sub-item data", async () => {
      const onSubClick = vi.fn();
      const groupsWithHandler: NavMenuGroup[] = [
        {
          id: "g1",
          label: "Group",
          items: [
            {
              id: "parent",
              label: "Parent",
              children: [
                { id: "child-1", label: "Child One", onClick: onSubClick },
              ],
            },
          ],
        },
      ];

      render(<NavMenu groups={groupsWithHandler} defaultExpandedId="parent" />);
      await userEvent.click(screen.getByRole("button", { name: "Child One" }));

      expect(onSubClick).toHaveBeenCalledOnce();
      expect(onSubClick).toHaveBeenCalledWith(
        expect.objectContaining({ id: "child-1", label: "Child One" }),
        { isLink: false },
      );
    });

    it("does not call onClick of other items when one item is clicked", async () => {
      const onClickFirst = vi.fn();
      const onClickSecond = vi.fn();
      const groupsWithHandlers: NavMenuGroup[] = [
        {
          id: "g1",
          label: "Group",
          items: [
            { id: "first", label: "First", onClick: onClickFirst },
            { id: "second", label: "Second", onClick: onClickSecond },
          ],
        },
      ];

      render(<NavMenu groups={groupsWithHandlers} />);
      await userEvent.click(screen.getByRole("button", { name: "First" }));

      expect(onClickFirst).toHaveBeenCalledOnce();
      expect(onClickSecond).not.toHaveBeenCalled();
    });

    // A modified click on a link opens it in a new tab; the entry's onClick
    // acts in this tab (the portal navigated it as well) and must not run.
    it("leaves a modified click on a link entry to the browser", async () => {
      const onItemClick = vi.fn();
      const onSubClick = vi.fn();
      const LinkRouter = ({
        to,
        children,
        ...rest
      }: {
        to: unknown;
        children?: React.ReactNode;
        className?: string;
        onClick?: React.MouseEventHandler<HTMLAnchorElement>;
      }) => (
        <a
          href={String(to)}
          {...rest}
          onClick={(e) => {
            rest.onClick?.(e);
            e.preventDefault();
          }}
        >
          {children}
        </a>
      );
      const linkGroups: NavMenuGroup[] = [
        {
          id: "g1",
          items: [
            {
              id: "home",
              label: "Home",
              linkData: { path: "/home" },
              onClick: onItemClick,
            },
            {
              id: "files",
              label: "Files",
              children: [
                {
                  id: "trash",
                  label: "Trash",
                  linkData: { path: "/trash" },
                  onClick: onSubClick,
                },
              ],
            },
          ],
        },
      ];

      render(
        <NavMenu
          groups={linkGroups}
          defaultExpandedId="files"
          LinkRouter={LinkRouter}
        />,
      );

      const user = userEvent.setup();
      for (const modifier of ["Control", "Meta", "Shift"]) {
        await user.keyboard(`{${modifier}>}`);
        await user.click(screen.getByRole("link", { name: "Home" }));
        await user.click(screen.getByRole("link", { name: "Trash" }));
        await user.keyboard(`{/${modifier}}`);
      }
      expect(onItemClick).not.toHaveBeenCalled();
      expect(onSubClick).not.toHaveBeenCalled();

      await user.click(screen.getByRole("link", { name: "Home" }));
      await user.click(screen.getByRole("link", { name: "Trash" }));
      expect(onItemClick).toHaveBeenCalledOnce();
      expect(onSubClick).toHaveBeenCalledOnce();
      // The link navigated already; the handler is told so.
      expect(onItemClick).toHaveBeenCalledWith(expect.anything(), {
        isLink: true,
      });
      expect(onSubClick).toHaveBeenCalledWith(expect.anything(), {
        isLink: true,
      });
    });
  });

  describe("active state", () => {
    it("marks the active item with active class", () => {
      render(<NavMenu groups={groups} activeItemId="ai-files" />);
      const activeButton = screen.getByRole("button", { name: "AI Files" });
      expect(activeButton.className).toMatch(/active/);
    });

    it("does not mark non-active items as active", () => {
      render(<NavMenu groups={groups} activeItemId="ai-files" />);
      const inactiveButton = screen.getByRole("button", { name: "AI Rooms" });
      expect(inactiveButton.className).not.toMatch(/active/);
    });

    it("marks the active sub-item with active class", () => {
      render(
        <NavMenu
          groups={groups}
          activeItemId="shared"
          defaultExpandedId="ai-files"
        />,
      );
      const activeSubButton = screen.getByRole("button", {
        name: "Shared with me",
      });
      expect(activeSubButton.className).toMatch(/active/);
    });
  });

  describe("badge", () => {
    it("renders numeric badge when showBadge=true with labelBadge", () => {
      const badgeGroups: NavMenuGroup[] = [
        {
          id: "g",
          label: "Group",
          items: [
            { id: "item-1", label: "Item", showBadge: true, labelBadge: 5 },
          ],
        },
      ];
      render(<NavMenu groups={badgeGroups} />);
      expect(screen.getByTestId("badge")).toBeInTheDocument();
    });

    it("does not render badge when showBadge is false", () => {
      const badgeGroups: NavMenuGroup[] = [
        {
          id: "g",
          label: "Group",
          items: [
            { id: "item-1", label: "Item", showBadge: false, labelBadge: 5 },
          ],
        },
      ];
      render(<NavMenu groups={badgeGroups} />);
      expect(screen.queryByTestId("badge")).not.toBeInTheDocument();
    });

    it("does not render badge when showBadge is omitted", () => {
      const badgeGroups: NavMenuGroup[] = [
        {
          id: "g",
          label: "Group",
          items: [{ id: "item-1", label: "Item", labelBadge: 5 }],
        },
      ];
      render(<NavMenu groups={badgeGroups} />);
      expect(screen.queryByTestId("badge")).not.toBeInTheDocument();
    });

    it("renders custom badgeComponent instead of Badge when provided", () => {
      const badgeGroups: NavMenuGroup[] = [
        {
          id: "g",
          label: "Group",
          items: [
            {
              id: "item-1",
              label: "Item",
              showBadge: true,
              badgeComponent: <span data-testid="custom-badge">new</span>,
            },
          ],
        },
      ];
      render(<NavMenu groups={badgeGroups} />);
      expect(screen.getByTestId("custom-badge")).toBeInTheDocument();
      expect(screen.queryByTestId("badge")).not.toBeInTheDocument();
    });

    it("calls onClickBadge with item id when badge is clicked", async () => {
      const onClickBadge = vi.fn();
      const badgeGroups: NavMenuGroup[] = [
        {
          id: "g",
          label: "Group",
          items: [
            {
              id: "item-1",
              label: "Item",
              showBadge: true,
              labelBadge: 3,
              onClickBadge,
            },
          ],
        },
      ];
      render(<NavMenu groups={badgeGroups} />);
      await userEvent.click(screen.getByTestId("badge"));
      expect(onClickBadge).toHaveBeenCalledOnce();
      expect(onClickBadge).toHaveBeenCalledWith("item-1");
    });

    it("does not trigger item onClick when badge is clicked", async () => {
      const onClick = vi.fn();
      const badgeGroups: NavMenuGroup[] = [
        {
          id: "g",
          label: "Group",
          items: [
            {
              id: "item-1",
              label: "Item",
              showBadge: true,
              labelBadge: 3,
              onClick,
            },
          ],
        },
      ];
      render(<NavMenu groups={badgeGroups} />);
      await userEvent.click(screen.getByTestId("badge"));
      expect(onClick).not.toHaveBeenCalled();
    });
  });

  describe("collapsedBadgeComponent", () => {
    const collapsedGroups: NavMenuGroup[] = [
      {
        id: "g",
        label: "Group",
        items: [
          {
            id: "parent",
            label: "Parent",
            showBadge: true,
            badgeComponent: <span data-testid="own-badge">2</span>,
            collapsedBadgeComponent: <span data-testid="agg-badge">7</span>,
            children: [
              {
                id: "child",
                label: "Child",
                showBadge: true,
                badgeComponent: <span data-testid="child-badge">5</span>,
              },
            ],
          },
        ],
      },
    ];

    it("shows the aggregated badge on a collapsed parent", () => {
      render(<NavMenu groups={collapsedGroups} />);
      expect(screen.getByTestId("agg-badge")).toBeInTheDocument();
      expect(screen.queryByTestId("own-badge")).not.toBeInTheDocument();
    });

    it("swaps to the parent's own badge once expanded", () => {
      render(<NavMenu groups={collapsedGroups} defaultExpandedId="parent" />);
      expect(screen.getByTestId("own-badge")).toBeInTheDocument();
      expect(screen.queryByTestId("agg-badge")).not.toBeInTheDocument();
      // Child reveals its own badge alongside the parent's.
      expect(screen.getByTestId("child-badge")).toBeInTheDocument();
    });

    it("switches from aggregated to own badge on expand click", async () => {
      render(<NavMenu groups={collapsedGroups} />);
      expect(screen.getByTestId("agg-badge")).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Parent" }));
      expect(screen.getByTestId("own-badge")).toBeInTheDocument();
      expect(screen.queryByTestId("agg-badge")).not.toBeInTheDocument();
    });

    it("shows the aggregated badge even when showBadge is not set", () => {
      const groupsNoOwn: NavMenuGroup[] = [
        {
          id: "g",
          items: [
            {
              id: "parent",
              label: "Parent",
              collapsedBadgeComponent: <span data-testid="agg-badge">3</span>,
              children: [{ id: "child", label: "Child" }],
            },
          ],
        },
      ];
      render(<NavMenu groups={groupsNoOwn} />);
      expect(screen.getByTestId("agg-badge")).toBeInTheDocument();
    });

    it("falls back to badgeComponent when no collapsed badge is provided", () => {
      const groupsNoCollapsed: NavMenuGroup[] = [
        {
          id: "g",
          items: [
            {
              id: "parent",
              label: "Parent",
              showBadge: true,
              badgeComponent: <span data-testid="own-badge">2</span>,
              children: [{ id: "child", label: "Child" }],
            },
          ],
        },
      ];
      render(<NavMenu groups={groupsNoCollapsed} />);
      expect(screen.getByTestId("own-badge")).toBeInTheDocument();
    });

    it("ignores collapsedBadgeComponent on a childless item", () => {
      const groupsNoChildren: NavMenuGroup[] = [
        {
          id: "g",
          items: [
            {
              id: "leaf",
              label: "Leaf",
              showBadge: true,
              badgeComponent: <span data-testid="own-badge">2</span>,
              collapsedBadgeComponent: <span data-testid="agg-badge">9</span>,
            },
          ],
        },
      ];
      render(<NavMenu groups={groupsNoChildren} />);
      expect(screen.getByTestId("own-badge")).toBeInTheDocument();
      expect(screen.queryByTestId("agg-badge")).not.toBeInTheDocument();
    });
  });

  describe("iconOnly", () => {
    it("applies iconOnly class to the root element", () => {
      render(<NavMenu groups={groups} iconOnly />);
      const nav = screen.getByRole("navigation");
      expect(nav.className).toMatch(/iconOnly/);
    });

    it("does not set aria-expanded on items with children when iconOnly", () => {
      render(<NavMenu groups={groups} iconOnly />);
      const button = screen.getByRole("button", { name: "AI Files" });
      expect(button).not.toHaveAttribute("aria-expanded");
    });

    it("sets title attribute on items when iconOnly", () => {
      render(<NavMenu groups={groups} iconOnly />);
      expect(screen.getByRole("button", { name: "AI Files" })).toHaveAttribute(
        "title",
        "AI Files",
      );
    });

    // The rail hides the label: a link entry got neither a name nor a
    // tooltip, unlike a button entry.
    it("names a link entry and gives it a tooltip when iconOnly", () => {
      const LinkRouter = ({
        to,
        children,
        ...rest
      }: {
        to: unknown;
        children?: React.ReactNode;
      }) => (
        <a href={String(to)} {...rest}>
          {children}
        </a>
      );
      render(
        <NavMenu
          iconOnly
          LinkRouter={LinkRouter}
          groups={[
            {
              id: "g",
              items: [
                { id: "home", label: "Home", linkData: { path: "/home" } },
              ],
            },
          ]}
        />,
      );

      const link = screen.getByRole("link");
      expect(link).toHaveAttribute("aria-label", "Home");
      expect(link).toHaveAttribute("title", "Home");
    });

    it("leaves a link entry's name to its text outside the rail", () => {
      const LinkRouter = ({
        to,
        children,
        ...rest
      }: {
        to: unknown;
        children?: React.ReactNode;
      }) => (
        <a href={String(to)} {...rest}>
          {children}
        </a>
      );
      render(
        <NavMenu
          LinkRouter={LinkRouter}
          groups={[
            {
              id: "g",
              items: [
                { id: "home", label: "Home", linkData: { path: "/home" } },
              ],
            },
          ]}
        />,
      );

      const link = screen.getByRole("link", { name: "Home" });
      expect(link).not.toHaveAttribute("aria-label");
      expect(link).not.toHaveAttribute("title");
    });

    it("flattens sub-items of the active parent into the top-level list when iconOnly", () => {
      render(<NavMenu groups={groups} iconOnly activeItemId="ai-files" />);
      // Active parent and its children render as siblings, without an expand step.
      expect(
        screen.getByRole("button", { name: "AI Files" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Shared with me" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Favorites" }),
      ).toBeInTheDocument();
      // Non-active parent's children are not flattened.
      expect(
        screen.queryByRole("button", { name: "Recent" }),
      ).not.toBeInTheDocument();
    });

    it("flattens sub-items when active item is a child (sibling active)", () => {
      render(<NavMenu groups={groups} iconOnly activeItemId="shared" />);
      // Parent whose child is active gets its children flattened.
      expect(
        screen.getByRole("button", { name: "AI Files" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Shared with me" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Favorites" }),
      ).toBeInTheDocument();
      // Other parent's children are not shown.
      expect(
        screen.queryByRole("button", { name: "Recent" }),
      ).not.toBeInTheDocument();
    });

    it("invokes sub-item onClick directly when iconOnly (no expand step)", async () => {
      const subOnClick = vi.fn();
      const groupsFlat: NavMenuGroup[] = [
        {
          id: "g1",
          items: [
            {
              id: "parent",
              label: "Parent",
              children: [{ id: "child", label: "Child", onClick: subOnClick }],
            },
          ],
        },
      ];
      render(<NavMenu groups={groupsFlat} iconOnly activeItemId="parent" />);
      await userEvent.click(screen.getByRole("button", { name: "Child" }));
      expect(subOnClick).toHaveBeenCalledOnce();
    });

    it("still calls item onClick when iconOnly", async () => {
      const onClick = vi.fn();
      const groupsWithHandler: NavMenuGroup[] = [
        {
          id: "g1",
          items: [{ id: "item-1", label: "Item One", onClick }],
        },
      ];
      render(<NavMenu groups={groupsWithHandler} iconOnly />);
      await userEvent.click(screen.getByRole("button", { name: "Item One" }));
      expect(onClick).toHaveBeenCalledOnce();
    });
  });

  describe("withExpandControl (mobile)", () => {
    it("renders a chevron toggle only on items that have children", () => {
      render(<NavMenu groups={groups} withExpandControl />);
      // Item body button carries no aria-expanded; the chevron does.
      expect(
        screen.getByRole("button", { name: "AI Files", expanded: false }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "AI Rooms", expanded: false }),
      ).toBeInTheDocument();
      // Childless top-level item has no chevron.
      expect(
        screen.queryByRole("button", { name: "AI Agents", expanded: false }),
      ).not.toBeInTheDocument();
    });

    it("expands via the chevron without invoking the item onClick", async () => {
      const onClick = vi.fn();
      const groupsWithHandler: NavMenuGroup[] = [
        {
          id: "g1",
          items: [
            {
              id: "ai-files",
              label: "AI Files",
              onClick,
              children: [{ id: "shared", label: "Shared with me" }],
            },
          ],
        },
      ];
      render(<NavMenu groups={groupsWithHandler} withExpandControl />);

      const chevron = screen.getByRole("button", {
        name: "AI Files",
        expanded: false,
      });
      await userEvent.click(chevron);

      expect(chevron).toHaveAttribute("aria-expanded", "true");
      expect(
        screen.getByRole("button", { name: "Shared with me" }),
      ).toBeInTheDocument();
      expect(onClick).not.toHaveBeenCalled();
    });

    it("navigates from the item body without toggling the sub-menu", async () => {
      const onClick = vi.fn();
      const groupsWithHandler: NavMenuGroup[] = [
        {
          id: "g1",
          items: [
            {
              id: "ai-files",
              label: "AI Files",
              onClick,
              children: [{ id: "shared", label: "Shared with me" }],
            },
          ],
        },
      ];
      render(<NavMenu groups={groupsWithHandler} withExpandControl />);

      // Two buttons share the name; the body is the one without aria-expanded.
      const [body] = screen
        .getAllByRole("button", { name: "AI Files" })
        .filter((el) => !el.hasAttribute("aria-expanded"));
      await userEvent.click(body);

      expect(onClick).toHaveBeenCalledOnce();
      expect(
        screen.getByRole("button", { name: "AI Files", expanded: false }),
      ).toBeInTheDocument();
    });

    it("keeps several sections expanded at once", async () => {
      render(<NavMenu groups={groups} withExpandControl />);

      const filesChevron = screen.getByRole("button", {
        name: "AI Files",
        expanded: false,
      });
      const roomsChevron = screen.getByRole("button", {
        name: "AI Rooms",
        expanded: false,
      });

      await userEvent.click(filesChevron);
      await userEvent.click(roomsChevron);

      expect(filesChevron).toHaveAttribute("aria-expanded", "true");
      expect(roomsChevron).toHaveAttribute("aria-expanded", "true");
    });

    it("collapses an expanded section when its chevron is clicked again", async () => {
      render(
        <NavMenu
          groups={groups}
          withExpandControl
          defaultExpandedId="ai-files"
        />,
      );
      const chevron = screen.getByRole("button", {
        name: "AI Files",
        expanded: true,
      });

      await userEvent.click(chevron);

      expect(chevron).toHaveAttribute("aria-expanded", "false");
    });

    it("does not render a chevron when iconOnly", () => {
      render(<NavMenu groups={groups} withExpandControl iconOnly />);
      expect(
        screen.queryByRole("button", { name: "AI Files", expanded: false }),
      ).not.toBeInTheDocument();
    });
  });

  describe("withAnimation", () => {
    it("does not dispatch ANIMATION_STARTED on item click when withAnimation is false", async () => {
      const spy = vi.spyOn(window, "dispatchEvent");

      render(<NavMenu groups={groups} />);
      await userEvent.click(screen.getByRole("button", { name: "AI Files" }));

      const dispatched = spy.mock.calls.map(([e]) => (e as CustomEvent).type);
      expect(dispatched).not.toContain("ANIMATION_STARTED");
    });

    it("dispatches ANIMATION_STARTED on item click when withAnimation is true", async () => {
      const spy = vi.spyOn(window, "dispatchEvent");

      render(<NavMenu groups={groups} withAnimation />);
      await userEvent.click(screen.getByRole("button", { name: "AI Files" }));

      const dispatched = spy.mock.calls.map(([e]) => (e as CustomEvent).type);
      expect(dispatched).toContain("ANIMATION_STARTED");
    });

    it("dispatches ANIMATION_STARTED on sub-item click when withAnimation is true", async () => {
      const spy = vi.spyOn(window, "dispatchEvent");

      render(
        <NavMenu groups={groups} withAnimation defaultExpandedId="ai-files" />,
      );
      await userEvent.click(
        screen.getByRole("button", { name: "Shared with me" }),
      );

      const dispatched = spy.mock.calls.map(([e]) => (e as CustomEvent).type);
      expect(dispatched).toContain("ANIMATION_STARTED");
    });

    it("applies animatedProgress class to active item sibling on click", async () => {
      render(<NavMenu groups={groups} activeItemId="ai-files" withAnimation />);

      const activeButton = screen.getByRole("button", { name: "AI Files" });
      await userEvent.click(activeButton);

      const sibling = activeButton.parentElement!.firstElementChild!;
      expect(sibling.className).toMatch(/animatedProgress/);
    });

    it("applies animatedProgress class to active sub-item sibling on click", async () => {
      render(
        <NavMenu
          groups={groups}
          activeItemId="shared"
          withAnimation
          defaultExpandedId="ai-files"
        />,
      );

      const activeSubButton = screen.getByRole("button", {
        name: "Shared with me",
      });
      await userEvent.click(activeSubButton);

      const sibling = activeSubButton.parentElement!.firstElementChild!;
      expect(sibling.className).toMatch(/animatedProgress/);
    });
  });
});
