import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import i18nextSingleton from "i18next";
import { comparer, reaction } from "mobx";
import {
  I18nextProvider as ReactI18nextProvider,
  useTranslation,
} from "react-i18next";

import {
  ApiProvider,
  CallbacksManager,
  ChatEventBus,
  ComponentsProvider,
  DEFAULT_SERVER_API_ROUTES,
  EventsProvider,
  I18nProvider,
  ImagesProvider,
  MiddlewareRunner,
  PlatformProvider,
  Servers,
  StoresProvider,
  ThemeProvider,
  ToolsProvider,
  WidgetConfigProvider,
  createServerAPI,
  createStores,
  useProfiles,
  useServers,
  useStores,
  useThread,
  type WidgetConfig,
} from "@onlyoffice/ai-chat";
import type {
  ChatCallbacks,
  HostTool,
  Profile,
  ProfilePickerAction,
  ProviderType,
  ServerAPIConfig,
  Suggestion,
  ThreadSourceList,
  ToolCallApproveContext,
  ToolResultRenderer,
  WebSearchProviderId,
} from "@onlyoffice/ai-chat";

import "@onlyoffice/ai-chat/styles";

// Re-exported so the host can type the `suggestions` array it builds and
// passes in (the section→chips logic lives in the host, not here).
export type { Suggestion } from "@onlyoffice/ai-chat";
// The per-composer-state chip lists the host fills in, and the switching
// between them, live in ./suggestions — re-exported so the prop's type stays
// importable from the provider module the host already imports.
export type { SuggestionSet } from "./suggestions";

import { toastr } from "../../components/toast";
import { Link, LinkType } from "../../components/link";
import { useIsMobile } from "../../hooks/use-is-mobile";

import { AiChatAvailabilityContext } from "./availability";
import { readDebugMode } from "./debug-mode";
import { ChatIntro } from "../chat-intro";
import { AnalyzeIntro } from "../new-chat/components/analyze-intro";
import { storageAdapter } from "./storage";
import { settingsAdapter } from "./settings";
import { usePlatformAdapter } from "./platform";
import { componentOverrides } from "./components-overrides";
import { imageOverrides } from "./images-overrides";
import { ImageViewerBoundary } from "./image-viewer/boundary";
import { storeKeys } from "./stores";
import { normalizeAiChatLocale } from "./locale";
import { portalThemes } from "./themes";
import {
  AgentRoomIdSync,
  AiChatStore,
  AiChatStoreProvider,
  AiChatStoresBridge,
} from "./ai-chat-store";
import {
  EDITOR_TOOLS_EVENT,
  attachHostToolsRuntime,
  attachOpenResultFile,
  attachCloseEditorPanel,
  buildEditorToolGroup,
  fileManagementTools,
  openGeneratedFileWithToolCall,
  type EditorToolsChangedDetail,
} from "./host-tool-groups";
import {
  releaseGeneratedFileWindow,
  reserveGeneratedFileWindow,
} from "./host-tool-groups/generated-file-window";
import { addDialogSubmitInterceptor } from "./components-overrides/dialog-footer/submit-interceptors";
import { useApi as useFilesApi } from "../../providers/api";
import { ContextRoomProvider, type ContextRoom } from "./context-room";
import { ContextFolderProvider, type ContextFolder } from "./context-folder";
import ContextRoomWatcher from "./context-room/ContextRoomWatcher";
import { CONTEXT_ROOM_CLOUD } from "./context-room/ContextRoomSync";
import {
  useAnalyzeQuestions,
  useComposerTyping,
  useFilesIntegration,
  useSkillSetMenu,
  type AttachedFileInfo,
  type ReadSuggestedQuestions,
  type SuggestedQuestion,
} from "./files";
import { resolveSuggestions, type SuggestionSet } from "./suggestions";
import { getSettingsEntryConfig } from "./settings-links";
import { composeCallbacks } from "./compose-callbacks";
import {
  analyzeModeCallbacks,
  analyzeSentMiddleware,
} from "./analyze-sent-middleware";
import { OnFilesAttachedContext } from "./files/attached-report";
import {
  AttachmentLimitContext,
  resolveAttachmentCap,
  type AttachmentCap,
} from "./files/attachment-limit";
import { CHAT_ATTACHMENT_LIMIT } from "./files/limits";
import { uploadFilesToChat } from "./files/upload-files";
import { removeDeviceUpload } from "./files/device-uploads";
import { openAttachedFile } from "./files/open-file";
import { CreatedDocumentsRenderer } from "./files/created-document-card";
import {
  CreatedDocumentsContext,
  type CreatedDocumentsContextValue,
} from "./files/created-documents";
import { useComposerSourceLists } from "./files/use-composer-sources";
import { ByokBadge, isByokProfile } from "./byok-badge";

// The host app (DocSpace) uses `i18n.createInstance()` and provides that
// instance via `<I18nextProvider>` at the app root. ai-chat, however, calls
// `i18n.use(initReactI18next).init(...)` on the default i18next singleton.
// Result: ai-chat's resources land in the singleton, but its `useI18n` hook
// resolves through `useTranslation()` which reads the host's instance from
// React context — so all ai-chat keys come back as raw keys.
//
// We bracket ai-chat's `<I18nProvider>` with two `<I18nextProvider>`s: the
// outer one swaps the singleton in so ai-chat's internal `I18nBridge`
// (which calls `useTranslation()`) sees its own resources, and the inner
// one restores the host's instance for `children`, so the rest of the app
// keeps using DocSpace translations.
const AiChatI18nIsolator = ({
  locale,
  translations,
  children,
}: {
  locale: string;
  /** Per-key overrides of the chat lib's own strings (host-translated). */
  translations?: React.ComponentProps<typeof I18nProvider>["translations"];
  children: ReactNode;
}) => {
  const { i18n: hostI18n } = useTranslation();
  return (
    <ReactI18nextProvider i18n={i18nextSingleton}>
      <I18nProvider locale={locale} translations={translations}>
        <ReactI18nextProvider i18n={hostI18n}>{children}</ReactI18nextProvider>
      </I18nProvider>
    </ReactI18nextProvider>
  );
};

// Loaded with the first picture opened: the media viewer brings its players
// and its PDF view, which a chat that opens no picture never needs.
const ChatImageViewer = lazy(() => import("./image-viewer"));

// Where `ContextFolderSync` keeps which data source of a conversation it
// connected itself: the browser's storage the conversations' sources are
// kept in. Not during SSR, which has no storage to read.
const contextFolderStorage =
  typeof window === "undefined" ? undefined : settingsAdapter;

type AiAgentProvidersProps = {
  locale: string;
  theme?: string;
  callbacks?: ChatCallbacks;
  isStandalone?: boolean;
  /**
   * Whether the AI chat is offered on the current view. Computed by the host
   * and shared with descendants via context / `useIsAiChatAvailable()`.
   */
  isAvailable?: boolean;
  /**
   * Whether the current session may use the AI API at all. `false` for
   * anonymous sessions (login redirect, public rooms, public preview) and
   * for users the server bars from AI (guests). The providers still mount
   * — descendants may call `useStores()` — but store hydration is skipped
   * and the availability context is forced off, so no /api/2.0/ai requests
   * fire and no chat UI is offered.
   */
  canUseAi?: boolean;
  getAgentRoomId?: () => number | null;
  openResultFile?: (fileId: number | string) => void;
  closeEditorPanel?: () => void;
  /**
   * The chat's own scope: the AI project the chat is open in (its id), or
   * nothing. Threads and history are global per user whatever it is; the
   * AI service reads the project's model and linked rooms off it.
   */
  entityId?: string;
  /**
   * The location the rounds work in: the folder or room the user is in.
   * Sends carry it (the AI service puts it in the prompt's location line
   * and saves generated files there), and device uploads land there; with
   * none, in My documents. Inside an AI project the host leaves it out: the
   * project's own context folder (picked in the project, or My documents)
   * takes its place on the AI service. See `WidgetConfig.contextEntityId`.
   */
  contextEntityId?: string;
  /**
   * The Rooms section is on for the portal. A host passes `false` while it
   * is switched off in Settings -> Apps: the chat's selectors (attach, data
   * sources, save, export, "Save to room...") then do not offer Rooms, so
   * nothing lands in a room nobody can open. Offered by default.
   */
  roomsSectionAvailable?: boolean;
  /**
   * Explicitly controls the composer model picker. The chat lib hides the
   * picker whenever `entityId` is set, but here `entityId` is the AI project
   * the chat is open in, whose picker is a read-only label of its own.
   * Pass `true` to lock the picker (highest priority — it also wins over
   * the read-only label). Despite the name the picker is not removed:
   * `@onlyoffice/ai-chat` 0.6.0 and later keep a locked picker on screen,
   * because its menu also carries the reasoning Effort row; the menu then
   * holds the current profile as an inert row, Effort, and nothing else.
   * To show the fixed model as plain text instead — e.g. inside AI agent
   * rooms — leave this `false` and use {@link profilePickerReadOnly} /
   * {@link isAgentRoom}.
   */
  hideProfilePicker?: boolean;
  /**
   * Renders the composer model picker as a read-only label — the current
   * profile's name as plain static text (secondary color, truncated, no
   * dropdown) instead of an interactive combo. Forwarded to
   * `WidgetConfig.profilePickerReadOnly`; it overrides the `entityId`
   * default-hide heuristic (the label is shown even in entity chats) but
   * NOT an explicit `hideProfilePicker` `true`, which shows the locked
   * picker instead of the label. Use where the host fixes the profile but still wants to
   * surface which model answers — e.g. an AI agent room viewer who lacks
   * the right to change the assignment.
   */
  profilePickerReadOnly?: boolean;
  /**
   * Marks the current scope as an AI agent room, whose assigned profile
   * must win over a session pick carried in from another scope. On a scope
   * switch into such a room the session chat profile is reset so the room's
   * model assignment drives the chat (and the read-only label). Kept
   * separate from `hideProfilePicker`/`profilePickerReadOnly` because an
   * *editable* agent room shows the picker yet still needs this reset.
   */
  isAgentRoom?: boolean;
  /**
   * Extra items appended to the composer's model picker dropdown after a
   * separator below the profile list. Entries with `items` open a nested
   * submenu. No effect when the picker is hidden.
   */
  profilePickerActions?: ProfilePickerAction[];
  /**
   * Displays `label` as the picker value while the aliased profile drives
   * every request — see {@link ProfilePickerAlias}. The alias survives
   * store rebuilds (entity switches) and thread switches; pass `null` to
   * drop it.
   */
  profilePickerAlias?: ProfilePickerAlias | null;
  /**
   * Fired on explicit user picks in the model picker: a plain profile row
   * (`actionId` undefined) or a profilePickerActions row with `profileId`
   * (`actionId` = that action's id). Not fired by programmatic changes.
   */
  onProfilePickerSelect?: (profile: Profile, actionId?: string) => void;
  /**
   * Awaited when the model picker is asked to open, before it shows: the
   * host refreshes what `profilePickerActions` lists (the AI projects).
   */
  onProfilePickerOpen?: () => void | Promise<void>;
  /**
   * Host override for the chat error box content (title / description /
   * action) by normalized error code — see {@link WidgetConfig.formatChatError}.
   * Return `null` to keep the library default (localized text + Retry).
   */
  formatChatError?: WidgetConfig["formatChatError"];
  /**
   * Whether the user may open the portal's AI settings. Only then the chat
   * offers "Set up Web search..." in the "+" menu and "Add model..." in the
   * model picker, and both open those settings. Off by default, so a host
   * that does not say gets neither row.
   */
  canManageAiSettings?: boolean;
  /**
   * Whether the model may ask the user a clarifying question: the round
   * pauses and a panel with the question takes the composer's place. Off by
   * default, so a host that does not say keeps rounds that never pause; in
   * the analyze mode it is off whatever the host says.
   */
  askUserQuestions?: boolean;
  /**
   * Fired when an opened thread's persisted context settles: the agent
   * entity the conversation last ran against, or `null` for a plain
   * conversation. Not fired while the value is unknown (fetch in flight,
   * local echo of a just-created thread) — the host keeps its own state
   * then. Use it to restore/drop the picked agent per thread.
   */
  onThreadContextChange?: (
    contextEntityId: string | null,
    threadId: string,
  ) => void;
  composerHeader?: ReactNode;
  composerDisabled?: boolean;
  /**
   * The state that keeps the chat from working right now (an empty wallet,
   * a spending limit reached), shown as a warning bar above the composer
   * and cleared by the host when the state ends — see
   * {@link WidgetConfig.composerNotice}.
   */
  composerNotice?: WidgetConfig["composerNotice"];
  /**
   * Welcome-screen suggestion chips. The host builds the lists for the current
   * section (room / folder context) and passes them in ready-made; which list
   * is shown depends on what the composer currently holds — see
   * {@link SuggestionSet}. A bare array is treated as `{ default: [...] }`.
   */
  suggestions?: Suggestion[] | SuggestionSet;
  /**
   * What an empty chat shows above the suggestion chips in place of the
   * default illustration and tagline: the host's own notice, such as the one
   * of an agent whose model is unavailable. Rendered by the library inside
   * its thread layout, only while the chat is empty.
   */
  chatIntro?: React.ReactNode;
  /**
   * The icon the rows of the composer's Skill sets ("skills") or Knowledge
   * bases ("knowledge") picker are drawn with in place of the rooms' own
   * logos, for a host that draws them with one icon each. Without it the
   * rows keep the rooms' logos. Hand over the same elements on every render:
   * the picker reads its rooms again when the icon changes.
   */
  getContextRoomIcon?: (
    kind: "skills" | "knowledge",
  ) => React.ReactElement | undefined;
  /**
   * The room the user is standing in, offered to the chat as context, or
   * the rooms of an AI project. When the chat opens, `ContextRoomSync`
   * connects each one that is an Instructions room holding a skill file,
   * and the composer shows them with their skills; `null` or an empty list
   * (outside a room, or a room of another kind) drops any connection.
   */
  contextRoom?: ContextRoom | ContextRoom[] | null;
  /**
   * The place the chat is open in, by name: the room or folder of
   * `contextEntityId`. While the chat is open `ContextFolderSync` keeps it
   * among the chat's data sources and follows the user from place to place,
   * beside the sources the user picks; `null` (no location, or a host that
   * does not say) connects nothing and takes away what it connected.
   */
  contextFolder?: ContextFolder | null;
  /**
   * How many attachments the composer accepts in the section the host is
   * showing. Defaults to the widget's own `CHAT_ATTACHMENT_LIMIT`; the Forms
   * section passes 1, because a question there is about a single form and its
   * responses. Values above the widget's cap are ignored (it enforces its
   * own), and every attach entry point honors it — picker, device upload,
   * "Ask AI" row action, drag-and-drop.
   */
  attachmentLimit?: number;
  /**
   * Where the AI backend lives and how to authenticate against it. Omit it
   * and the chat talks to `/api/2.0/ai` on the page's own origin with the
   * session cookie — what the DocSpace client, served from the portal, wants.
   * Pass it when the page is served from elsewhere (Storybook pointed at a
   * portal from the toolbar): every chat request then goes to
   * `${origin}/api/2.0/ai` carrying `headers`, e.g. an `Authorization:
   * Bearer <key>`. The requests never send credentials, so a key has to
   * travel as a header.
   */
  serverApi?: AiServerApi;
  /**
   * The signed-in user's id. The chat remembers the skill sets, knowledge
   * bases and data sources connected to each conversation in the browser's
   * storage, and brings them back when the conversation is opened again,
   * after a reload as well, and the order picked for the AI Models list;
   * the id keeps the records of the users of one browser profile apart.
   * Without it one set of records serves them all.
   */
  userId?: string;
  children: ReactNode;
};

/** Target of the chat's HTTP transport — see `AiAgentProvidersProps.serverApi`. */
export type AiServerApi = {
  /** Portal origin, without a trailing slash and without `/api/2.0/ai`. */
  origin: string;
  /** Sent with every chat request. */
  headers?: Record<string, string>;
};

// Server-mode API config: backend is mounted at the same origin as the
// client under /api/2.0/ai. Engines are intentionally not constructed
// — every method call goes over HTTP via createServerAPI / ApiProvider.
const SERVER_API_BASE_URL = "/api/2.0/ai";

// Next.js evaluates this useMemo during SSR for "use client" components,
// where `window` is undefined. Fall back to an empty origin — the actual
// API calls only fire from useEffect-driven code that runs after hydration.
const getOrigin = () =>
  typeof window === "undefined" ? "" : window.location.origin;

const buildServerApiConfig = (
  origin: string,
  headers?: Record<string, string>,
): ServerAPIConfig => ({
  origin,
  baseUrl: SERVER_API_BASE_URL,
  headers,
  routes: DEFAULT_SERVER_API_ROUTES,
});

// Hydrates Zustand stores (profiles, threads, prompts, servers/tools) from
// the server on mount. Lives inside StoresProvider + ToolsProvider so it
// can read the stores/servers context. Without this, persisted data
// (like AI profiles) would only appear after the first in-session write.
// `enabled: false` (anonymous session) keeps the stores empty instead of
// firing fetches that would all come back 401.
const StoresHydrator = ({ enabled }: { enabled: boolean }) => {
  useProfiles({ isReady: enabled });
  useThread({ isReady: enabled });
  useServers({ isReady: enabled });
  return null;
};

/**
 * Host-driven alias for the composer model picker: the profile is selected
 * as the session chat profile while the picker displays `label` (e.g. an AI
 * agent name) instead of the profile's own name.
 */
export type ProfilePickerAlias = {
  profileId: string;
  label: string;
};

// Applies the alias whenever the host's pick changes (and once profiles
// hydrate). Deliberately NOT keyed on the thread: a thread switch restores
// the thread's own profile, and the host re-drives the alias per thread
// through onThreadContextChange — see ThreadContextBridge.
const ProfilePickerAliasBridge = ({
  alias,
}: {
  alias?: ProfilePickerAlias | null;
}) => {
  const { useProfilesStore } = useStores();
  const initialized = useProfilesStore((s) => s.initialized);
  const getProfileById = useProfilesStore((s) => s.getProfileById);
  const ensureProfiles = useProfilesStore((s) => s.ensureProfiles);
  const setSessionChatProfile = useProfilesStore(
    (s) => s.setSessionChatProfile,
  );

  useEffect(() => {
    if (!alias || !initialized) return;
    // The chat starts knowing only its assigned profiles; the aliased one
    // (a project's model) may be another, so the catalogue is read first.
    let cancelled = false;
    void ensureProfiles().then(() => {
      if (cancelled) return;
      const profile = getProfileById(alias.profileId);
      if (!profile) return;
      setSessionChatProfile({ ...profile, name: alias.label });
    });
    return () => {
      cancelled = true;
    };
  }, [
    alias,
    initialized,
    ensureProfiles,
    getProfileById,
    setSessionChatProfile,
  ]);

  return null;
};

// Hands the opened thread's persisted context back to the host: the engine
// stamps contextEntityId into stored user messages, the message store
// derives the thread's value on load (`undefined` = not settled — a fetch
// in flight or the local echo of a just-created thread — never reported;
// the host's own state is the truth then), and this bridge reports the
// settled value so the host can restore or drop its per-thread agent state.
const ThreadContextBridge = ({
  onThreadContextChange,
}: {
  onThreadContextChange?: (
    contextEntityId: string | null,
    threadId: string,
  ) => void;
}) => {
  const { useMessageStore, useThreadsStore } = useStores();
  const threadId = useThreadsStore((s) => s.threadId);
  const threadContext = useMessageStore((s) => s.threadContextEntityId);

  useEffect(() => {
    if (!onThreadContextChange || !threadId) return;
    if (threadContext === undefined) return;
    onThreadContextChange(threadContext, threadId);
  }, [onThreadContextChange, threadId, threadContext]);

  return null;
};

// The chat-facing tool name (what the LLM calls, e.g.
// `onlyoffice_generate_docx`) differs from the name the editor's AI plugin
// expects in `ai_onCallTool`. The backend used to bridge this via
// `generationToolCallState.toolName` (server: ASC.AI/Core/Tools/Editor/*.cs).
// Now that we drive the call from the host, we map it here. The model's tool
// arguments (description / topic / slideCount / style) are forwarded as-is;
// the plugin reads what it needs.
//
// The server renamed the tools from the `docspace_` to the `onlyoffice_`
// prefix (Bug 83490); both spellings are kept so a portal running an older
// backend keeps generating.
const EDITOR_TOOL_NAME_BY_CHAT_TOOL: Record<string, string> = {
  onlyoffice_generate_docx: "generateDocx",
  onlyoffice_generate_form: "generateForm",
  onlyoffice_generate_presentation: "generatePresentationWithTheme",
  docspace_generate_docx: "generateDocx",
  docspace_generate_form: "generateForm",
  docspace_generate_presentation: "generatePresentationWithTheme",
};

// Server-side document generation tools. The backend creates the file and
// returns it in the tool result. We hide the "Always allow" checkbox for them
// (one-off confirmation only) and open the generated file once approved.
const GENERATE_TOOL_NAMES = Object.keys(EDITOR_TOOL_NAME_BY_CHAT_TOOL);

// The tools whose result names documents they created, drawn as document
// cards under their row (`WidgetConfig.toolResultRenderers`): the document
// agent of ASC.AI.Chat and the editor's generate tools, which take its place
// while it is not configured. A module constant, so the record the library
// keys by never changes.
const DOCUMENT_TOOL_RENDERERS: Record<string, ToolResultRenderer> =
  Object.fromEntries(
    ["document_agent", ...GENERATE_TOOL_NAMES].map((name) => [
      name,
      CreatedDocumentsRenderer,
    ]),
  );

// The lists an agent sets for every conversation it runs: its skill sets and
// knowledge bases (`WidgetConfig.hostOwnedSources`).
const HOST_OWNED_SOURCES: ThreadSourceList[] = ["skillSets", "knowledgeBases"];

// The chat tool name of the tool-call the approval dialog is currently
// showing, or undefined when no call is pending.
const getPendingToolName = (
  manageToolData: ReturnType<
    ReturnType<typeof useStores>["useServersStore"]["getState"]
  >["manageToolData"],
): string | undefined => {
  if (!manageToolData) return undefined;
  const part: unknown = manageToolData.message.content[manageToolData.idx];
  if (!part || typeof part !== "object") return undefined;
  const { type, toolName } = part as { type?: unknown; toolName?: unknown };
  return type === "tool-call" && typeof toolName === "string"
    ? toolName
    : undefined;
};

// Reserves the editor tab INSIDE the "Allow" click of a generate tool. The
// generated file is opened only when the tool result streams back, which is
// outside the user gesture — so the popup blocker would veto `window.open`
// there (Chrome allows it for roughly 5 s after the click, a slow backend
// loses the race). While a generate tool awaits approval, the dialog's
// submit runs `reserveGeneratedFileWindow`; `openGeneratedFileWithToolCall`
// then navigates that tab. When the pending call goes away without the tab
// being used (deny, failed stream, no file id) the blank tab is closed.
// The widget keeps the confirmation dialog open with a loader from "Allow"
// until the tool result streams back, so `onToolCallApproveResult` can open
// the generated file inside the user's gesture window. That wait only serves
// the generate tools above; any other server-side tool (the document agent,
// minutes of work) would hold the dialog for its whole run. For those the
// dialog is released the moment the approval is sent: the library's own
// release later finds nothing pending and is a no-op.
const LongToolApprovalBridge = () => {
  const { useServersStore } = useStores();
  const isApprovingTool = useServersStore((s) => s.isApprovingTool);
  const pendingToolName = useServersStore((s) =>
    getPendingToolName(s.manageToolData),
  );
  const setIsApprovingTool = useServersStore((s) => s.setIsApprovingTool);
  const setManageToolData = useServersStore((s) => s.setManageToolData);

  useEffect(() => {
    if (!isApprovingTool || pendingToolName === undefined) return;
    if (GENERATE_TOOL_NAMES.includes(pendingToolName)) return;
    setIsApprovingTool(false);
    setManageToolData(undefined);
  }, [isApprovingTool, pendingToolName, setIsApprovingTool, setManageToolData]);

  return null;
};

const GenerateToolApprovalBridge = () => {
  const { useServersStore } = useStores();
  const pendingToolName = useServersStore((s) =>
    getPendingToolName(s.manageToolData),
  );
  const isGeneratePending =
    pendingToolName !== undefined &&
    GENERATE_TOOL_NAMES.includes(pendingToolName);

  useEffect(() => {
    if (!isGeneratePending) return;
    const remove = addDialogSubmitInterceptor(reserveGeneratedFileWindow);
    return () => {
      remove();
      // The dialog is gone: either the tab was consumed by
      // openGeneratedFileWithToolCall (then this is a no-op) or the call did
      // not produce a file — drop the spare tab.
      releaseGeneratedFileWindow();
    };
  }, [isGeneratePending]);

  return null;
};

/**
 * Reports a failure from one of the scope-switch reloads below. Those are
 * deliberately not awaited (navigation must not wait on them), so their
 * rejections have nowhere else to go: the step name is logged for support,
 * and the user is told that the chat is showing stale data for this room —
 * on screen it still holds the previous scope's model assignment and tools.
 *
 * Not a hook, so the string comes from `getCommonTranslation` (reads
 * `window.i18n`) rather than `useCommonTranslation`.
 */
// A 403 means the user has no access to this room/agent (e.g. opening an agent
// created by another admin). The host already surfaces that as a "view-only"
// notice, so the raw error toast is noise that races it on open (Bug 83181).
// The chat lib's server API rejects with a plain `Error` whose message is
// `HTTP <status>` — the status is only in the text, not a `.status` property —
// so the message is checked alongside the axios-style shapes.
const isForbiddenError = (error: unknown): boolean => {
  const e = error as {
    response?: { status?: number };
    status?: number;
    message?: unknown;
  };
  if (e?.response?.status === 403 || e?.status === 403) return true;
  return typeof e?.message === "string" && /\bHTTP\s+403\b/.test(e.message);
};

const logRescopeFailure = (step: string, reload: Promise<unknown>): void => {
  void reload.catch((error: unknown) => {
    console.error(`[ai-agent] scope switch: ${step} failed`, error);
    if (!isForbiddenError(error)) toastr.error(error as Error);
  });
};

// Illustration + tagline above the suggestion chips of an empty chat. Static
// (it reads its own string through window.i18n), so one element is created
// once and reused instead of being rebuilt per render.
const defaultChatIntro = <ChatIntro />;
// Static, so it never invalidates the widget config memo.
const analyzeIntro = <AnalyzeIntro />;

// The fields `select` reads, kept in state and refreshed whenever one of them
// changes -- the narrow observation `useObserver(fn)` gave, without that
// deprecated hook and without making the whole provider an `observer`, which
// would re-render it for every observable its body happens to read.
// `fireImmediately` covers a change between the first render and the effect.
const useObservedFields = <T extends object>(select: () => T): T => {
  const [fields, setFields] = useState(select);
  const selectRef = useRef(select);
  selectRef.current = select;
  useEffect(
    () =>
      reaction(
        () => selectRef.current(),
        (next) =>
          setFields((prev) => (comparer.shallow(prev, next) ? prev : next)),
        { equals: comparer.shallow, fireImmediately: true },
      ),
    [],
  );
  return fields;
};

const AiAgentProviders = ({
  locale,
  theme,
  callbacks,
  isStandalone,
  isAvailable = false,
  canUseAi = true,
  getAgentRoomId,
  openResultFile,
  closeEditorPanel,
  entityId,
  contextEntityId,
  roomsSectionAvailable = true,
  hideProfilePicker = false,
  profilePickerReadOnly,
  isAgentRoom = false,
  profilePickerActions,
  profilePickerAlias,
  onProfilePickerSelect,
  onProfilePickerOpen,
  formatChatError,
  canManageAiSettings = false,
  askUserQuestions = false,
  onThreadContextChange,
  composerHeader,
  composerDisabled,
  composerNotice,
  suggestions,
  chatIntro,
  getContextRoomIcon,
  contextRoom,
  contextFolder,
  attachmentLimit,
  serverApi,
  userId,
  children,
}: AiAgentProvidersProps) => {
  const { t } = useTranslation("Common");
  const aiChatLocale = normalizeAiChatLocale(locale);
  const { foldersApi, filesApi, operationsApi, filesSettingsApi, aiApi } =
    useFilesApi();

  const aiChatTranslations = useMemo(
    () => ({
      ModelAssignmentDescription: t("Common:ModelAssignmentDescription"),
    }),
    [t],
  );

  // The panel store is created here rather than by `AiChatStoreProvider`
  // below, because the analyze mode lives on it and everything this body
  // assembles — the attachment cap, the composer actions, the chips — is
  // derived from that mode. Only the flat fields are observed, never the mode
  // object itself.
  const aiChatStore = useMemo(() => new AiChatStore(), []);
  const {
    analyzeActive,
    analyzePending,
    analyzeAttachmentId,
    analyzeFileName,
    composerContextHidden,
    knowledgePickerHidden,
    sourcesManager,
    chatAgent,
  } = useObservedFields(() => ({
    analyzeActive: aiChatStore.isAnalyzeMode,
    analyzePending: aiChatStore.isAnalyzePending,
    analyzeAttachmentId: aiChatStore.analyzeAttachmentId,
    analyzeFileName: aiChatStore.analyzeFormTitle,
    composerContextHidden: aiChatStore.composerContextHidden,
    knowledgePickerHidden: aiChatStore.knowledgePickerHidden,
    sourcesManager: aiChatStore.sourcesManager,
    chatAgent: aiChatStore.chatAgent,
  }));

  // Ids of attached files the backend flagged as analyzable. The attachments
  // store keeps only `{id, title, kind, path, type}` per ref, so `canAnalyze`
  // exists in the attach response alone and is remembered here. Ids of removed
  // attachments are harmless — the lookup always intersects with the current
  // refs.
  const [analyzableIds, setAnalyzableIds] = useState<string[]>([]);
  // The picture of the chat the user clicked, shown in the portal's media
  // viewer rather than the chat library's own.
  const [openedImage, setOpenedImage] = useState<
    Parameters<NonNullable<WidgetConfig["onOpenImage"]>>[0] | null
  >(null);
  const closeOpenedImage = useCallback(() => setOpenedImage(null), []);

  const isMobile = useIsMobile();

  const onFilesAttached = useCallback(
    (attached: AttachedFileInfo[]) => {
      // The form's chip is on the draft now. `useAttachHostFilesToChat`
      // entered the mode when the attach started — this is the other half:
      // from here an empty draft means the user removed the chip, not that
      // the attach is still in flight. Started again as well, for the entry
      // routes that report an attach without having gone through the hook.
      const subject = attached.find((f) => f.analyzeOnly && f.entryId);
      if (subject) {
        aiChatStore.startAnalyzeMode({
          entryId: subject.entryId,
          title: subject.title,
        });
        // `subject.id` is what `attachments/save-files-many` minted for the
        // form; the starter questions are asked for by that, not by the host
        // file id, so this report is the first moment the poll can start.
        aiChatStore.markAnalyzeAttached(subject.entryId, subject.id);
      }

      const analyzable = attached.filter((f) => f.canAnalyze);
      if (analyzable.length === 0) return;

      setAnalyzableIds((prev) => [...prev, ...analyzable.map((f) => f.id)]);
    },
    [aiChatStore],
  );

  // Never above what the widget itself enforces: a host asking for more would
  // only make the cap toast quote a number the store does not honor.
  const sectionAttachmentLimit = Math.min(
    Math.max(1, attachmentLimit ?? CHAT_ATTACHMENT_LIMIT),
    CHAT_ATTACHMENT_LIMIT,
  );

  // Where files the user brings into the chat are stored as portal files:
  // the location the rounds work in, else the chat's own scope (an AI
  // project), else My documents (see `uploadFilesToChat`).
  const uploadFolderId = contextEntityId ?? entityId;

  // File-attachment integration: the composer "attach" actions, the message
  // "Save as file" handler, and the supporting dialogs/device-upload input.
  const {
    composerActions: attachActions,
    onPickContextRooms,
    onPickKnowledgeRooms,
    onAddContextFolder,
    onOpenContextRoom,
    onSaveAsFile,
    onSaveToRoom,
    exportFormats,
    overlay,
  } = useFilesIntegration({
    entityId: uploadFolderId,
    onFilesAttached,
    onSkillRoomsChange: sourcesManager?.onSkillRoomsChange,
    getContextRoomIcon,
    roomsSectionAvailable,
  });

  // The composer's slash menu changes the Skill sets too. Inside an AI
  // project they are its settings: a user who may not change them gets no
  // "Manage skill sets" and no way to disconnect a set, and a change by one
  // who may is saved through the project (`onSkillRoomsChange`).
  const skillSetMenu = useSkillSetMenu({ sourcesManager, onPickContextRooms });

  // The slash menu's Knowledge bases follow the same owner. In an AI project
  // they are saved with it, so a base cannot be dropped from the chat alone
  // and "Manage knowledge bases" opens the project's selector of them - or
  // is left out for a user who may not change them. An ordinary chat picks its own
  // in the room selector.
  const sourcesOwned = !!sourcesManager;
  const manageSources = sourcesManager?.onManage ?? null;
  const onManageKnowledge = useMemo(
    () =>
      sourcesManager
        ? manageSources
          ? () => manageSources("knowledge")
          : undefined
        : onPickKnowledgeRooms,
    [sourcesManager, manageSources, onPickKnowledgeRooms],
  );

  // Platform adapter passed downstream. Its `file` adapter is wired to the
  // host's save handler, and it tracks the host locale/theme internally (the
  // adapter identity stays stable, so chat stores aren't rebuilt).
  const platform = usePlatformAdapter({
    locale: aiChatLocale,
    theme,
    onSaveAsFile,
    onOpenFile: openAttachedFile,
    exportFormats,
  });

  // Tools that occupy the "editor" host group. `open_file` swaps this to the
  // editor's native tool list (addImage, checkSpelling, ...) once the panel
  // is up, and restores it back on close. A DOM CustomEvent drives the swap
  // so handlers (which run outside React) can trigger a re-render.
  const [editorTools, setEditorTools] =
    useState<HostTool[]>(fileManagementTools);

  useEffect(() => {
    const handler = (e: Event) => {
      const { detail } = e as CustomEvent<EditorToolsChangedDetail>;
      setEditorTools(detail.tools);
    };
    window.addEventListener(EDITOR_TOOLS_EVENT, handler);
    return () => window.removeEventListener(EDITOR_TOOLS_EVENT, handler);
  }, []);

  const hostToolGroups = useMemo(
    () => [buildEditorToolGroup(editorTools)],
    [editorTools],
  );

  // After the user approves a generate tool, the lib resolves its result and
  // calls this before closing the dialog / resuming the stream. The result
  // carries the created file (`data.id`) and the second arg carries the
  // tool-call context (`toolName` + `toolArgs`). We open the file in a new tab
  // and re-run the same tool inside the editor with the model's original
  // arguments via postMessage (replacing the old `?withTool=true` URL flag).
  // Dedupe by file id so a re-emitted result doesn't reopen.
  const openedGenerateFilesRef = useRef<Set<number | string>>(new Set());

  const onToolCallApproveResult = useCallback(
    (result: unknown, ctx: ToolCallApproveContext) => {
      // Trace the flow only — never dump tool args or the result payload
      // (they may carry user content).
      console.log(`[ai-agent] onToolCallApproveResult: ${ctx.toolName}`);
      // The tool result arrives as a JSON string (the backend serializes it
      // for the LLM); parse it before reading the created file id, but keep
      // accepting a ready object in case the lib changes the contract.
      type GenerateResult = { id?: unknown; data?: { id?: unknown } } | null;
      let payload: GenerateResult = null;
      if (typeof result === "string") {
        try {
          payload = JSON.parse(result) as GenerateResult;
        } catch {
          payload = null;
        }
      } else {
        payload = result as GenerateResult;
      }
      const rawId = payload?.data?.id ?? payload?.id;
      if (typeof rawId !== "number" && typeof rawId !== "string") {
        console.warn(
          `[ai-agent] onToolCallApproveResult: no file id in the "${ctx.toolName}" result — skip`,
        );
        return;
      }
      if (openedGenerateFilesRef.current.has(rawId)) {
        console.log(
          `[ai-agent] onToolCallApproveResult: file ${rawId} already opened — skip`,
        );
        return;
      }

      // Map the chat tool name to the name the editor's AI plugin expects.
      // An unknown name means the backend renamed a tool and this map was not
      // updated: the plugin would ignore the raw name and leave the opened
      // file empty with no error, so fail loudly here instead.
      const editorToolName = EDITOR_TOOL_NAME_BY_CHAT_TOOL[ctx.toolName];
      if (!editorToolName) {
        console.warn(
          `[ai-agent] onToolCallApproveResult: "${ctx.toolName}" is not a known generate tool — the editor plugin tool name is unmapped, skip`,
        );
        return;
      }

      openedGenerateFilesRef.current.add(rawId);

      console.log(
        `[ai-agent] opening generated file ${rawId} with editor tool "${editorToolName}"`,
      );
      const opened = openGeneratedFileWithToolCall(
        rawId,
        editorToolName,
        ctx.toolArgs,
      );
      if (opened) return;

      // The tab was blocked (no reservation and the gesture had expired, or
      // popups are blocked outright). Offer a click — a fresh user gesture —
      // that opens the file and runs the generation tool in it.
      const toastId = toastr.info(
        <Link
          type={LinkType.action}
          isHovered
          onClick={() => {
            if (
              openGeneratedFileWithToolCall(rawId, editorToolName, ctx.toolArgs)
            ) {
              toastr.dismiss(toastId);
            }
          }}
        >
          {t("Common:OpenGeneratedDocument")}
        </Link>,
        null,
        0,
        true,
      );
    },
    [t],
  );

  // Reduced to primitives so a host passing a fresh `serverApi` object on
  // every render does not rebuild the whole chat bundle below: only a real
  // change of target or credentials does.
  const serverOrigin = serverApi?.origin || getOrigin();
  const serverHeadersKey = serverApi?.headers
    ? JSON.stringify(serverApi.headers)
    : "";

  const { stores, ctx, serverApiConfig } = useMemo(() => {
    const eventBus = new ChatEventBus();
    const callbacksManager = new CallbacksManager();
    const middlewareRunner = new MiddlewareRunner([
      analyzeSentMiddleware(aiChatStore),
    ]);
    const servers = new Servers(platform, eventBus);

    const appCtx = {
      storage: storageAdapter,
      platform,
      servers,
      eventBus,
      callbacksManager,
      middlewareRunner,
      // Standalone portals don't ship with the ONLYOFFICE AI cloud — skip
      // the auto-register, hide the built-in "onlyoffice" provider type
      // from Add/Edit model dropdowns, and hide the matching row in
      // Web Search settings.
      onlyofficeConfig: isStandalone ? undefined : { baseUrl: serverOrigin },
      hiddenProviders: isStandalone
        ? (["onlyoffice"] as ProviderType[])
        : undefined,
      hiddenWebSearchProviders: isStandalone
        ? (["ONLYOFFICE"] as WebSearchProviderId[])
        : undefined,
    };

    const config = buildServerApiConfig(
      serverOrigin,
      serverHeadersKey
        ? (JSON.parse(serverHeadersKey) as Record<string, string>)
        : undefined,
    );
    // No `engines` argument → every method call routes over HTTP to the
    // backend mounted at `${origin}${baseUrl}`.
    const api = createServerAPI(config);
    const appStores = createStores({
      keys: storeKeys,
      ctx: appCtx,
      api,
      // Initial scope only — deliberately not a dependency. Scope changes
      // re-scope the live bundle below instead of re-creating it, which
      // would blink the whole chat (and every profiles-gated UI).
      entityId,
      // Cursor pagination for threads and messages: the sidebar loads 100
      // threads and infinite-scrolls, and every full-history read is paged
      // instead of one unbounded request. The portal backend honors the
      // `count`/`cursor` params. This bundle is host-created, so the flag
      // has to be set here — `WidgetConfig.enablePagination` only reaches
      // the stores the library builds for itself.
      enablePagination: true,
      // The skill sets, knowledge bases and data sources of each
      // conversation are kept in the browser's storage, per user, and come
      // back when the conversation is opened again (or the page reloads);
      // the thread storage has no field for them. Not during SSR, which
      // has no storage to read.
      threadSources:
        typeof window === "undefined"
          ? undefined
          : { storage: settingsAdapter, scope: userId || undefined },
      // The order picked for the AI Models list in Settings, kept the same
      // way: in the browser's storage, per user. Without it the list opens
      // newest first on every page load.
      modelsSort:
        typeof window === "undefined"
          ? undefined
          : { storage: settingsAdapter, scope: userId || undefined },
    });

    return { stores: appStores, ctx: appCtx, serverApiConfig: config };
  }, [
    isStandalone,
    platform,
    aiChatStore,
    serverOrigin,
    serverHeadersKey,
    userId,
  ]);

  // The host reaches the data source selector through the panel store.
  useEffect(() => {
    aiChatStore.setAddDataSource(onAddContextFolder);
    return () => aiChatStore.setAddDataSource(null);
  }, [aiChatStore, onAddContextFolder]);

  // The "+" menu's Knowledge bases and Data sources: the connected sources,
  // each with its remove control, and the "Manage ..." row of each list.
  const { composerKnowledge, composerDataSources } = useComposerSourceLists({
    useCloudsStore: stores.useCloudsStore,
    onPickKnowledgeRooms,
    onOpenContextRoom,
    onAddContextFolder,
    knowledgePickerHidden,
    sourcesManager,
  });

  // While "Analyze responses" is on, the chat is about that one form: the cap
  // drops to one and the composer's attach actions go away, so the "+" menu
  // stops offering something the cap would then refuse. The mode is state on
  // the panel store, not a property of the draft — it outlives the message
  // that takes the form off the composer (see `AiChatStore.analyzeMode`).

  // The number the composer enforces and the reason the refusal quotes — see
  // `resolveAttachmentCap` for why the analyze mode ends up with no slots at
  // all once its first message is out.
  const attachmentCap = useMemo<AttachmentCap>(
    () =>
      resolveAttachmentCap({
        analyzeActive,
        analyzePending,
        analyzeFileName,
        sectionLimit: sectionAttachmentLimit,
      }),
    [analyzeActive, analyzePending, analyzeFileName, sectionAttachmentLimit],
  );

  const composerActions = useMemo(
    () => (analyzeActive ? [] : attachActions),
    [analyzeActive, attachActions],
  );

  // The starter questions of the form being analyzed: asked for once, then
  // waited for on the socket. In this mode the message is about this form's
  // answers, so the static chips are not shown in the meantime — a generic
  // chip would ask the wrong question.
  const readSuggestedQuestions = useCallback<ReadSuggestedQuestions>(
    (attachmentId, signal) => aiApi.getSuggestedQuestions(attachmentId, signal),
    [aiApi],
  );

  // Asked for by the attachment the form became, so the wait starts only once
  // the attach has reported it back.
  const { questions: analyzeQuestions, onTyping } = useAnalyzeQuestions(
    readSuggestedQuestions,
    analyzeAttachmentId,
  );

  // Writing your own question makes the suggestions moot — stop waiting for
  // them (and let the wait end for good, the chips are not coming back).
  useComposerTyping(analyzeActive, onTyping);

  // Whether the PREVIOUS scope was an agent room — needed to tell a real
  // thread-scope change from plain folder navigation (see the effect below).
  // Updated only by that effect, so between entityId changes it holds the
  // agent-ness of the scope the chat currently shows.
  const wasAgentRoomRef = useRef(isAgentRoom);

  // Live re-scope on entityId changes (entering or leaving an AI project):
  // the bundle — and everything not scope-bound (profiles list, servers UI,
  // router page) — stays intact; only what the scope owns is reloaded.
  // Threads re-init themselves through `WidgetConfig.entityId` (the
  // useThread hydration effect), so they are not touched here.
  useEffect(() => {
    if (stores.getEntityId() === entityId) {
      // Same scope, but the host may have (re)resolved its agent-ness after
      // the id (folder data loads progressively) — keep the ref in sync so
      // the NEXT navigation compares against the correct previous state.
      wasAgentRoomRef.current = isAgentRoom;
      return;
    }
    stores.setEntityId(entityId);

    const wasAgentRoom = wasAgentRoomRef.current;
    wasAgentRoomRef.current = isAgentRoom;

    const profiles = stores.useProfilesStore.getState();
    const threads = stores.useThreadsStore.getState();
    const servers = stores.useServersStore.getState();
    const attachments = stores.useAttachmentsStore.getState();

    // Thread storage knows only two scopes — an agent room or the global
    // area (the backend folds every non-agent entityId to global). So plain
    // navigation between folders/rooms never changes which threads the chat
    // shows, and the open conversation (including a streaming session in the
    // side panel) must survive it: keep the thread and the composer
    // attachments, only the send scope (`setEntityId` above) follows the
    // location. Crossing an agent-room boundary in either direction — or
    // between two agent rooms — is a real scope change and resets as before.
    // `hideProfilePicker` hosts predate `isAgentRoom` and treat every
    // entityId as an agent scope, so they keep the reset unconditionally.
    const threadScopeChanged = wasAgentRoom || isAgentRoom || hideProfilePicker;

    if (threadScopeChanged) {
      // A scope switch right after an explicit picker selection (agent pick
      // sets the aliased profile, plain pick sets the profile itself) must
      // not wipe that selection — the default reset runs AFTER the alias
      // bridge and would drop it. Reset the session so the room's own
      // assignment wins whenever the host fixes the model for the scope:
      // either an agent room (`isAgentRoom` — its picker may still be shown as
      // a read-only label or an editable combo) or a fully hidden picker
      // (`hideProfilePicker`, kept as a fallback so callers that hide the
      // picker keep the pre-`isAgentRoom` reset behavior).
      threads.onSwitchToNewThread({
        keepSessionProfile: !(isAgentRoom || hideProfilePicker),
      });
    }
    // Sessions barred from AI (anonymous public room / public preview,
    // guests) must not fire the reloads below: every request would answer
    // 401 (hydration is off for them too — see `StoresHydrator enabled`).
    // The local scope sync above still runs so the stores are consistent
    // if the ability ever flips on.
    if (!canUseAi) return;

    // Fire-and-forget by design — navigation must not wait on these. Each
    // one is a store action that rejects on a failed read, so they get an
    // explicit handler: an unhandled rejection on every failed room switch
    // is noise nobody can act on, and the previous scope's data staying on
    // screen is a milder failure than the chat refusing to open.
    logRescopeFailure(
      "profiles:modelAssignment",
      profiles.reloadModelAssignment(),
    );
    logRescopeFailure(
      "profiles:extendedThinking",
      profiles.reloadExtendedThinking(),
    );
    logRescopeFailure("servers:reload", servers.reload());
    if (threadScopeChanged) {
      logRescopeFailure(
        "attachments:clearFiles",
        attachments.clearAttachmentFiles(),
      );
      logRescopeFailure(
        "attachments:clearImages",
        attachments.clearAttachmentImages(),
      );
    }
  }, [entityId, isAgentRoom, hideProfilePicker, stores, canUseAi]);

  const onDropFiles = useCallback(
    (files: File[]) =>
      uploadFilesToChat(files, {
        entityId: uploadFolderId,
        foldersApi,
        filesApi,
        operationsApi,
        filesSettingsApi,
        useAttachmentsStore: stores.useAttachmentsStore,
        onFilesAttached,
        attachmentCap,
        t,
      }),
    [
      uploadFolderId,
      foldersApi,
      filesApi,
      operationsApi,
      filesSettingsApi,
      stores,
      onFilesAttached,
      attachmentCap,
      t,
    ],
  );

  // Which chips to show depends on what the composer holds right now, so the
  // attachment refs are read straight from the store the widget writes to —
  // that covers drag-and-drop and chip removal, not just the attach dialog.
  // Images live in their own bucket (attachFilesToChat re-keys them), so
  // both lists are counted.
  const attachedFileIds = stores.useAttachmentsStore((s) =>
    [...s.attachmentFiles, ...s.attachmentImages].map((f) => f.id).join(","),
  );

  const resolvedSuggestions = useMemo(
    () =>
      resolveSuggestions(
        suggestions,
        attachedFileIds === "" ? [] : attachedFileIds.split(","),
        analyzableIds,
        { active: analyzeActive, questions: analyzeQuestions },
      ),
    [
      suggestions,
      attachedFileIds,
      analyzableIds,
      analyzeActive,
      analyzeQuestions,
    ],
  );

  // What the cards of created documents take from the chat: the agent's
  // name for "created by" and "Save to room...". Only a chat on an agent
  // offers the copy: its documents lie in the conversation's own folder,
  // while a chat with no agent (in Files, say) saves them where the user is.
  const agentName = chatAgent?.name ?? null;
  const isChatOnAgent = !!chatAgent;
  const createdDocuments = useMemo<CreatedDocumentsContextValue>(
    () => ({
      agentName,
      onSaveToRoom: isChatOnAgent ? onSaveToRoom : undefined,
    }),
    [agentName, isChatOnAgent, onSaveToRoom],
  );

  const ownCallbacks = useMemo<ChatCallbacks>(
    () => ({
      ...analyzeModeCallbacks(aiChatStore),
      // A file the chat uploaded from the device for the draft goes with its
      // attachment (see `device-uploads`); a file picked from the portal is
      // the user's and stays.
      onDraftAttachmentRemoved: ({ entryId }) => {
        void removeDeviceUpload(filesApi, entryId);
      },
    }),
    [aiChatStore, filesApi],
  );

  const chatCallbacks = useMemo(
    () => composeCallbacks(callbacks, ownCallbacks),
    [callbacks, ownCallbacks],
  );

  // Read once: the key is changed by hand in the developer tools, and the
  // page is reloaded after that.
  const [debugMode] = useState(readDebugMode);

  // The label is read here: the badge is drawn inside the chat lib's own
  // i18n context, which does not hold the host's strings.
  const byokLabel = t("AIByok");
  const profilePickerBadge = useCallback(
    (profile: Profile) =>
      isByokProfile(profile) ? <ByokBadge label={byokLabel} /> : null,
    [byokLabel],
  );

  const widgetConfig = useMemo<WidgetConfig>(
    () => ({
      // Off unless the user turned the debug mode on in `localStorage`
      // (see `debug-mode.ts`); left out when off, so the library's own
      // switches are not overridden.
      ...(debugMode ? { debugUsage: true, debugExport: true } : {}),
      composerActions,
      composerHeader,
      composerDisabled,
      composerNotice,
      entityId,
      contextEntityId,
      // Host-driven model-picker visibility: the lib falls back to hiding
      // whenever entityId is set, but here entityId is the AI project the
      // chat is open in, whose picker is a read-only label of its own.
      hideProfilePicker,
      // Read-only label instead of an interactive picker (overrides the
      // entityId hide-heuristic, deferring to an explicit hideProfilePicker).
      profilePickerReadOnly,
      profilePickerActions,
      profilePickerBadge,
      onProfilePickerSelect,
      onProfilePickerOpen,
      dropdownNavigation: isMobile ? "drilldown" : "flyout",
      formatChatError,
      ...getSettingsEntryConfig(canManageAiSettings),
      disableAskUserTool: !askUserQuestions || analyzeActive,
      onOpenImage: setOpenedImage,
      // Hide "Always allow" only for generate tools (matched by full name).
      hideToolAllowAlways: GENERATE_TOOL_NAMES,
      onToolCallApproveResult,
      composerActionSendSize: 32,
      composerPlaceholder: t("AskAnyQuestion"),
      webSearchSaveMode: "button",
      welcomeDescription: t("Common:WelcomeAiChatDescription"),
      // Context-specific chips: the host builds the lists for the current
      // section, and the set is narrowed above by what is attached.
      suggestions: resolvedSuggestions,
      // Rendered by the library above the chips, under the same "empty chat"
      // gate — no chips, no intro.
      suggestionsHeader: analyzeActive
        ? analyzeIntro
        : (chatIntro ?? defaultChatIntro),

      // Route drag-and-drop through the portal-upload + attach flow (same as
      // the "Upload from device" button) instead of the library's in-memory
      // default, so dropped DOCX/PDF/XLSX are supported too.
      onDropFiles,
      // The context room is the room the user is in, connected by
      // ContextRoomSync; the composer's picker lists the other Instructions
      // rooms. DocSpace is one cloud to the library, so the picker
      // skips the cloud level and lists the rooms straight away.
      hideContextClouds: true,
      // A connected Instructions room contributes its skills and nothing
      // else: the round's context stays the location (`contextEntityId`),
      // so the AI service's location line and generated files follow the
      // folder the user is in, not the room. The scope-bound behaviour the
      // option used to buy (per-room tools and preferences) went with the
      // AI agents.
      contextRoomScopesRounds: false,
      // The AI project view lists the sources beside the chat, so the
      // "+" menu drops its Skill sets and Knowledge bases there.
      hideComposerContext: composerContextHidden,
      // With vectorization off on the portal no Knowledge room can be picked
      // for a chat: the composer loses its knowledge base picker.
      hideKnowledgePicker: knowledgePickerHidden,
      // The "+" menu's Skill sets open the slash menu's skill list: the
      // connected sets as groups with their skills, a bin per set and
      // "Manage skill sets...". Inside an agent that row, as the slash
      // menu's own, opens the host's selector of the agent's skill sets for
      // those who may change it (an ordinary chat's opens the
      // Instructions room picker, `onPickContextRooms`); a member who may
      // not gets neither the row nor the bins.
      composerSkillList: true,
      onManageSkillSets: skillSetMenu.onManageSkillSets,
      // Knowledge bases are picked in the room selector, several at once
      // ("Manage knowledge bases..."), and a connected one opens in Files
      // from its row. With knowledge search off the list keeps the bases
      // connected earlier, each removable, and nothing to add one.
      composerKnowledge,
      // Data sources: any folders and rooms of the portal as the chat's
      // context, up to the library's limit; the AI service tells the model
      // which they are.
      composerDataSources,
      onPickContextRooms: skillSetMenu.onPickContextRooms,
      hideContextRoomDisconnect: skillSetMenu.hideContextRoomDisconnect,
      onDisconnectContextRoom: skillSetMenu.onDisconnectContextRoom,
      onOpenContextRoom,
      // The slash menu's "Manage knowledge bases" (the "+" menu's list is
      // built above, in `composerKnowledge`).
      onPickKnowledgeRooms: onManageKnowledge,
      hideKnowledgeDisconnect: sourcesOwned,
      onOpenKnowledgeRoom: onOpenContextRoom,
      // The slash menu's "Manage sources": one more folder or room as a
      // data source, the same selector the "+" menu's Data sources opens.
      // The "+" menu's own list is `composerDataSources`, so this adds no
      // Folder slot to it.
      onPickFolderContext: onAddContextFolder,
      // Inside an agent its skill sets and knowledge bases are its settings,
      // set for every conversation: a conversation opened again does not
      // bring back its own copy of them. Its data sources stay the user's
      // own and come back with it.
      hostOwnedSources: sourcesOwned ? HOST_OWNED_SOURCES : undefined,
      // Every reply of a chat on an agent starts with the agent's logo; the
      // default agent's replies carry none.
      assistantLogo: chatAgent?.logo,
      // A document a reply created is a card under its tool call: its type
      // icon and name, "created by <agent>" in a chat on an agent, a click
      // that opens it and "Save to room...".
      toolResultRenderers: DOCUMENT_TOOL_RENDERERS,
    }),
    [
      debugMode,
      composerActions,
      composerHeader,
      composerDisabled,
      composerNotice,
      entityId,
      contextEntityId,
      analyzeActive,
      hideProfilePicker,
      profilePickerReadOnly,
      profilePickerActions,
      profilePickerBadge,
      onProfilePickerSelect,
      isMobile,
      formatChatError,
      canManageAiSettings,
      askUserQuestions,
      onToolCallApproveResult,
      onDropFiles,
      resolvedSuggestions,
      chatIntro,
      composerContextHidden,
      knowledgePickerHidden,
      skillSetMenu.onPickContextRooms,
      skillSetMenu.hideContextRoomDisconnect,
      skillSetMenu.onDisconnectContextRoom,
      skillSetMenu.onManageSkillSets,
      onManageKnowledge,
      sourcesOwned,
      onAddContextFolder,
      onOpenContextRoom,
      sourcesManager,
      chatAgent,
      composerKnowledge,
      composerDataSources,
      t,
    ],
  );

  useEffect(
    () =>
      attachHostToolsRuntime({
        servers: ctx.servers,
        useServersStore: stores.useServersStore,
        eventBus: ctx.eventBus,
      }),
    [ctx.servers, ctx.eventBus, stores.useServersStore],
  );

  useEffect(() => {
    if (openResultFile) attachOpenResultFile(openResultFile);
  }, [openResultFile]);

  useEffect(() => {
    if (closeEditorPanel) attachCloseEditorPanel(closeEditorPanel);
  }, [closeEditorPanel]);

  return (
    <AiChatAvailabilityContext.Provider value={isAvailable && canUseAi}>
      <EventsProvider
        callbacksManager={ctx.callbacksManager}
        callbacks={chatCallbacks}
      >
        <PlatformProvider platform={platform}>
          <AiChatI18nIsolator
            locale={aiChatLocale}
            translations={aiChatTranslations}
          >
            <ComponentsProvider overrides={componentOverrides}>
              <WidgetConfigProvider config={widgetConfig}>
                <ApiProvider config={serverApiConfig}>
                  <StoresProvider stores={stores}>
                    <ThemeProvider theme={theme} customThemes={portalThemes}>
                      <ImagesProvider overrides={imageOverrides}>
                        <ToolsProvider
                          hostToolGroups={hostToolGroups}
                          servers={ctx.servers}
                          eventBus={ctx.eventBus}
                        >
                          <StoresHydrator enabled={canUseAi} />
                          <ProfilePickerAliasBridge
                            alias={profilePickerAlias}
                          />
                          <ThreadContextBridge
                            onThreadContextChange={onThreadContextChange}
                          />
                          <GenerateToolApprovalBridge />
                          <LongToolApprovalBridge />
                          <AiChatStoreProvider store={aiChatStore}>
                            <ContextRoomProvider
                              rooms={
                                Array.isArray(contextRoom)
                                  ? contextRoom
                                  : contextRoom
                                    ? [contextRoom]
                                    : []
                              }
                            >
                              <ContextFolderProvider
                                folder={contextFolder}
                                storage={contextFolderStorage}
                                scope={userId || undefined}
                              >
                                <ContextRoomWatcher />
                                <AiChatStoresBridge />
                                {getAgentRoomId ? null : <AgentRoomIdSync />}
                                {/* The per-section attachment cap covers the
                                  host subtree and the chat's own dialogs
                                  alike — picker, device upload, "Ask AI" row
                                  action, drop zone. */}
                                <AttachmentLimitContext.Provider
                                  value={attachmentCap}
                                >
                                  {/* The host subtree attaches files too (the
                                    "Ask AI" action, the chat-panel drop
                                    zone): hand it the same reporter the
                                    dialogs get as a prop, so `canAnalyze`
                                    survives every entry point. */}
                                  <OnFilesAttachedContext.Provider
                                    value={onFilesAttached}
                                  >
                                    {/* The cards the chat draws for created
                                      documents read the agent and the copy
                                      action from here. */}
                                    <CreatedDocumentsContext.Provider
                                      value={createdDocuments}
                                    >
                                      {children}
                                    </CreatedDocumentsContext.Provider>
                                  </OnFilesAttachedContext.Provider>
                                  {overlay}
                                  {openedImage ? (
                                    <ImageViewerBoundary
                                      onClose={closeOpenedImage}
                                    >
                                      <Suspense fallback={null}>
                                        <ChatImageViewer
                                          request={openedImage}
                                          onClose={closeOpenedImage}
                                        />
                                      </Suspense>
                                    </ImageViewerBoundary>
                                  ) : null}
                                </AttachmentLimitContext.Provider>
                              </ContextFolderProvider>
                            </ContextRoomProvider>
                          </AiChatStoreProvider>
                        </ToolsProvider>
                      </ImagesProvider>
                    </ThemeProvider>
                  </StoresProvider>
                </ApiProvider>
              </WidgetConfigProvider>
            </ComponentsProvider>
          </AiChatI18nIsolator>
        </PlatformProvider>
      </EventsProvider>
    </AiChatAvailabilityContext.Provider>
  );
};

export default AiAgentProviders;

export { useIsAiChatAvailable } from "./availability";
export {
  useContextRoom,
  useContextRooms,
  type ContextRoom,
} from "./context-room";
export { useApi, useI18n, useStores } from "@onlyoffice/ai-chat";
export { DEFAULT_SERVER_API_ROUTES } from "@onlyoffice/ai-chat";
export type {
  ComposerAction,
  Profile,
  ProfilePickerAction,
  ServerAPIConfig,
} from "@onlyoffice/ai-chat";
export type { SaveAsFileHandler } from "./platform";

export {
  AiChatStore,
  AiChatStoreProvider,
  useAiChatStore,
} from "./ai-chat-store";
export type { AiChatAgent, AiChatRouterPage } from "./ai-chat-store";
