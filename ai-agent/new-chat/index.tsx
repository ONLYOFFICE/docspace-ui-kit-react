import React from "react";
import { observer } from "mobx-react";
import classNames from "classnames";

import { ChatPage, useStores, ChatList } from "@onlyoffice/ai-chat";

import { useIsDesktop } from "../../hooks/use-is-desktop";
import { useVirtualKeyboardInset } from "../../hooks/useVirtualKeyboardInset";

import { ChatToolbar } from "../chat-toolbar";
import { AnalyzeBanner } from "./components/analyze-banner";
import { ChatNoAccessScreen } from "./components/chat-no-access-screen";
import { useAiChatStore } from "../providers/ai-chat-store/AiChatStoreProvider";
import ContextRoomSync from "../providers/context-room/ContextRoomSync";
import ContextFolderSync from "../providers/context-folder/ContextFolderSync";
import { openAiSettings } from "../providers/settings-links";

import styles from "./NewChat.module.scss";
import type { ChatProps } from "./chat.types";

const NewChat: React.FC<ChatProps> = observer(
  ({ aiReady = true, noAccessProps, isAgents }) => {
    const isDesktop = useIsDesktop();

    const stores = useStores();
    const currentPage = stores.useRouter((s) => s.currentPage);
    const setCurrentPage = stores.useRouter((s) => s.setCurrentPage);
    // The portal-wide flags: the chat starts knowing only its assigned
    // profiles, so the list's length says nothing about the catalogue.
    const hasProfiles = stores.useProfilesStore((s) => s.hasProfiles);
    const hasChatProfiles = stores.useProfilesStore((s) => s.hasChatProfiles);
    const profilesInitialized = stores.useProfilesStore((s) => s.initialized);
    // Empty string when no thread is selected (see ThreadsStoreState.threadId).
    const threadId = stores.useThreadsStore((s) => s.threadId);

    const aiChatStore = useAiChatStore();

    const isFullScreen = aiChatStore.effectiveFullscreen;

    // "Analyze responses" names its form in a bar above the chat
    // (AnalyzeBanner) instead of a chip on the composer, so the chip row is
    // hidden for the whole mode. The mode takes no other attachment, so the
    // row holds nothing else to lose.
    const isAnalyzeMode = aiChatStore.isAnalyzeMode;

    // On mobile/tablet the virtual keyboard covers the bottom of the layout
    // viewport, hiding the composer. Reserve the covered height inside the
    // chat pane so the composer (and the thread above it) stays visible.
    // The overlap is measured against the pane's own bottom edge: on iPhone
    // the `innerHeight` formula came out as 0 under the keyboard (Bug 82722).
    // The inset is padding inside the bounded border-box pane, so it never
    // moves that edge.
    const chatPanelRef = React.useRef<HTMLElement>(null);
    const keyboardInset = useVirtualKeyboardInset(!isDesktop, chatPanelRef);
    const keyboardInsetStyle = keyboardInset
      ? { paddingBottom: keyboardInset }
      : undefined;

    // Whether the hydrated profiles list has no chat model; `null` until the
    // first one lands. The stores are rebuilt with an empty, not-yet-hydrated
    // list on every scope switch, so the last answer stands in until the new
    // list arrives rather than blinking the screen below in and out.
    const [lastNoChatProfiles, setLastNoChatProfiles] = React.useState<
      boolean | null
    >(() => (profilesInitialized ? !hasChatProfiles : null));

    React.useEffect(() => {
      if (profilesInitialized) setLastNoChatProfiles(!hasChatProfiles);
    }, [profilesInitialized, hasChatProfiles]);

    const noChatProfiles = profilesInitialized
      ? !hasChatProfiles
      : lastNoChatProfiles;

    // A cloud portal whose admin turned off every model in AI settings: AI
    // itself is on, but the model catalogue - and so the profiles list - holds
    // no chat model. With an empty list <ChatPage /> takes that for a portal
    // with no provider and shows its own "connect a provider" setup screen;
    // with only image models left it shows a chat whose model picker is empty.
    // Neither tells the user why. A standalone portal has no model switches;
    // there an empty list means AI is not set up, and the host reports that
    // through `aiReady`.
    const modelsDisabled =
      !!noAccessProps &&
      !noAccessProps.standalone &&
      aiReady &&
      noChatProfiles === true;

    const showActivationScreen =
      !!noAccessProps && (!aiReady || modelsDisabled) && !threadId;
    const showToolbar = (hasProfiles || showActivationScreen) && isAgents;

    const chatBody = showActivationScreen ? (
      <ChatNoAccessScreen
        {...noAccessProps}
        isAgents={!!isAgents}
        modelsDisabled={modelsDisabled}
      />
    ) : (
      <ChatPage />
    );

    // Toolbar + chat body — the same pane is used both standalone and inside
    // the split-screen history layout, so it lives in one place.
    const chatPanel = (
      <>
        {/* The chat is open: connect the current room as context if it
            holds a skill file (see ContextRoomSync). */}
        <ContextRoomSync />
        {/* And keep the place the chat is open in among its data sources
            (see ContextFolderSync). */}
        <ContextFolderSync />
        {showToolbar ? <ChatToolbar /> : null}
        {showActivationScreen ? null : <AnalyzeBanner />}
        {chatBody}
      </>
    );

    // Desktop full-screen / agent view puts the chat list beside the active
    // chat; every other case shows one surface at a time.
    const isSplitView = (isFullScreen || isAgents) && isDesktop;

    React.useEffect(() => {
      // Whenever the widget router tries to open the settings page (gear
      // button, "Open settings" actions, etc.), bounce the user to the portal
      // AI settings page and reset the internal page so returning to the chat
      // doesn't loop.
      if (currentPage === "settings") {
        setCurrentPage("chat");
        openAiSettings();
      }
    }, [currentPage, setCurrentPage]);

    if (currentPage === "settings") {
      // The effect above redirects to the portal AI settings; render nothing.
      return null;
    }

    const isHistory = currentPage === "history";

    if (isHistory && !isSplitView) {
      return (
        <ChatList
          alwaysShowActions
          className={classNames(styles.chatListWrapper, styles.chatListInset)}
        />
      );
    }

    // "chat" and "initial-setup" both render the chat pane: with no AI
    // profiles <ChatPage /> shows the widget's own setup screen, and it
    // flips the router back to "chat" once a profile appears. Short-cutting
    // "initial-setup" here would unmount that screen and strand the user on
    // an empty panel with no way back (hosts without `noAccessProps`).
    if (!isSplitView) {
      return (
        <section
          className={classNames(styles.chatPanel, {
            [styles.analyzeMode]: isAnalyzeMode,
          })}
          ref={chatPanelRef}
          style={keyboardInsetStyle}
        >
          {chatPanel}
        </section>
      );
    }

    // One tree with the history column and without it, the chat pane keyed:
    // opening or closing the history must not mount the chat anew, which
    // drops what it holds open - the list of a reply's sources, for one.
    return (
      <section className={styles.splitView}>
        <div
          className={classNames(styles.splitViewGrid, {
            [styles.withoutHistory]: !isHistory,
          })}
        >
          {isHistory ? (
            <div key="history" className={styles.historyColumn}>
              <ChatList
                hideHeader
                alwaysShowActions
                className={styles.chatListWrapper}
              />
            </div>
          ) : null}
          <div
            key="chat"
            className={classNames(styles.chatPanel, {
              [styles.analyzeMode]: isAnalyzeMode,
            })}
          >
            {chatPanel}
          </div>
        </div>
      </section>
    );
  },
);

NewChat.displayName = "NewChat";

export default NewChat;
