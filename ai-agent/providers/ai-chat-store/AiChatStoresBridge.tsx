"use client";

import { useEffect } from "react";
import { reaction } from "mobx";

import { useStores } from "@onlyoffice/ai-chat";

import { dropAnalyzeAttachment } from "../files/form-attachments";
import { useAnalyzeLock } from "../files/use-analyze-lock";

import { endAnalyzeOnChipRemoval, watchAnalyzeClose } from "./AiChatStore";
import { useAiChatStore } from "./AiChatStoreProvider";

/** Takes the chat's router off the history list, back to the conversation. */
const leaveHistory = (stores: ReturnType<typeof useStores>) => {
  const router = stores.useRouter.getState();
  if (router.currentPage === "history") router.goToChat();
};

// Sole Zustand → MobX sync point. Mirrors upstream router page and
// profiles presence into AiChatStore so every consumer can derive
// fullscreen/header state through computed getters on a single
// observable store.
//
// Mounted inside <AiAgentProviders> (which owns <StoresProvider>).
const AiChatStoresBridge = () => {
  const store = useAiChatStore();
  const stores = useStores();
  const currentPage = stores.useRouter((s) => s.currentPage);
  const hasProfiles = stores.useProfilesStore((s) => s.hasProfiles);
  const initialized = stores.useProfilesStore((s) => s.initialized);

  useEffect(() => {
    store.setCurrentPage(currentPage);
  }, [store, currentPage]);

  // The sources of a reply and the history are two side columns of one
  // chat: the one opened last takes the room, the other closes.
  const isSourcesOpen = stores.useMessageStore((s) =>
    Boolean(s.sourcesMessageId),
  );

  useEffect(() => {
    store.setSourcesOpen(isSourcesOpen);
    if (isSourcesOpen) leaveHistory(stores);
  }, [store, stores, isSourcesOpen]);

  useEffect(() => {
    if (currentPage === "history") {
      stores.useMessageStore.getState().closeSources();
    }
  }, [stores, currentPage]);

  useEffect(
    () =>
      reaction(
        () => store.closeSourcesRequest,
        () => stores.useMessageStore.getState().closeSources(),
      ),
    [store, stores],
  );

  useEffect(() => {
    // A rebuilt store bundle (entity/scope switch) starts with an empty,
    // not-yet-hydrated profiles list. Mirroring that would flap
    // hasProfiles to false and blink every gated UI across the app, so the
    // last known value is kept until hydration completes.
    if (!initialized) return;
    store.setHasProfiles(hasProfiles);
  }, [store, hasProfiles, initialized]);

  const hasAnalyzeChip = useAnalyzeLock(stores.useAttachmentsStore);

  useEffect(() => {
    endAnalyzeOnChipRemoval(store, hasAnalyzeChip);
  }, [store, hasAnalyzeChip]);

  useEffect(
    () =>
      // Closing the chat ends the analyze mode, and the form it attached goes
      // with it — the rest of the draft is left alone.
      watchAnalyzeClose(store, (phase) =>
        dropAnalyzeAttachment(stores.useAttachmentsStore, {
          inFlight: phase === "attaching",
        }),
      ),
    [store, stores],
  );

  // One chat, on one router, serves the room's panel, the fullscreen chat
  // and an agent's page. The history list opened in one of them would come
  // back by itself in the next one, so closing the panel takes the router
  // back to the conversation. Only the history is left: the setup page is
  // the chat's own answer to a portal with no model.
  useEffect(
    () =>
      reaction(
        () => store.isVisible,
        (visible) => {
          if (!visible) leaveHistory(stores);
        },
      ),
    [store, stores],
  );

  useEffect(
    () =>
      // `useOpenAiChat` opens the panel by setting `pendingNewChat` on the
      // MobX store alone (so a section without this provider can call it as a
      // no-op). The actual thread reset needs the lib stores, which live here,
      // so it is performed on this side when the flag is raised.
      reaction(
        () => store.pendingNewChat,
        (pending) => {
          if (!pending) return;
          stores.useThreadsStore.getState().onSwitchToNewThread();
          store.consumePendingNewChat();
        },
      ),
    [store, stores],
  );

  // A preset opens a fresh conversation with its rooms connected and its
  // model picked. The skills rooms are also handed to the host's
  // `contextRoom` by the host itself, so ContextRoomSync keeps them when the
  // pane mounts; the knowledge bases and the model have no such sync and
  // are set here.
  useEffect(() => {
    // Bumped by every preset: a model lookup still awaiting a load when
    // another preset arrives must not overwrite the newer one's model.
    let presetRequest = 0;
    return reaction(
      () => store.pendingPreset,
      (preset) => {
        if (!preset) return;
        const request = ++presetRequest;
        const fresh = store.pendingPresetFresh;
        if (fresh) {
          stores.useThreadsStore
            .getState()
            .onSwitchToNewThread({ keepSessionProfile: true });
          // A fresh conversation (an agent's page) opens on itself, not on
          // the history the chat was left on.
          leaveHistory(stores);
        }
        // Set after the switch, so it is the fresh conversation's draft and
        // not dropped with the previous one's. The chat applies it once its
        // composer is mounted: the panel opened by this preset mounts it
        // only later.
        if (preset.draft !== undefined) {
          stores.useThreadsStore.getState().setDraft(preset.draft);
        }
        const clouds = stores.useCloudsStore.getState();
        // The rooms of a preset share one cloud (the portal); a mixed
        // list is connected one room at a time.
        const connect = (
          rooms: typeof preset.contextRooms,
          replace: (
            cloud: string,
            list: { id: string; name: string }[],
          ) => void,
          add: (cloud: string, room: { id: string; name: string }) => void,
          clear: () => void,
        ) => {
          const clouds = new Set(rooms.map((room) => room.cloud));
          if (clouds.size <= 1) {
            const cloud = rooms[0]?.cloud;
            if (cloud)
              replace(
                cloud,
                rooms.map(({ id, name }) => ({ id, name })),
              );
            else clear();
            return;
          }
          clear();
          for (const { cloud, id, name } of rooms) add(cloud, { id, name });
        };
        connect(
          preset.contextRooms,
          clouds.selectContextFolders,
          clouds.selectContextFolder,
          clouds.clearContextFolder,
        );
        connect(
          preset.knowledgeRooms,
          clouds.selectKnowledgeFolders,
          clouds.selectKnowledgeFolder,
          clouds.clearKnowledgeFolder,
        );
        // A fresh conversation starts with the folder the preset remembers
        // (an AI project's last one), else without one, whatever the
        // previous chat had connected; applied in place, the chat keeps the
        // folder the user connected.
        if (fresh) {
          const folder = preset.folderContext;
          if (folder)
            clouds.selectFolderContext(folder.cloud, {
              id: folder.id,
              name: folder.name,
              path: folder.path,
              kind: folder.kind,
            });
          else clouds.clearFolderContext();
        }
        // The model is looked up among the loaded profiles: opened before
        // they arrive (a deep link to the projects page), the lookup would
        // miss and the chat would fall back to the default model, so the
        // load is awaited first. `init` reads the assigned profiles only;
        // a model outside them waits for the whole list (`ensureProfiles`).
        // Both share one request in flight.
        const applyProfile = () => {
          if (request !== presetRequest) return;
          const profiles = stores.useProfilesStore.getState();
          const profile = preset.profileId
            ? profiles.getProfileById(preset.profileId)
            : null;
          if (preset.profileId && !profile && !profiles.profilesLoaded) {
            void profiles.ensureProfiles().then(() => {
              if (request !== presetRequest) return;
              profiles.setSessionChatProfile(
                stores.useProfilesStore
                  .getState()
                  .getProfileById(preset.profileId!),
              );
            });
            return;
          }
          profiles.setSessionChatProfile(profile);
        };
        const { initialized, init } = stores.useProfilesStore.getState();
        if (preset.profileId && !initialized) void init().then(applyProfile);
        else applyProfile();
        store.consumePendingPreset();
      },
    );
  }, [store, stores]);

  return null;
};

export default AiChatStoresBridge;
