type CloudsState = {
  selectedFolderContexts: unknown[];
  clearFolderContext: () => void;
};

type CloudsStore = {
  getState: () => CloudsState;
  subscribe: (listener: () => void) => () => void;
};

/**
 * Keeps the chat without folders and rooms as its context, which DocSpace no
 * longer offers. The chat library still keeps that list with every
 * conversation's record in the browser's storage, would draw it in the "+"
 * menu and send it with each round. So a list saved before is emptied now
 * and whenever a conversation brings one back, which also rewrites the
 * conversation's record without it. Returns what stops the watch.
 */
export const dropFolderContexts = (useCloudsStore: CloudsStore) => {
  const drop = () => {
    const clouds = useCloudsStore.getState();
    if (clouds.selectedFolderContexts.length > 0) clouds.clearFolderContext();
  };
  drop();
  return useCloudsStore.subscribe(drop);
};
