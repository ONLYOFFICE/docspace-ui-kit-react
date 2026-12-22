"use client";

import { useEffect } from "react";

import { useStores } from "@onlyoffice/ai-chat";

import { CONTEXT_ROOM_CLOUD } from "../context-room/ContextRoomSync";
import {
  useContextFolder,
  useSyncedContextFolders,
  type ContextFolder,
  type SyncedContextFolders,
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
 *
 * Which source is the sync's own is told for the conversation the list
 * belongs to (`threadId`, `""` for a new chat): the list of a conversation
 * opened again holds the place that conversation was left in, not the place
 * of the one before it.
 */
export const syncContextFolder = (
  getClouds: () => CloudsState,
  synced: SyncedContextFolders,
  threadId: string,
  folder: ContextFolder | null,
) => {
  const find = (id: string) =>
    getClouds().selectedFolderContexts.find(
      (item) => item.cloud === CONTEXT_ROOM_CLOUD && item.room.id === id,
    );

  const own = synced.get(threadId);
  if (own && own !== folder?.id) {
    if (find(own)) getClouds().deselectFolderContext(CONTEXT_ROOM_CLOUD, own);
    synced.set(threadId, null);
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
  synced.set(threadId, find(folder.id) ? folder.id : null);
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
 * move): nothing is connected then, and the provider hands the new chat's
 * record over to it. The look after a move is put off to the
 * end of the task, as a preset clears the data sources right after it
 * starts its conversation.
 */
const ContextFolderSync = () => {
  const folder = useContextFolder();
  const synced = useSyncedContextFolders();
  const { useCloudsStore, useThreadsStore } = useStores();

  useEffect(() => {
    const sync = () =>
      syncContextFolder(
        useCloudsStore.getState,
        synced,
        useThreadsStore.getState().threadId,
        folder,
      );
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
