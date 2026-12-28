import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import type { ComposerMenuItem } from "@onlyoffice/ai-chat";

// `ContextRoomSync` (the cloud id) reaches the chat library, whose styles
// jsdom cannot load; the hook under test needs nothing from it.
vi.mock("@onlyoffice/ai-chat", () => ({
  useStores: () => ({}),
  FOLDER_CONTEXTS_LIMIT: 20,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (
      key: string,
      options?: { defaultValue?: string; name?: string },
    ): string =>
      (options?.defaultValue ?? key).replace("{{name}}", options?.name ?? ""),
    i18n: { language: "en" },
  }),
}));

import { CONTEXT_ROOM_CLOUD } from "../context-room/ContextRoomSync";
import { useComposerSourceLists } from "./use-composer-sources";

type Connected = {
  cloud: string;
  room: { id: string; name: string; kind?: "room" | "folder" };
}[];

let state: {
  selectedKnowledgeFolders: Connected;
  deselectKnowledgeFolder: (cloud: string, id: string) => void;
};
const deselectKnowledgeFolder = vi.fn();
const useCloudsStore = ((selector: (s: typeof state) => unknown) =>
  selector(state)) as unknown as Parameters<
  typeof useComposerSourceLists
>[0]["useCloudsStore"];

const onPickKnowledgeRooms = vi.fn();
const onOpenContextRoom = vi.fn();

let sourcesManager: {
  onManage: ((kind: "skills" | "knowledge") => void) | null;
  onKnowledgeRoomRemove?: (roomId: string) => void;
} | null = null;
const lists = (knowledgePickerHidden = false) =>
  renderHook(() =>
    useComposerSourceLists({
      useCloudsStore,
      onPickKnowledgeRooms,
      onOpenContextRoom,
      knowledgePickerHidden,
      sourcesManager,
    }),
  ).result.current;

const texts = (rows: ComposerMenuItem[]) =>
  rows.map((row) => (row.isSeparator ? "|" : row.text));

const MANAGE_ROW = { icon: "btn-gear", tone: "link" };

describe("useComposerSourceLists", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sourcesManager = null;
    state = {
      selectedKnowledgeFolders: [],
      deselectKnowledgeFolder,
    };
  });

  describe("Knowledge bases", () => {
    const wiki = { id: "7", name: "Wiki" };

    it("offers only Manage knowledge bases while no base is connected", () => {
      const { composerKnowledge } = lists();
      expect(texts(composerKnowledge)).toEqual(["Manage knowledge bases..."]);
      expect(composerKnowledge[0]).toMatchObject(MANAGE_ROW);
      composerKnowledge[0].onClick?.();
      expect(onPickKnowledgeRooms).toHaveBeenCalledTimes(1);
    });

    it("lists the connected bases of the portal as flat rows, Manage right under them", () => {
      state.selectedKnowledgeFolders = [
        { cloud: CONTEXT_ROOM_CLOUD, room: wiki },
        { cloud: "elsewhere", room: { id: "3", name: "Foreign" } },
      ];
      const { composerKnowledge } = lists();
      // No separator before the Manage row.
      expect(texts(composerKnowledge)).toEqual([
        "Wiki",
        "Manage knowledge bases...",
      ]);
      const [row] = composerKnowledge;
      expect(row.items).toBeUndefined();
      // Only connected bases are listed, so a tick would say nothing.
      expect(row.checked).toBeUndefined();
      row.onClick?.();
      expect(onOpenContextRoom).toHaveBeenCalledWith(CONTEXT_ROOM_CLOUD, wiki);
    });

    it("removes a base from its row, without running the row", () => {
      state.selectedKnowledgeFolders = [
        { cloud: CONTEXT_ROOM_CLOUD, room: wiki },
      ];
      const [row] = lists().composerKnowledge;
      expect(row.trailingAction).toMatchObject({
        icon: "btn-remove",
        label: "Remove Wiki",
      });
      row.trailingAction?.onClick();
      expect(deselectKnowledgeFolder).toHaveBeenCalledWith(
        CONTEXT_ROOM_CLOUD,
        "7",
      );
      expect(onOpenContextRoom).not.toHaveBeenCalled();
    });

    it("has no Knowledge bases entry while knowledge search is off and none is connected", () => {
      expect(lists(true).composerKnowledge).toEqual([]);
    });

    it("keeps the bases connected earlier, removable, and nothing to add one while knowledge search is off", () => {
      state.selectedKnowledgeFolders = [
        { cloud: CONTEXT_ROOM_CLOUD, room: wiki },
      ];
      const { composerKnowledge } = lists(true);
      expect(texts(composerKnowledge)).toEqual(["Wiki"]);
      expect(composerKnowledge[0].trailingAction?.label).toBe("Remove Wiki");
      expect(onPickKnowledgeRooms).not.toHaveBeenCalled();
    });
  });

  describe("inside an agent", () => {
    const room = {
      cloud: CONTEXT_ROOM_CLOUD,
      room: { id: "12", name: "Legal" },
    };

    it("opens the agent's knowledge base selector from Manage knowledge bases, not the chat's own", () => {
      const onManage = vi.fn();
      sourcesManager = { onManage };
      state.selectedKnowledgeFolders = [room];
      const { composerKnowledge } = lists();
      composerKnowledge.at(-1)?.onClick?.();
      expect(onManage).toHaveBeenCalledTimes(1);
      expect(onManage).toHaveBeenCalledWith("knowledge");
      expect(onPickKnowledgeRooms).not.toHaveBeenCalled();
    });

    it("unlinks a knowledge base from the agent by the bin of its row, not from the chat alone", () => {
      const onKnowledgeRoomRemove = vi.fn();
      sourcesManager = { onManage: vi.fn(), onKnowledgeRoomRemove };
      state.selectedKnowledgeFolders = [room];
      const action = lists().composerKnowledge[0].trailingAction;
      expect(action?.label).toBe(`Remove ${room.room.name}`);
      action?.onClick();
      expect(onKnowledgeRoomRemove).toHaveBeenCalledWith(room.room.id);
      expect(deselectKnowledgeFolder).not.toHaveBeenCalled();
    });

    it("gives no remove control on a knowledge base to a user who cannot change the agent", () => {
      sourcesManager = { onManage: null };
      state.selectedKnowledgeFolders = [room];
      expect(lists().composerKnowledge[0].trailingAction).toBeUndefined();
    });

    it("only lists the bases for a member who cannot change the agent", () => {
      sourcesManager = { onManage: null };
      state.selectedKnowledgeFolders = [room];
      expect(texts(lists().composerKnowledge)).toEqual(["Legal"]);
      state.selectedKnowledgeFolders = [];
      expect(lists().composerKnowledge).toEqual([]);
    });

    it("offers no Manage knowledge bases while knowledge search is off", () => {
      sourcesManager = { onManage: vi.fn() };
      state.selectedKnowledgeFolders = [room];
      expect(texts(lists(true).composerKnowledge)).toEqual(["Legal"]);
    });
  });
});
