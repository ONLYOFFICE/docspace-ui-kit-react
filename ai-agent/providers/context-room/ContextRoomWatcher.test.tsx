"use client";

import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render } from "@testing-library/react";

import { ContextRoomProvider } from "./index";

type Selected = null | { cloud: string; room: { id: string; name: string } };

// vi.mock factories are hoisted above every import, so the state they close
// over has to be hoisted with them.
const {
  clouds,
  useCloudsStore,
  getRoomSkillsFolder,
  hasRoomSkills,
  subscribers,
  listeners,
  socket,
} = vi.hoisted(() => {
  const clouds = {
    selectedContextFolders: [] as NonNullable<Selected>[],
    contextFolders: [] as {
      cloud: string;
      rooms: { id: string; name: string }[];
    }[],
    roomSkills: [] as { id: string; cloud: string; roomId: string }[],
    selectContextFolder: vi.fn(),
    deselectContextFolder: vi.fn(),
    fetchRoomSkills: vi.fn(async () => {}),
    fetchContextFolders: vi.fn(async () => {}),
  };
  const useCloudsStore = Object.assign(
    (selector: (s: typeof clouds) => unknown) => selector(clouds),
    { getState: () => clouds },
  );
  const getRoomSkillsFolder = vi.fn();
  const hasRoomSkills = vi.fn();
  const subscribers = new Set<string>();
  const listeners = new Set<(opt?: unknown) => void>();
  const socket = {
    socketSubscribers: subscribers,
    emit: vi.fn((command: string, data: { roomParts: string[] }) => {
      for (const part of data.roomParts) {
        if (command === "subscribe") subscribers.add(part);
        else subscribers.delete(part);
      }
    }),
    on: vi.fn((_event: string, cb: (opt?: unknown) => void) => {
      listeners.add(cb);
    }),
    off: vi.fn((_event: string, cb: (opt?: unknown) => void) => {
      listeners.delete(cb);
    }),
  };
  return {
    clouds,
    useCloudsStore,
    getRoomSkillsFolder,
    hasRoomSkills,
    subscribers,
    listeners,
    socket,
  };
});

vi.mock("@onlyoffice/ai-chat", () => ({
  useStores: () => ({ useCloudsStore }),
}));

vi.mock("../../../providers/api", () => ({
  useApi: () => ({ aiApi: { getRoomSkillsFolder, hasRoomSkills } }),
}));

vi.mock("../../../utils/socket", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../utils/socket")>();
  return { ...actual, default: socket };
});

import ContextRoomWatcher from "./ContextRoomWatcher";
import { CONTEXT_ROOM_CLOUD } from "./ContextRoomSync";

const flush = () => act(async () => {});

const emitEvent = (opt: {
  cmd: "create" | "update" | "delete";
  type: "file" | "folder";
  id: number | string;
  data?: Record<string, unknown>;
}) =>
  act(() => {
    for (const cb of listeners) {
      cb({ ...opt, data: opt.data ? JSON.stringify(opt.data) : undefined });
    }
  });

const renderWatcher = (room: { id: string; name: string } | null) =>
  render(
    <ContextRoomProvider rooms={room ? [room] : null}>
      <ContextRoomWatcher />
    </ContextRoomProvider>,
  );

const sales = { id: "12", name: "Sales" };
// An Instructions room is its own skills folder.
const skillsFolder = {
  id: "12",
  roomId: "12",
  roomsRootId: "7",
};

describe("ContextRoomWatcher", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    clouds.selectedContextFolders = [];
    clouds.contextFolders = [];
    clouds.roomSkills = [{ id: "s1", cloud: CONTEXT_ROOM_CLOUD, roomId: "12" }];
    subscribers.clear();
    listeners.clear();
    getRoomSkillsFolder.mockResolvedValue(skillsFolder);
    hasRoomSkills.mockResolvedValue(false);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("with the current room connected", () => {
    beforeEach(() => {
      clouds.selectedContextFolders = [
        { cloud: CONTEXT_ROOM_CLOUD, room: sales },
      ];
      hasRoomSkills.mockResolvedValue(true);
    });

    it("listens to the rooms root and the room", async () => {
      renderWatcher(sales);
      await flush();

      expect(getRoomSkillsFolder).toHaveBeenCalledWith("12");
      expect(socket.emit).toHaveBeenCalledWith("subscribe", {
        roomParts: ["DIR-7", "DIR-12"],
        individual: true,
      });
      expect(socket.on).toHaveBeenCalledTimes(1);
    });

    it("re-reads the skills once for a burst of file changes in the room", async () => {
      renderWatcher(sales);
      await flush();

      emitEvent({
        cmd: "create",
        type: "file",
        id: 1,
        data: { folderId: 12, title: "a.md" },
      });
      emitEvent({
        cmd: "update",
        type: "file",
        id: 1,
        data: { folderId: 12, title: "a.md" },
      });
      emitEvent({
        cmd: "delete",
        type: "file",
        id: 2,
        data: { folderId: 12 },
      });
      expect(clouds.fetchRoomSkills).not.toHaveBeenCalled();
      await act(async () => {
        vi.advanceTimersByTime(300);
      });
      expect(clouds.fetchRoomSkills).toHaveBeenCalledTimes(1);
      // The picker lists only rooms with a skill file, so it is re-read too.
      expect(clouds.fetchContextFolders).toHaveBeenCalledTimes(1);
      expect(clouds.deselectContextFolder).not.toHaveBeenCalled();
    });

    it("disconnects when the last skill file is gone, that room alone", async () => {
      // Two rooms connected; only the room losing its skill is let go.
      const legal = { id: "30", name: "Legal" };
      clouds.selectedContextFolders = [
        { cloud: CONTEXT_ROOM_CLOUD, room: sales },
        { cloud: CONTEXT_ROOM_CLOUD, room: legal },
      ];
      clouds.roomSkills = [
        { id: "s1", cloud: CONTEXT_ROOM_CLOUD, roomId: "12" },
        { id: "l1", cloud: CONTEXT_ROOM_CLOUD, roomId: "30" },
      ];
      getRoomSkillsFolder.mockImplementation(async (roomId: string) => ({
        id: roomId,
        roomId,
        roomsRootId: "7",
      }));
      renderWatcher(sales);
      await flush();

      hasRoomSkills.mockClear();
      hasRoomSkills.mockResolvedValue(false);
      clouds.fetchRoomSkills.mockImplementationOnce(async () => {
        clouds.roomSkills = [
          { id: "l1", cloud: CONTEXT_ROOM_CLOUD, roomId: "30" },
        ];
      });
      emitEvent({
        cmd: "delete",
        type: "file",
        id: 1,
        data: { folderId: 12 },
      });
      await act(async () => {
        vi.advanceTimersByTime(300);
      });
      expect(hasRoomSkills).toHaveBeenCalledTimes(1);
      expect(hasRoomSkills).toHaveBeenCalledWith("12");
      expect(clouds.deselectContextFolder).toHaveBeenCalledTimes(1);
      expect(clouds.deselectContextFolder).toHaveBeenCalledWith(
        CONTEXT_ROOM_CLOUD,
        "12",
      );
    });

    // The store lists no skill for a room whose read failed, exactly as for
    // a room that holds none: the room is asked itself before it is let go.
    it.each([
      ["the room's catalogue still lists a skill", async () => true],
      [
        "the check fails",
        async () => {
          throw Object.assign(new Error("503"), { status: 503 });
        },
      ],
    ])(
      "keeps a room the store lists no skill for when %s",
      async (_name, answer) => {
        clouds.selectedContextFolders = [
          { cloud: CONTEXT_ROOM_CLOUD, room: sales },
        ];
        renderWatcher(sales);
        await flush();

        hasRoomSkills.mockImplementation(answer);
        clouds.fetchRoomSkills.mockImplementationOnce(async () => {
          clouds.roomSkills = [];
        });
        emitEvent({
          cmd: "update",
          type: "file",
          id: 1,
          data: { folderId: 12 },
        });
        await act(async () => {
          vi.advanceTimersByTime(300);
        });

        expect(hasRoomSkills).toHaveBeenCalledWith("12");
        expect(clouds.deselectContextFolder).not.toHaveBeenCalled();
      },
    );

    it("disconnects a room the user can no longer read", async () => {
      clouds.selectedContextFolders = [
        { cloud: CONTEXT_ROOM_CLOUD, room: sales },
      ];
      renderWatcher(sales);
      await flush();

      hasRoomSkills.mockRejectedValue(
        Object.assign(new Error("403"), { status: 403 }),
      );
      clouds.fetchRoomSkills.mockImplementationOnce(async () => {
        clouds.roomSkills = [];
      });
      emitEvent({ cmd: "update", type: "file", id: 1, data: { folderId: 12 } });
      await act(async () => {
        vi.advanceTimersByTime(300);
      });

      expect(clouds.deselectContextFolder).toHaveBeenCalledWith(
        CONTEXT_ROOM_CLOUD,
        "12",
      );
    });

    it("ignores files in the room's subfolders", async () => {
      renderWatcher(sales);
      await flush();

      emitEvent({
        cmd: "create",
        type: "file",
        id: 3,
        data: { folderId: 40, title: "plan.md" },
      });
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(clouds.fetchRoomSkills).not.toHaveBeenCalled();
    });

    it("takes over the room's new name", async () => {
      renderWatcher(sales);
      await flush();

      emitEvent({
        cmd: "update",
        type: "folder",
        id: 12,
        data: { id: 12, title: "Sales EMEA" },
      });
      expect(clouds.selectContextFolder).toHaveBeenCalledWith(
        CONTEXT_ROOM_CLOUD,
        {
          id: "12",
          name: "Sales EMEA",
        },
      );
    });

    it("disconnects when the room is removed or leaves the user", async () => {
      renderWatcher(sales);
      await flush();

      emitEvent({ cmd: "delete", type: "folder", id: 12 });
      expect(clouds.deselectContextFolder).toHaveBeenCalledWith(
        CONTEXT_ROOM_CLOUD,
        "12",
      );
    });

    it("disconnects at once when the room is no skills room any more", async () => {
      getRoomSkillsFolder.mockResolvedValue(null);
      renderWatcher(sales);
      await flush();

      expect(clouds.deselectContextFolder).toHaveBeenCalledWith(
        CONTEXT_ROOM_CLOUD,
        "12",
      );
      expect(socket.emit).not.toHaveBeenCalled();
    });

    it("disconnects at once when the room holds no skill any more", async () => {
      hasRoomSkills.mockResolvedValue(false);
      renderWatcher(sales);
      await flush();

      expect(clouds.deselectContextFolder).toHaveBeenCalledWith(
        CONTEXT_ROOM_CLOUD,
        "12",
      );
    });

    it.each([
      ["lookup", 401],
      ["lookup", 403],
      ["catalogue", 401],
      ["catalogue", 403],
    ] as const)(
      "disconnects when the %s answers %s: the room is gone for this user",
      async (which, status) => {
        (which === "lookup"
          ? getRoomSkillsFolder
          : hasRoomSkills
        ).mockRejectedValue(
          Object.assign(new Error(String(status)), { status }),
        );
        renderWatcher(sales);
        await flush();

        expect(clouds.deselectContextFolder).toHaveBeenCalledWith(
          CONTEXT_ROOM_CLOUD,
          "12",
        );
        expect(socket.emit).not.toHaveBeenCalled();
      },
    );

    it.each(["lookup", "catalogue"])(
      "keeps the connection when the %s fails",
      async (which) => {
        (which === "lookup"
          ? getRoomSkillsFolder
          : hasRoomSkills
        ).mockRejectedValue(Object.assign(new Error("503"), { status: 503 }));
        renderWatcher(sales);
        await flush();

        expect(clouds.deselectContextFolder).not.toHaveBeenCalled();
        expect(socket.emit).not.toHaveBeenCalled();
      },
    );

    it("leaves the file list's own subscription alone", async () => {
      subscribers.add("DIR-12"); // the file list shows the room
      const view = renderWatcher(sales);
      await flush();

      expect(socket.emit).toHaveBeenCalledWith("subscribe", {
        roomParts: ["DIR-7"],
        individual: true,
      });
      view.unmount();
      expect(socket.emit).toHaveBeenLastCalledWith("unsubscribe", {
        roomParts: ["DIR-7"],
        individual: true,
      });
      expect(subscribers.has("DIR-12")).toBe(true);
    });
  });

  describe("with the current room not connected", () => {
    const tick = () =>
      act(async () => {
        vi.advanceTimersByTime(300);
      });

    it("watches the room", async () => {
      renderWatcher(sales);
      await flush();

      expect(hasRoomSkills).toHaveBeenCalledWith("12");
      // The socket ids are not needed to watch it.
      expect(getRoomSkillsFolder).not.toHaveBeenCalled();
      expect(socket.emit).toHaveBeenCalledTimes(1);
      expect(socket.emit).toHaveBeenCalledWith("subscribe", {
        roomParts: ["DIR-12"],
        individual: true,
      });
    });

    it("connects the room when its catalogue lists the first skill", async () => {
      renderWatcher(sales);
      await flush();
      hasRoomSkills.mockClear();

      emitEvent({
        cmd: "create",
        type: "file",
        id: 1,
        data: { folderId: 12, title: "notes.txt", fileExst: ".txt" },
      });
      await tick();
      expect(hasRoomSkills).not.toHaveBeenCalled();
      expect(clouds.selectContextFolder).not.toHaveBeenCalled();

      hasRoomSkills.mockResolvedValue(true);
      emitEvent({
        cmd: "create",
        type: "file",
        id: 2,
        data: { folderId: 12, title: "pdf.md", fileExst: ".md" },
      });
      emitEvent({
        cmd: "update",
        type: "file",
        id: 2,
        data: { folderId: 12, title: "pdf.md", fileExst: ".md" },
      });
      expect(clouds.selectContextFolder).not.toHaveBeenCalled();
      await tick();
      // A burst of events asks the catalogue once.
      expect(hasRoomSkills).toHaveBeenCalledTimes(1);
      expect(hasRoomSkills).toHaveBeenCalledWith("12");
      expect(clouds.selectContextFolder).toHaveBeenCalledTimes(1);
      expect(clouds.selectContextFolder).toHaveBeenCalledWith(
        CONTEXT_ROOM_CLOUD,
        sales,
      );
      // The picker gains the room: its list is re-read.
      expect(clouds.fetchContextFolders).toHaveBeenCalledTimes(1);
    });

    it.each([
      ["lists no skill", async () => false],
      [
        "check fails",
        async () => {
          throw Object.assign(new Error("503"), { status: 503 });
        },
      ],
    ])(
      "keeps watching when a Markdown file lands but the catalogue %s",
      async (_name, answer) => {
        renderWatcher(sales);
        await flush();

        hasRoomSkills.mockImplementation(answer);
        emitEvent({
          cmd: "create",
          type: "file",
          id: 1,
          data: { folderId: 12, title: "README.md", fileExst: ".md" },
        });
        await tick();
        expect(clouds.selectContextFolder).not.toHaveBeenCalled();

        // A later valid skill still connects the room.
        hasRoomSkills.mockResolvedValue(true);
        emitEvent({
          cmd: "create",
          type: "file",
          id: 2,
          data: { folderId: 12, title: "skill.md", fileExst: ".md" },
        });
        await tick();
        expect(clouds.selectContextFolder).toHaveBeenCalledWith(
          CONTEXT_ROOM_CLOUD,
          sales,
        );
      },
    );

    it("does not connect a room that is no skills room", async () => {
      // The catalogue of a room that is no Instructions room answers 404:
      // no skill.
      renderWatcher(sales);
      await flush();

      emitEvent({
        cmd: "create",
        type: "file",
        id: 3,
        data: { folderId: 12, title: "skill.md" },
      });
      await tick();
      expect(clouds.selectContextFolder).not.toHaveBeenCalled();
    });
  });

  it("leaves a room the user picked alone when the current room gains a skill", async () => {
    const legal = { id: "30", name: "Legal" };
    clouds.selectedContextFolders = [
      { cloud: CONTEXT_ROOM_CLOUD, room: legal },
    ];
    getRoomSkillsFolder.mockImplementation(async (roomId: string) =>
      roomId === "30"
        ? { id: "30", roomId: "30", roomsRootId: "7" }
        : skillsFolder,
    );
    hasRoomSkills.mockImplementation(async (roomId: string) => roomId === "30");
    renderWatcher(sales);
    await flush();

    expect(getRoomSkillsFolder).not.toHaveBeenCalledWith("12");
    expect(hasRoomSkills).not.toHaveBeenCalledWith("12");
    emitEvent({
      cmd: "create",
      type: "file",
      id: 4,
      data: { folderId: 12, title: "skill.md" },
    });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(clouds.selectContextFolder).not.toHaveBeenCalled();
    expect(clouds.deselectContextFolder).not.toHaveBeenCalled();
  });

  it("leaves a room the user let go alone when another skill lands there", async () => {
    // Nothing connected, the room already holds skills: a Disconnect.
    hasRoomSkills.mockResolvedValue(true);
    renderWatcher(sales);
    await flush();

    expect(socket.emit).toHaveBeenCalledTimes(1);
    expect(socket.emit).toHaveBeenCalledWith("subscribe", {
      roomParts: ["DIR-12"],
      individual: true,
    });
    emitEvent({
      cmd: "create",
      type: "file",
      id: 5,
      data: { folderId: 12, title: "more.md" },
    });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(clouds.selectContextFolder).not.toHaveBeenCalled();
  });

  it("ignores folders appearing in the current room", async () => {
    renderWatcher(sales);
    await flush();

    emitEvent({
      cmd: "create",
      type: "folder",
      id: 502,
      data: { id: 502, title: "Reports", parentId: 12 },
    });
    expect(clouds.selectContextFolder).not.toHaveBeenCalled();
  });

  describe("with rooms offered by the picker", () => {
    const legal = { id: "77", name: "Legal" };
    const hr = { id: "78", name: "HR" };

    beforeEach(() => {
      clouds.contextFolders = [
        { cloud: CONTEXT_ROOM_CLOUD, rooms: [legal, hr] },
        { cloud: "elsewhere", rooms: [{ id: "77", name: "Not ours" }] },
      ];
      getRoomSkillsFolder.mockImplementation(async (roomId: string) =>
        roomId === "77"
          ? { id: "77", roomId: "77", roomsRootId: "7" }
          : { id: "78", roomId: "78", roomsRootId: "7" },
      );
    });

    const tick = () =>
      act(async () => {
        vi.advanceTimersByTime(300);
      });

    it("listens to each offered room and the rooms root", async () => {
      renderWatcher(null);
      await flush();

      expect(getRoomSkillsFolder).toHaveBeenCalledWith("77");
      expect(getRoomSkillsFolder).toHaveBeenCalledWith("78");
      expect(subscribers).toEqual(new Set(["DIR-77", "DIR-78", "DIR-7"]));
      // The socket ids alone are needed: the catalogue is not asked.
      expect(hasRoomSkills).not.toHaveBeenCalled();
    });

    it("re-reads the list when an offered room is renamed or removed", async () => {
      renderWatcher(null);
      await flush();

      emitEvent({
        cmd: "update",
        type: "folder",
        id: 77,
        data: { id: 77, title: "Legal EMEA" },
      });
      emitEvent({ cmd: "delete", type: "folder", id: 78 });
      expect(clouds.fetchContextFolders).not.toHaveBeenCalled();
      await tick();
      // Two events inside the window, one re-read.
      expect(clouds.fetchContextFolders).toHaveBeenCalledTimes(1);
    });

    it("re-reads the list when an offered room's skill file goes", async () => {
      renderWatcher(null);
      await flush();

      emitEvent({
        cmd: "delete",
        type: "file",
        id: 5,
        data: { folderId: 78, title: "skill.md" },
      });
      await tick();
      expect(clouds.fetchContextFolders).toHaveBeenCalledTimes(1);
    });

    it("ignores events for rooms the picker does not offer", async () => {
      renderWatcher(null);
      await flush();

      emitEvent({ cmd: "delete", type: "folder", id: 99 });
      emitEvent({
        cmd: "create",
        type: "file",
        id: 6,
        data: { folderId: 990, title: "x.md" },
      });
      emitEvent({
        cmd: "create",
        type: "folder",
        id: 991,
        data: { id: 991, title: "Reports", parentId: 77 },
      });
      await tick();
      expect(clouds.fetchContextFolders).not.toHaveBeenCalled();
    });

    it("lets its parts go when the list changes", async () => {
      const view = renderWatcher(null);
      await flush();
      expect(subscribers.has("DIR-78")).toBe(true);

      clouds.contextFolders = [{ cloud: CONTEXT_ROOM_CLOUD, rooms: [legal] }];
      view.rerender(
        <ContextRoomProvider rooms={null}>
          <ContextRoomWatcher />
        </ContextRoomProvider>,
      );
      await flush();
      expect(subscribers.has("DIR-78")).toBe(false);
      expect(subscribers.has("DIR-77")).toBe(true);
    });
  });

  it("does nothing outside rooms with nothing connected", async () => {
    renderWatcher(null);
    await flush();

    expect(socket.on).not.toHaveBeenCalled();
    expect(socket.emit).not.toHaveBeenCalled();
  });

  it("stops listening and lets its parts go on unmount", async () => {
    clouds.selectedContextFolders = [
      { cloud: CONTEXT_ROOM_CLOUD, room: sales },
    ];
    const view = renderWatcher(sales);
    await flush();

    view.unmount();
    expect(socket.off).toHaveBeenCalledTimes(1);
    expect(listeners.size).toBe(0);
    expect(subscribers.size).toBe(0);
  });
});
