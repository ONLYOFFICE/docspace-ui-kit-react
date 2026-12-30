import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TSelectorItem } from "../../../components/selector";
import useInputItemHelper from "./useInputItemHelper";

const mocks = vi.hoisted(() => {
  const createFolder = vi.fn();

  return {
    createFolder,
    // Stable across renders, as the helper memoizes on the api objects.
    api: { foldersApi: { createFolder }, roomsApi: {} },
  };
});

vi.mock("../../../providers/api/ApiProvider", () => ({
  useApi: () => mocks.api,
}));

const inputItem: TSelectorItem = {
  id: "new-folder-input",
  label: "",
  isInputItem: true,
  defaultInputValue: "",
  icon: "",
  onAcceptInput: () => {},
  onCancelInput: () => {},
};

describe("useInputItemHelper", () => {
  beforeEach(() => {
    mocks.createFolder.mockReset();
  });

  it.each([7, "sbox-42-folder"])(
    "creates the folder in the open folder %j and lists it",
    async (selectedItemId) => {
      const id = typeof selectedItemId === "number" ? 8 : "sbox-42-new";
      mocks.createFolder.mockResolvedValue({
        data: { response: { id, title: "New" } },
      });

      let list: TSelectorItem[] = [inputItem];
      const { result } = renderHook(() =>
        useInputItemHelper({
          withCreate: true,
          selectedItemId,
          setItems: (next) => {
            list = typeof next === "function" ? next(list) : next;
          },
        }),
      );

      await act(async () => {
        await result.current.onAcceptInput("New ");
      });

      expect(mocks.createFolder).toHaveBeenCalledWith({
        folderId: selectedItemId,
        createFolderRequest: { title: "New" },
      });
      expect(list.map((item) => item.id)).toEqual([id]);
    },
  );
});
