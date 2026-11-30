"use client";

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";

import {
  ContextFolderProvider,
  createSyncedContextFolders,
  type ContextFolder,
} from "./index";

type Room = { id: string; name: string; kind?: string };
type Source = { cloud: string; room: Room };

const CLOUD = "docspace";
const LIMIT = 20;

/** A store as zustand makes one: listeners hear the state and the one before. */
const createStore = <T extends object>(initial: T) => {
  let state = initial;
  const listeners = new Set<(state: T, previous: T) => void>();
  return {
    getState: () => state,
    setState: (patch: Partial<T>) => {
      const previous = state;
      state = { ...state, ...patch };
      listeners.forEach((listener) => listener(state, previous));
    },
    subscribe: (listener: (state: T, previous: T) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
};

/** The data sources of the chat library's clouds store, with its limit. */
const createClouds = () => {
  const store = createStore({
    selectedFolderContexts: [] as Source[],
    addFolderContext: (cloud: string, room: Room) => {
      const list = store.getState().selectedFolderContexts;
      const at = list.findIndex(
        (item) => item.cloud === cloud && item.room.id === room.id,
      );
      if (at === -1 && list.length >= LIMIT) return;
      store.setState({
        selectedFolderContexts:
          at === -1
            ? [...list, { cloud, room }]
            : list.map((item, index) =>
                index === at ? { cloud, room } : item,
              ),
      });
    },
    deselectFolderContext: (cloud: string, id: string) =>
      store.setState({
        selectedFolderContexts: store
          .getState()
          .selectedFolderContexts.filter(
            (item) => !(item.cloud === cloud && item.room.id === id),
          ),
      }),
  });
  return store;
};

const stores = vi.hoisted(() => ({
  useCloudsStore: null as unknown,
  useThreadsStore: null as unknown,
}));

vi.mock("@onlyoffice/ai-chat", () => ({
  useStores: () => stores,
}));

import ContextFolderSync from "./ContextFolderSync";

let clouds: ReturnType<typeof createClouds>;
let threads: ReturnType<
  typeof createStore<{ _draftEpoch: number; threadId: string }>
>;

const room = (id: string, name = `Room ${id}`): ContextFolder => ({
  id,
  name,
  kind: "room",
});
const folder = (id: string): ContextFolder => ({
  id,
  name: `Folder ${id}`,
  kind: "folder",
});
const picked = (id: string): Source => ({
  cloud: CLOUD,
  room: { id, name: `Picked ${id}`, kind: "folder" },
});

const ids = () =>
  clouds.getState().selectedFolderContexts.map((item) => item.room.id);

/** Lets the look put off after a move run. */
const flush = () => act(async () => {});

/** The provider with the chat pane open (the sync mounted) or closed. */
const tree = (place: ContextFolder | null, isOpen = true) => (
  <ContextFolderProvider folder={place}>
    {isOpen ? <ContextFolderSync /> : null}
  </ContextFolderProvider>
);

beforeEach(() => {
  clouds = createClouds();
  threads = createStore({ _draftEpoch: 0, threadId: "" });
  stores.useCloudsStore = clouds;
  stores.useThreadsStore = threads;
});

describe("ContextFolderSync", () => {
  it("connects the room the chat opens in, as a room with its name", () => {
    render(tree(room("7", "Sales")));

    expect(clouds.getState().selectedFolderContexts).toEqual([
      { cloud: CLOUD, room: { id: "7", name: "Sales", kind: "room" } },
    ]);
  });

  it("connects nothing while the chat is closed, and the place once it opens", () => {
    const view = render(tree(room("7"), false));
    expect(ids()).toEqual([]);

    view.rerender(tree(room("7")));
    expect(ids()).toEqual(["7"]);
  });

  it("follows the user: the place before is taken away, the picked sources stay", () => {
    clouds.setState({ selectedFolderContexts: [picked("3")] });
    const view = render(tree(room("7")));
    expect(ids()).toEqual(["3", "7"]);

    view.rerender(tree(folder("9")));
    expect(ids()).toEqual(["3", "9"]);
  });

  it("takes the place away where the chat has no location", () => {
    clouds.setState({ selectedFolderContexts: [picked("3")] });
    const view = render(tree(room("7")));

    view.rerender(tree(null));

    expect(ids()).toEqual(["3"]);
  });

  it("takes the place before away when the chat, closed on the way, opens in another place", () => {
    const view = render(tree(room("7")));

    view.rerender(tree(room("7"), false));
    view.rerender(tree(room("9"), false));
    // Nothing moves with the chat closed.
    expect(ids()).toEqual(["7"]);

    view.rerender(tree(room("9")));
    expect(ids()).toEqual(["9"]);
  });

  it("takes over a new name of the place", () => {
    const view = render(tree(room("7", "Sales")));

    view.rerender(tree(room("7", "Sales 2026")));

    expect(clouds.getState().selectedFolderContexts).toEqual([
      { cloud: CLOUD, room: { id: "7", name: "Sales 2026", kind: "room" } },
    ]);
  });

  it("writes nothing when the place is connected as it is", () => {
    const view = render(tree(room("7")));
    const list = clouds.getState().selectedFolderContexts;

    // A new object of the same place, then the chat closed and opened again.
    view.rerender(tree(room("7")));
    view.rerender(tree(room("7"), false));
    view.rerender(tree(room("7")));

    expect(clouds.getState().selectedFolderContexts).toBe(list);
  });

  it("leaves a source the user removed removed while the chat stays in the place and the conversation", async () => {
    render(tree(room("7")));

    act(() => clouds.getState().deselectFolderContext(CLOUD, "7"));
    await flush();

    expect(ids()).toEqual([]);
  });

  it("connects the place again in another conversation, after its sources replaced the list", async () => {
    render(tree(room("7")));

    // The library puts the conversation's sources back as it moves to it.
    act(() => {
      clouds.setState({ selectedFolderContexts: [picked("3")] });
      threads.setState({ _draftEpoch: 1, threadId: "t2" });
    });
    await flush();

    expect(ids()).toEqual(["3", "7"]);
  });

  it("connects the place in a fresh conversation whose preset cleared the data sources after starting it", async () => {
    render(tree(room("7")));

    act(() => {
      threads.setState({ _draftEpoch: 1 });
      // Not before the move is over: the clear comes after it.
      expect(ids()).toEqual(["7"]);
      clouds.setState({ selectedFolderContexts: [] });
    });
    await flush();

    expect(ids()).toEqual(["7"]);
  });

  it("connects nothing when a new chat gets its id with its first round", async () => {
    render(tree(room("7")));
    act(() => clouds.getState().deselectFolderContext(CLOUD, "7"));

    act(() => threads.setState({ threadId: "t1" }));
    await flush();

    expect(ids()).toEqual([]);
  });

  it("takes for its own the place a conversation brought back, and takes it away on leaving", () => {
    clouds.setState({
      selectedFolderContexts: [
        { cloud: CLOUD, room: { id: "7", name: "Room 7", kind: "room" } },
      ],
    });
    const view = render(tree(room("7")));

    view.rerender(tree(room("9")));

    expect(ids()).toEqual(["9"]);
  });

  it("takes away the place a conversation was left in when it is opened again in another place", async () => {
    // Conversation t1, left in room 7.
    threads.setState({ threadId: "t1" });
    const view = render(tree(room("7")));

    // A new chat, which starts with the sources connected, moves to room 9
    // and gets its id.
    act(() => threads.setState({ _draftEpoch: 1, threadId: "" }));
    await flush();
    view.rerender(tree(room("9")));
    act(() => threads.setState({ threadId: "t2" }));
    expect(ids()).toEqual(["9"]);

    // The library puts t1's sources back: the room it was left in.
    act(() => {
      clouds.setState({
        selectedFolderContexts: [
          picked("3"),
          { cloud: CLOUD, room: { id: "7", name: "Room 7", kind: "room" } },
        ],
      });
      threads.setState({ _draftEpoch: 2, threadId: "t1" });
    });
    await flush();

    expect(ids()).toEqual(["3", "9"]);
  });

  it("remembers the place it connected for a conversation over a page reload", () => {
    const saved = new Map<string, string>();
    const storage = {
      get: (key: string) => saved.get(key) ?? null,
      set: (key: string, value: string) => void saved.set(key, value),
    };
    threads.setState({ threadId: "t1" });
    const first = render(
      <ContextFolderProvider folder={room("7")} storage={storage} scope="u1">
        <ContextFolderSync />
      </ContextFolderProvider>,
    );
    first.unmount();

    // The page is loaded again in room 9; t1 comes back with room 7.
    render(
      <ContextFolderProvider folder={room("9")} storage={storage} scope="u1">
        <ContextFolderSync />
      </ContextFolderProvider>,
    );

    expect(ids()).toEqual(["9"]);
  });

  it("hands the place of a new chat over to the conversation it becomes, with the chat closed too", () => {
    const view = render(tree(room("7")));
    view.rerender(tree(room("7"), false));
    act(() => threads.setState({ threadId: "t1" }));

    view.rerender(tree(room("9")));

    expect(ids()).toEqual(["9"]);
  });

  it("connects nothing to a full list and takes nothing of it away on leaving", () => {
    const full = Array.from({ length: LIMIT }, (_, index) =>
      picked(String(100 + index)),
    );
    clouds.setState({ selectedFolderContexts: full });
    const view = render(tree(room("7")));

    view.rerender(tree(room("9")));

    expect(ids()).toEqual(full.map((item) => item.room.id));
  });

  it("stops following the conversations once the chat is closed", async () => {
    const view = render(tree(room("7")));
    view.rerender(tree(room("7"), false));

    act(() => {
      clouds.setState({ selectedFolderContexts: [] });
      threads.setState({ _draftEpoch: 1 });
    });
    await flush();

    expect(ids()).toEqual([]);
  });
});

describe("createSyncedContextFolders", () => {
  it("keeps the record of a conversation in use when the oldest ones are dropped", () => {
    const saved = new Map<string, string>();
    const storage = {
      get: (key: string) => saved.get(key) ?? null,
      set: (key: string, value: string) => void saved.set(key, value),
    };
    const synced = createSyncedContextFolders(storage);
    for (let i = 0; i < 200; i += 1) synced.set(`t${i}`, "7");

    // The first conversation is opened again in the same place, then one
    // more conversation takes the list past its limit.
    synced.set("t0", "7");
    synced.set("t200", "7");

    const reloaded = createSyncedContextFolders(storage);
    expect(reloaded.get("t0")).toBe("7");
    expect(reloaded.get("t1")).toBeNull();
  });
});
