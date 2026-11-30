import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";

import NewChat from "./index";
import type { ChatNoAccessScreenProps } from "./components/chat-no-access-screen";

type Page = "chat" | "settings" | "initial-setup" | "history";

const routerState: { currentPage: Page } = { currentPage: "chat" };
const widgetState = {
  threadId: "",
  profiles: [] as unknown[],
  initialized: true,
};
const setCurrentPage = vi.fn((page: Page) => {
  routerState.currentPage = page;
});
const navigate = vi.fn();

vi.mock("@onlyoffice/ai-chat", () => ({
  // Stands in for the widget's own page router: with no profiles the real
  // ChatPage renders the initial-setup screen itself.
  ChatPage: () => <div data-testid="chat-page" />,
  ChatList: () => <div data-testid="chat-list" />,
  useStores: () => ({
    useRouter: <T,>(selector: (s: unknown) => T) =>
      selector({ currentPage: routerState.currentPage, setCurrentPage }),
    useProfilesStore: <T,>(selector: (s: unknown) => T) =>
      selector({
        profiles: widgetState.profiles,
        initialized: widgetState.initialized,
        // The portal-wide flags the page reads, as the store derives them
        // from the catalogue: a profile without a mask may chat.
        hasProfiles: widgetState.profiles.length > 0,
        hasChatProfiles: (
          widgetState.profiles as { capabilities?: number }[]
        ).some((p) => !p.capabilities || (p.capabilities & 0x01) !== 0),
      }),
    useThreadsStore: <T,>(selector: (s: unknown) => T) =>
      selector({ threadId: widgetState.threadId }),
  }),
}));

vi.mock("../../hooks/use-is-desktop", () => ({
  useIsDesktop: () => true,
}));

vi.mock("../chat-toolbar", () => ({
  ChatToolbar: () => <div data-testid="chat-toolbar" />,
}));

vi.mock("./components/chat-no-access-screen", () => ({
  ChatNoAccessScreen: ({ modelsDisabled }: { modelsDisabled?: boolean }) => (
    <div
      data-testid="no-access-screen"
      data-models-disabled={modelsDisabled ? "" : undefined}
    />
  ),
}));

const panelState = { isAnalyzeMode: false };

vi.mock("../providers/ai-chat-store/AiChatStoreProvider", () => ({
  useAiChatStore: () => ({
    effectiveFullscreen: false,
    isAnalyzeMode: panelState.isAnalyzeMode,
  }),
}));

// The bar reads the panel store and the translations itself; its own test
// covers what it says.
vi.mock("./components/analyze-banner", () => ({
  AnalyzeBanner: () => <div data-testid="analyze-banner" />,
}));

// The room sync needs the API provider and the clouds store; its own tests
// cover the connection logic.
vi.mock("../providers/context-room/ContextRoomSync", () => ({
  default: () => null,
}));

// The same for the sync of the place among the data sources: its own tests
// cover it.
vi.mock("../providers/context-folder/ContextFolderSync", () => ({
  default: () => null,
}));

const noAccessProps: ChatNoAccessScreenProps = {
  standalone: false,
  isPortalAdmin: true,
};

describe("<NewChat />", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    routerState.currentPage = "chat";
    widgetState.threadId = "";
    widgetState.profiles = [];
    widgetState.initialized = true;
    panelState.isAnalyzeMode = false;
    vi.stubGlobal("DocSpace", { navigate });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('currentPage === "initial-setup"', () => {
    beforeEach(() => {
      routerState.currentPage = "initial-setup";
    });

    // The regression this guards against: short-cutting the page left hosts
    // without `noAccessProps` (both sdk layouts) with an empty panel and no
    // way to reach the setup screen that creates the first AI profile.
    it("renders the widget setup screen when the host has no noAccessProps", () => {
      render(<NewChat />);

      expect(screen.getByTestId("chat-page")).toBeInTheDocument();
      expect(screen.queryByTestId("no-access-screen")).not.toBeInTheDocument();
    });

    it("renders the no-access screen when AI is not ready", () => {
      render(<NewChat aiReady={false} noAccessProps={noAccessProps} />);

      expect(screen.getByTestId("no-access-screen")).toBeInTheDocument();
      expect(screen.queryByTestId("chat-page")).not.toBeInTheDocument();
    });

    // A standalone portal with AI available but no profile yet: the setup
    // screen, not the no-access empty view, is what unblocks them.
    it("renders the widget setup screen when standalone AI is ready", () => {
      render(
        <NewChat
          aiReady
          noAccessProps={{ ...noAccessProps, standalone: true }}
        />,
      );

      expect(screen.getByTestId("chat-page")).toBeInTheDocument();
      expect(screen.queryByTestId("no-access-screen")).not.toBeInTheDocument();
    });
  });

  describe("every model disabled in AI settings", () => {
    // The bug this guards against: a cloud portal whose admin turned off all
    // models got the widget's "connect a provider" setup screen instead.
    it("renders the models-disabled screen on a cloud portal", () => {
      render(<NewChat aiReady noAccessProps={noAccessProps} />);

      const screenEl = screen.getByTestId("no-access-screen");
      expect(screenEl).toHaveAttribute("data-models-disabled");
      expect(screen.queryByTestId("chat-page")).not.toBeInTheDocument();
    });

    it("renders the models-disabled screen on the initial-setup page", () => {
      routerState.currentPage = "initial-setup";

      render(<NewChat aiReady noAccessProps={noAccessProps} />);

      expect(screen.getByTestId("no-access-screen")).toHaveAttribute(
        "data-models-disabled",
      );
    });

    it("keeps the agent toolbar above the models-disabled screen", () => {
      render(<NewChat isAgents aiReady noAccessProps={noAccessProps} />);

      expect(screen.getByTestId("chat-toolbar")).toBeInTheDocument();
      expect(screen.getByTestId("no-access-screen")).toBeInTheDocument();
    });

    it("waits for the profiles list before deciding", () => {
      widgetState.initialized = false;

      render(<NewChat aiReady noAccessProps={noAccessProps} />);

      expect(screen.getByTestId("chat-page")).toBeInTheDocument();
      expect(screen.queryByTestId("no-access-screen")).not.toBeInTheDocument();
    });

    it("keeps the last answer while the profiles store rehydrates", () => {
      const { rerender } = render(
        <NewChat aiReady noAccessProps={noAccessProps} />,
      );

      widgetState.initialized = false;
      rerender(<NewChat aiReady noAccessProps={noAccessProps} />);

      expect(screen.getByTestId("no-access-screen")).toHaveAttribute(
        "data-models-disabled",
      );
    });

    // Image-only gateway models are not switched off along with the chat
    // ones: the list is not empty, the composer's picker just has nothing.
    it("renders the models-disabled screen when only image models are left", () => {
      widgetState.profiles = [{ id: "nano-banana", capabilities: 0x02 }];

      render(<NewChat isAgents aiReady noAccessProps={noAccessProps} />);

      expect(screen.getByTestId("no-access-screen")).toHaveAttribute(
        "data-models-disabled",
      );
      expect(screen.queryByTestId("chat-page")).not.toBeInTheDocument();
    });

    it("counts a profile without a capability mask as a chat model", () => {
      widgetState.profiles = [{ id: "legacy" }, { id: "img", capabilities: 2 }];

      render(<NewChat aiReady noAccessProps={noAccessProps} />);

      expect(screen.getByTestId("chat-page")).toBeInTheDocument();
    });

    it("renders the chat once a model is available", () => {
      widgetState.profiles = [{ id: "profile-1" }];

      render(<NewChat aiReady noAccessProps={noAccessProps} />);

      expect(screen.getByTestId("chat-page")).toBeInTheDocument();
      expect(screen.queryByTestId("no-access-screen")).not.toBeInTheDocument();
    });

    it("leaves hosts without noAccessProps on the widget's own screen", () => {
      render(<NewChat aiReady />);

      expect(screen.getByTestId("chat-page")).toBeInTheDocument();
    });

    it("keeps the running chat when a thread is open", () => {
      widgetState.threadId = "thread-1";

      render(<NewChat aiReady noAccessProps={noAccessProps} />);

      expect(screen.getByTestId("chat-page")).toBeInTheDocument();
    });
  });

  it("keeps the running chat when a thread is open and AI is not ready", () => {
    widgetState.threadId = "thread-1";

    render(<NewChat aiReady={false} noAccessProps={noAccessProps} />);

    expect(screen.getByTestId("chat-page")).toBeInTheDocument();
    expect(screen.queryByTestId("no-access-screen")).not.toBeInTheDocument();
  });

  it('redirects to the portal AI settings and renders nothing on "settings"', () => {
    routerState.currentPage = "settings";

    const { container } = render(<NewChat />);

    expect(container).toBeEmptyDOMElement();
    expect(setCurrentPage).toHaveBeenCalledWith("chat");
    expect(navigate).toHaveBeenCalledWith("/portal-settings/ai-settings");
  });

  it('renders the chat list on "history" outside the split view', () => {
    routerState.currentPage = "history";

    render(<NewChat />);

    expect(screen.getByTestId("chat-list")).toBeInTheDocument();
  });

  describe("Analyze responses", () => {
    beforeEach(() => {
      widgetState.profiles = [{ id: "profile-1" }];
    });

    it("Analyzing a form: the bar names it and the composer's chip row is hidden", () => {
      panelState.isAnalyzeMode = true;

      const { container } = render(<NewChat aiReady />);

      expect(screen.getByTestId("analyze-banner")).toBeInTheDocument();
      expect(container.querySelector("section")).toHaveClass("analyzeMode");
    });

    it("An ordinary chat: the chip row stays", () => {
      const { container } = render(<NewChat aiReady />);

      expect(container.querySelector("section")).not.toHaveClass("analyzeMode");
    });

    it("No access to AI: no bar over the screen that says so", () => {
      panelState.isAnalyzeMode = true;

      render(<NewChat aiReady={false} noAccessProps={noAccessProps} />);

      expect(screen.getByTestId("no-access-screen")).toBeInTheDocument();
      expect(screen.queryByTestId("analyze-banner")).not.toBeInTheDocument();
    });
  });
});
