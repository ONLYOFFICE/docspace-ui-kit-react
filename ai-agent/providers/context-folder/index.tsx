"use client";

import React, {
  createContext,
  useContext,
  useMemo,
  useRef,
  type MutableRefObject,
  type ReactNode,
} from "react";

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

/**
 * The data source `ContextFolderSync` connected, by id: kept by the
 * provider, as it outlives the chat pane the sync is mounted in.
 */
export type SyncedContextFolder = MutableRefObject<string | null>;

const SyncedContextFolderContext = createContext<SyncedContextFolder | null>(
  null,
);

export const useSyncedContextFolder = (): SyncedContextFolder => {
  const ref = useContext(SyncedContextFolderContext);
  if (!ref) {
    throw new Error(
      "useSyncedContextFolder must be used within a ContextFolderProvider",
    );
  }
  return ref;
};

type ContextFolderProviderProps = {
  folder?: ContextFolder | null;
  children: ReactNode;
};

export const ContextFolderProvider = ({
  folder,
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
  const synced = useRef<string | null>(null);

  return (
    <ContextFolderContext.Provider value={value}>
      <SyncedContextFolderContext.Provider value={synced}>
        {children}
      </SyncedContextFolderContext.Provider>
    </ContextFolderContext.Provider>
  );
};
