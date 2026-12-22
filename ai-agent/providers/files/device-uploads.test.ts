import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  isDeviceUpload,
  rememberDeviceUpload,
  removeDeviceUpload,
} from "./device-uploads";

const deleteFile = vi.fn(async () => ({ data: { response: [] } }));
const filesApi = { deleteFile } as unknown as Parameters<
  typeof removeDeviceUpload
>[0];

beforeEach(() => {
  deleteFile.mockClear();
});

describe("device uploads", () => {
  it("removes, past the trash and once, a file the chat uploaded from the device", async () => {
    rememberDeviceUpload(501);
    expect(isDeviceUpload("501")).toBe(true);

    await removeDeviceUpload(filesApi, "501");
    await removeDeviceUpload(filesApi, "501");

    expect(deleteFile).toHaveBeenCalledTimes(1);
    expect(deleteFile).toHaveBeenCalledWith({
      fileId: 501,
      deleteFileRequest: { deleteAfter: false, immediately: true },
      returnSingleOperation: true,
    });
    expect(isDeviceUpload(501)).toBe(false);
  });

  it("leaves a file the user picked from the portal, and an attachment with no file", async () => {
    await removeDeviceUpload(filesApi, "777");
    await removeDeviceUpload(filesApi, undefined);
    expect(deleteFile).not.toHaveBeenCalled();
  });

  it("swallows a refused delete", async () => {
    rememberDeviceUpload(502);
    deleteFile.mockRejectedValueOnce(new Error("403"));
    await expect(removeDeviceUpload(filesApi, 502)).resolves.toBeUndefined();
  });
});
