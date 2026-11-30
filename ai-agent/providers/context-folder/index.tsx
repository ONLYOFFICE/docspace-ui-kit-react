"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";

import { useStores } from "@onlyoffice/ai-chat";

/**
 * The place the chat is open in, as the host names it: the room or folder
 * its rounds are sent with (`contextEntityId`). `ContextFolderSync` keeps it
 * among the chat's data sources while the chat is open.
 */
export type ContextFolder = {
  id: string;
  name: string;
  /** A room or a folder, which the composer draws; a folder when left out. */
  kind?: "room" | "folder";
};

const ContextFolderContext = createContext<ContextFolder | null>(null);

/** The place the host says the chat is in; `null` where it has none. */
export const useContextFolder = () => useContext(ContextFolderContext);

/** The key/value store the sync's records are kept in between page loads. */
export type ContextFolderStorage = {
  get(key: string): string | null;
  set(key: string, value: string): void;
};

/**
 * The data source `ContextFolderSync` connected, by id, for every
 * conversation (`""` is a new chat not yet sent). A conversation keeps its
 * data sources between page loads, the connected place among them, so which
 * of them is the sync's own is kept as long and for each conversation apart:
 * a place remembered for one conversation would leave the place of another
 * among its sources for good.
 */
export type SyncedContextFolders = {
  get(threadId: string): string | null;
  set(threadId: string, folderId: string | null): void;
  /** A new chat got its id: its record becomes the conversation's. */
  move(from: string, to: string): void;
};

const STORAGE_KEY = "ai-chat.context-folder";
/** Conversations remembered; the oldest records are dropped past it. */
const RECORDS_LIMIT = 200;

/**
 * The records in memory, read from the storage once and written to it on
 * every change. A storage that fails, or none (SSR, tests), leaves them in
 * memory for the page's life.
 */
export const createSyncedContextFolders = (
  storage?: ContextFolderStorage,
  scope?: string,
): SyncedContextFolders => {
  const key = scope ? `${STORAGE_KEY}.${scope}` : STORAGE_KEY;
  let records: Map<string, string> | null = null;

  const read = () => {
    if (records) return records;
    records = new Map();
    try {
      const parsed: unknown = JSON.parse(storage?.get(key) ?? "null");
      if (Array.isArray(parsed)) {
        parsed.forEach((entry) => {
          if (!Array.isArray(entry)) return;
          const [threadId, folderId] = entry as unknown[];
          if (typeof threadId === "string" && typeof folderId === "string")
            records!.set(threadId, folderId);
        });
      }
    } catch {
      // No records then: the places connected before are left as picked.
    }
    return records;
  };

  const write = () => {
    const list = [...read()];
    const kept = list.slice(Math.max(0, list.length - RECORDS_LIMIT));
    if (kept.length !== list.length) records = new Map(kept);
    try {
      storage?.set(key, JSON.stringify(kept));
    } catch {
      // Kept in memory.
    }
  };

  const set = (threadId: string, folderId: string | null) => {
    const map = read();
    const isUnchanged = (map.get(threadId) ?? null) === folderId;
    // Deleted first, so the record touched last is the newest - one set to
    // the place it has already included, or a conversation in use would be
    // dropped as the oldest. Only the storage is left alone then.
    map.delete(threadId);
    if (folderId !== null) map.set(threadId, folderId);
    if (!isUnchanged) write();
  };

  return {
    get: (threadId) => read().get(threadId) ?? null,
    set,
    move: (from, to) => {
      const folderId = read().get(from) ?? null;
      set(from, null);
      set(to, folderId);
    },
  };
};

const SyncedContextFoldersContext = createContext<SyncedContextFolders | null>(
  null,
);

export const useSyncedContextFolders = (): SyncedContextFolders => {
  const synced = useContext(SyncedContextFoldersContext);
  if (!synced) {
    throw new Error(
      "useSyncedContextFolders must be used within a ContextFolderProvider",
    );
  }
  return synced;
};

type ContextFolderProviderProps = {
  folder?: ContextFolder | null;
  /** Where the sync's records are kept; in memory without it. */
  storage?: ContextFolderStorage;
  /** Keeps apart the records of different users of one browser profile. */
  scope?: string;
  children: ReactNode;
};

export const ContextFolderProvider = ({
  folder,
  storage,
  scope,
  children,
}: ContextFolderProviderProps) => {
  const id = folder?.id ?? null;
  const name = folder?.name ?? "";
  const kind = folder?.kind ?? "folder";
  // Memoised by content: a new object of the same place is the same value.
  const value = useMemo<ContextFolder | null>(
    () => (id === null ? null : { id, name, kind }),
    [id, name, kind],
  );
  // Kept by the provider, as it outlives the chat pane the sync is mounted
  // in.
  const synced = useMemo(
    () => createSyncedContextFolders(storage, scope),
    [storage, scope],
  );

  // The records follow the conversations with the chat pane open or closed.
  // A new chat gets its id with its first round: the same conversation (the
  // thread store's draft epoch does not move), so what the sync connected
  // for the new chat is that conversation's from then on. A new chat started
  // from a conversation starts with the sources of that conversation, and
  // so with its record.
  const { useThreadsStore } = useStores();
  useEffect(
    () =>
      useThreadsStore.subscribe((state, previous) => {
        if (state.threadId === previous.threadId) return;
        if (state._draftEpoch === previous._draftEpoch) {
          if (!previous.threadId) synced.move("", state.threadId);
        } else if (!state.threadId) {
          synced.set("", synced.get(previous.threadId));
        }
      }),
    [synced, useThreadsStore],
  );

  return (
    <ContextFolderContext.Provider value={value}>
      <SyncedContextFoldersContext.Provider value={synced}>
        {children}
      </SyncedContextFoldersContext.Provider>
    </ContextFolderContext.Provider>
  );
};
