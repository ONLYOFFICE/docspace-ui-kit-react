import { describe, expect, it } from "vitest";
import { createStore } from "zustand/vanilla";

import { dropFolderContexts } from "./drop-folder-contexts";

type State = {
  selectedFolderContexts: { id: string }[];
  selectedKnowledgeFolders: { id: string }[];
  clearFolderContext: () => void;
  cleared: number;
};

const cloudsWith = (folders: { id: string }[]) =>
  createStore<State>((set, get) => ({
    selectedFolderContexts: folders,
    selectedKnowledgeFolders: [{ id: "9" }],
    cleared: 0,
    clearFolderContext: () =>
      set({ selectedFolderContexts: [], cleared: get().cleared + 1 }),
  }));

describe("dropFolderContexts", () => {
  it("empties a list the bundle starts with", () => {
    const clouds = cloudsWith([{ id: "1" }]);
    dropFolderContexts(clouds);
    expect(clouds.getState().selectedFolderContexts).toEqual([]);
    expect(clouds.getState().cleared).toBe(1);
  });

  it("empties a list a conversation brings back, once", () => {
    const clouds = cloudsWith([]);
    dropFolderContexts(clouds);
    expect(clouds.getState().cleared).toBe(0);

    clouds.setState({ selectedFolderContexts: [{ id: "1" }, { id: "2" }] });
    expect(clouds.getState().selectedFolderContexts).toEqual([]);
    expect(clouds.getState().cleared).toBe(1);
  });

  it("leaves the other sources alone", () => {
    const clouds = cloudsWith([{ id: "1" }]);
    dropFolderContexts(clouds);
    clouds.setState({ selectedKnowledgeFolders: [{ id: "9" }, { id: "10" }] });
    expect(clouds.getState().selectedKnowledgeFolders).toHaveLength(2);
    expect(clouds.getState().cleared).toBe(1);
  });

  it("stops watching when told to", () => {
    const clouds = cloudsWith([]);
    const stop = dropFolderContexts(clouds);
    stop();
    clouds.setState({ selectedFolderContexts: [{ id: "1" }] });
    expect(clouds.getState().selectedFolderContexts).toEqual([{ id: "1" }]);
  });
});
