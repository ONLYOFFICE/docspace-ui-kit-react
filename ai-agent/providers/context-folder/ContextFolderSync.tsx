"use client";

import { useEffect } from "react";

import { useStores } from "@onlyoffice/ai-chat";

import { CONTEXT_ROOM_CLOUD } from "../context-room/ContextRoomSync";
import {
  useContextFolder,
  useSyncedContextFolder,
  type ContextFolder,
  type SyncedContextFolder,
} from "./index";

type Source = {
  cloud: string;
  room: { id: string; name: string; kind?: string };
};

type CloudsState = {
  selectedFolderContexts: Source[];
  addFolderContext: (cloud: string, folder: ContextFolder) => void;
  deselectFolderContext: (cloud: string, folderId: string) => void;
};

/**
 * Brings the data sources in line with the place the chat is in: the source
 * connected for the place before is taken away, and the place itself is
 * connected, or takes over a new name or kind. A source found connected for
 * the place is the sync's own from then on. Sources the user picked are left
 * alone, and so is a list that is full: nothing is connected to it and
 * nothing of it is the sync's.
 */
export const syncContextFolder = (
  getClouds: () => CloudsState,
  synced: SyncedContextFolder,
  folder: ContextFolder | null,
) => {
  const find = (id: string) =>
    getClouds().selectedFolderContexts.find(
      (item) => item.cloud === CONTEXT_ROOM_CLOUD && item.room.id === id,
    );

  const own = synced.current;
  if (own && own !== folder?.id) {
    if (find(own)) getClouds().deselectFolderContext(CONTEXT_ROOM_CLOUD, own);
    synced.current = null;
  }
  if (!folder) return;

  const connected = find(folder.id);
  // Connected again only for a new name or kind: every write is saved to
  // the conversation's record.
  if (
    !connected ||
    connected.room.name !== folder.name ||
    (connected.room.kind ?? "folder") !== (folder.kind ?? "folder")
  ) {
    getClouds().addFolderContext(CONTEXT_ROOM_CLOUD, folder);
  }
  synced.current = find(folder.id) ? folder.id : null;
};

/**
 * Keeps the place the chat is open in among its data sources. A round is
 * sent with that place whatever the list says (`contextEntityId`), so the
 * list shows it. Mounted inside the chat pane, as `ContextRoomSync` is: it
 * runs when the chat opens and whenever the place changes while it stays
 * open, not on every navigation with the chat closed.
 *
 * The place is looked at again when the chat moves to another conversation
 * or a new one, whose sources replace the list. Between those a source the
 * user removed stays removed. A new chat that gets its id with its first
 * round is the same conversation (the thread store's draft epoch does not
 * move): nothing is connected then. The look after a move is put off to the
 * end of the task, as a preset clears the data sources right after it
 * starts its conversation.
 */
const ContextFolderSync = () => {
  const folder = useContextFolder();
  const synced = useSyncedContextFolder();
  const { useCloudsStore, useThreadsStore } = useStores();

  useEffect(() => {
    const sync = () =>
      syncContextFolder(useCloudsStore.getState, synced, folder);
    sync();

    let cancelled = false;
    const unsubscribe = useThreadsStore.subscribe((state, previous) => {
      if (state._draftEpoch === previous._draftEpoch) return;
      queueMicrotask(() => {
        if (!cancelled) sync();
      });
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [folder, synced, useCloudsStore, useThreadsStore]);

  return null;
};

export default ContextFolderSync;
