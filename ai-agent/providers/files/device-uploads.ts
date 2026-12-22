import type { TApiContext } from "../../../providers/api";

/**
 * The portal files the chat uploaded from the device for a draft, by id.
 *
 * A file brought from the device is uploaded into the chat's folder first
 * and attached by its id (`uploadFilesToChat`). Closing its chip dropped the
 * attachment only: the file stayed in the folder, and attaching the same
 * file again made "name (1).ext" next to it, then "(2)". The chat now
 * removes such a file when its attachment leaves the draft - only a file it
 * uploaded itself, never one the user picked from the portal.
 *
 * Kept for the page's life: an id is only ever looked up for an attachment
 * dropped from a draft (`onDraftAttachmentRemoved`), never for a sent one.
 */
const deviceUploads = new Set<number>();

/** Notes a file uploaded from the device for the draft. */
export const rememberDeviceUpload = (fileId: number) => {
  deviceUploads.add(fileId);
};

/** Whether the chat uploaded this file from the device. */
export const isDeviceUpload = (entryId: string | number | undefined) =>
  entryId !== undefined && deviceUploads.has(Number(entryId));

/**
 * Removes a file the chat uploaded from the device, past the trash, once its
 * attachment left the draft. Any other file is the user's and stays. Best
 * effort: a refusal leaves the file where it is.
 */
export const removeDeviceUpload = async (
  filesApi: TApiContext["filesApi"],
  entryId: string | number | undefined,
): Promise<void> => {
  if (!isDeviceUpload(entryId)) return;
  const fileId = Number(entryId);
  deviceUploads.delete(fileId);
  try {
    await filesApi.deleteFile({
      fileId,
      deleteFileRequest: { deleteAfter: false, immediately: true },
      returnSingleOperation: true,
    });
  } catch {
    // The file stays in the folder; nothing the user can act on.
  }
};
