import type { TFunction } from "i18next";
import { useStores } from "@onlyoffice/ai-chat";

import type { TApiContext } from "../../../providers/api";
import { toastr, type TData } from "../../../components/toast";

import { getOnlyofficeFileType } from "./file-type";
import {
  attachFilesToChat,
  type AttachFileInput,
  type OnFilesAttached,
} from "./attach-files";
import { notifyAttachmentLimit } from "./notices";
import { rememberDeviceUpload, removeDeviceUpload } from "./device-uploads";
import type { AttachmentCap } from "./attachment-limit";
import { reserveAttachmentChips } from "./limits";

type AttachmentsStore = ReturnType<typeof useStores>["useAttachmentsStore"];

// Archives make no sense as chat attachments: the AI backend cannot extract
// text from them, so they are rejected up front with the same "unsupported
// file type" toast the uploader always showed. Extension-based on purpose —
// browsers report unreliable (often empty) mime types for archives. Kept next
// to the settings-driven check below as the floor for a portal whose settings
// could not be read.
const ARCHIVE_EXTENSION =
  /\.(zip|rar|7z|tar|gz|tgz|bz2|tbz2?|xz|txz|zst|lz|lzma|cab|iso)$/i;

// Lower-cased extension with its dot, the form the portal files settings list
// extensions in.
const getExtension = (name: string): string => {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot).toLowerCase();
};

/**
 * What the AI backend takes as a chat attachment, read off the portal files
 * settings: a picture, or a format it can extract text from. Anything else it
 * refuses at attach time with a bare 400 -- after the file was already
 * uploaded to the portal (Bug 85645). `undefined` when the settings do not
 * name both lists: then only archives are refused here and the backend stays
 * the judge of the rest.
 */
const getAttachableExtensions = (settings?: {
  extsImage?: string[] | null;
  extsFilesVectorized?: string[] | null;
}): Set<string> | undefined => {
  const images = settings?.extsImage;
  const readable = settings?.extsFilesVectorized;
  if (!images?.length || !readable?.length) return undefined;
  return new Set([...images, ...readable].map((ext) => ext.toLowerCase()));
};

// Mirrors the server-side default (SetupInfo.ChunkUploadSize); used only
// when the portal files settings cannot be fetched.
const DEFAULT_CHUNK_UPLOAD_SIZE = 10 * 1024 * 1024;

// Normalized result of a portal upload, whichever endpoint produced it.
type UploadedPortalFile = { id?: number; title?: string | null };

// HTTP status off a thrown API error, if it carries one. Type-guarded rather
// than asserted so an unexpected error shape simply yields `undefined`.
const getHttpStatus = (err: unknown): number | undefined => {
  if (typeof err !== "object" || err === null || !("response" in err)) {
    return undefined;
  }
  const { response } = err;
  if (typeof response !== "object" || response === null) return undefined;
  const status = "status" in response ? response.status : undefined;
  return typeof status === "number" ? status : undefined;
};

// Narrow an unknown thrown value to the loose shape `toastr` reads its
// details from (response.data.error.message / message / statusText). Non-object
// throws collapse to an empty object so the toast falls back to its default.
const toToastData = (err: unknown): TData =>
  typeof err === "object" && err !== null ? err : {};

// Everything the upload flow needs from its React host. The component owns the
// lifecycle (translation, API clients, chat scope, attachments store) and
// passes it in, keeping this module framework-free and unit-testable.
export type UploadFilesToChatDeps = {
  // Chat scope (current room/folder id). Files are uploaded there as real
  // portal files; when absent they land in My documents.
  entityId?: string;
  foldersApi: TApiContext["foldersApi"];
  // Removes an upload whose loading chip was dismissed while it uploaded.
  filesApi: TApiContext["filesApi"];
  operationsApi: TApiContext["operationsApi"];
  filesSettingsApi: TApiContext["filesSettingsApi"];
  useAttachmentsStore: AttachmentsStore;
  // Reports the attached files so the caller can keep the record flags the
  // attachments store drops (`canAnalyze`).
  onFilesAttached?: OnFilesAttached;
  /**
   * What the composer accepts here and why — one file in the Forms section,
   * one while a form is being analyzed, the widget's own limit otherwise
   * (see `AttachmentCap`). This module stays framework-free, so the caller
   * reads the context.
   */
  attachmentCap?: AttachmentCap;
  t: TFunction;
};

/**
 * Device upload = portal upload + regular DocSpace attach. Every file (any
 * type — DOCX/PDF/XLSX/images included) is first uploaded into the chat's
 * entity folder through a chunked upload session (the same flow the portal's
 * own uploader uses), then attached by its file id, so the AI backend works
 * with a stored portal file instead of a raw in-memory draft.
 *
 * Shared by the device picker (`<input onChange>`) and drag-and-drop, so both
 * routes behave identically. Archives and formats the AI backend does not take
 * are rejected up front, before anything is uploaded; per-file failures
 * are collected and surfaced in a single toast without sinking the batch.
 */
export const uploadFilesToChat = async (
  allPicked: File[],
  {
    entityId,
    foldersApi,
    filesApi,
    operationsApi,
    filesSettingsApi,
    useAttachmentsStore,
    onFilesAttached,
    attachmentCap,
    t,
  }: UploadFilesToChatDeps,
): Promise<void> => {
  if (allPicked.length === 0) return;

  // The server rejects chunks above its configured limit, so the chunk size
  // comes from the portal files settings -- and so do the formats the AI
  // backend accepts, which is why they are read before anything else.
  let chunkSize = DEFAULT_CHUNK_UPLOAD_SIZE;
  let attachable: Set<string> | undefined;
  try {
    const settingsRes = await filesSettingsApi.getFilesSettings();
    const settings = settingsRes.data.response;
    chunkSize = settings?.chunkUploadSize ?? DEFAULT_CHUNK_UPLOAD_SIZE;
    attachable = getAttachableExtensions(settings);
  } catch {
    // Keep the defaults; worst case an oversized chunk is rejected and the
    // file is reported as failed, or the backend refuses a format itself.
  }

  const isUnsupported = (f: File) =>
    ARCHIVE_EXTENSION.test(f.name) ||
    (attachable !== undefined && !attachable.has(getExtension(f.name)));

  const unsupported = allPicked.filter(isUnsupported).map((f) => f.name);
  if (unsupported.length > 0) {
    toastr.error(
      t("Common:UnsupportedFileType", {
        files: unsupported.join(", "),
        defaultValue: "Unsupported file type: {{files}}",
      }),
    );
  }

  const picked = allPicked.filter((f) => !isUnsupported(f));
  if (picked.length === 0) return;

  // Loading chips first: the user sees the file names the instant the picker
  // closes, long before the chunked upload finishes. The reservation is also
  // the cap check — the store refuses anything past the attachment limit
  // (counting chips already in flight), so we never upload a file we would
  // have to drop at attach. Unsupported files were filtered above, so a
  // rejected file never flashes a chip. Ids stay aligned with `accepted` by
  // slicing the files to the accepted count.
  // Images reserve `kind: "file"` on purpose: they settle through
  // `addAttachmentFile` and are re-keyed to images afterwards.
  const pendingIds = reserveAttachmentChips(
    useAttachmentsStore,
    picked.map((f) => ({
      title: f.name,
      kind: "file" as const,
      type: getOnlyofficeFileType(f.name),
    })),
    attachmentCap?.limit,
  );
  const accepted = picked.slice(0, pendingIds.length);
  notifyAttachmentLimit(t, picked.length - accepted.length, attachmentCap);
  if (accepted.length === 0) return;

  const inputs: AttachFileInput[] = [];
  // Leases of the files that uploaded successfully, aligned with `inputs`.
  const settledIds: string[] = [];
  const imageIndices = new Set<number>();
  const failed: string[] = [];

  // Where to store the uploads. The chat scope is only a candidate: the user
  // may lack Create rights there (e.g. chat-only access to an AI agent room),
  // which surfaces as a 403 when the upload session is created — then the
  // whole batch falls back to the My documents section (404 too: a scope
  // folder that disappeared mid-flight). A 400 sends that one file there.
  let targetFolderId = entityId ? Number(entityId) : undefined;

  // Folder uploads go through the chunked upload session — the same flow the
  // portal's own uploader uses. The simpler `foldersApi.insertFile` cannot be
  // used here: its generated form fields ("InsertFile.Title", …) don't match
  // the flat names the server model binder reads, so the folder variant of
  // /insert always fails with 400.
  const uploadToFolder = async (
    file: File,
    folderId: number,
  ): Promise<UploadedPortalFile> => {
    const sessionRes = await operationsApi.createUploadSessionInFolder({
      folderId,
      sessionRequest: {
        fileName: file.name,
        fileSize: file.size,
        relativePath: "",
        createNewIfExist: true,
      },
    });
    const sessionId = sessionRes.data.response?.id;
    if (!sessionId) return {};

    // Chunks go strictly in order: the server finalizes the session with the
    // last chunk and returns the created file in that response.
    const chunkCount = file.size === 0 ? 1 : Math.ceil(file.size / chunkSize);
    let lastChunkRes;
    for (let i = 0; i < chunkCount; i += 1) {
      const chunk = file.slice(i * chunkSize, (i + 1) * chunkSize);
      lastChunkRes = await operationsApi.uploadSession({
        folderId,
        sessionId,
        file: new File([chunk], file.name, { type: file.type }),
      });
    }

    const uploaded = lastChunkRes?.data.response;
    return {
      id: uploaded?.file?.id ?? uploaded?.id,
      title: uploaded?.file?.title ?? uploaded?.title,
    };
  };

  const uploadToMy = async (file: File): Promise<UploadedPortalFile> => {
    const res = await foldersApi.insertFileToMyFromBody({
      file,
      title: file.name,
      createNewIfExist: true,
    });
    return {
      id: res.data.response?.id,
      title: res.data.response?.title,
    };
  };

  const uploadOne = async (file: File): Promise<UploadedPortalFile> => {
    if (targetFolderId !== undefined) {
      try {
        return await uploadToFolder(file, targetFolderId);
      } catch (err) {
        const status = getHttpStatus(err);
        // A 400 is this file's own refusal: an agent's room takes only the
        // formats it can read, so the file goes to My documents and the
        // room stays the target of the rest.
        if (status === 400) return uploadToMy(file);
        if (status !== 403 && status !== 404) throw err;
        targetFolderId = undefined;
      }
    }
    return uploadToMy(file);
  };

  // Sequential on purpose: parallel multi-file uploads of large documents gain
  // little while making partial-failure reporting messier. A failed file
  // drops its loading chip the moment it fails — the user should not watch
  // a spinner for a file already lost.
  for (let i = 0; i < accepted.length; i += 1) {
    const file = accepted[i];
    const pendingId = pendingIds[i];
    try {
      const created = await uploadOne(file);

      if (created.id === undefined) {
        useAttachmentsStore.getState().failPendingAttachments([pendingId]);
        failed.push(file.name);
        continue;
      }

      // The chat brought this file into the folder: once its attachment
      // leaves the draft, the file goes too (see `device-uploads`). A chip
      // dismissed while the file uploaded wants no attachment at all.
      rememberDeviceUpload(created.id);
      const stillWanted = useAttachmentsStore
        .getState()
        .pendingAttachments.some((pending) => pending.id === pendingId);
      if (!stillWanted) {
        await removeDeviceUpload(filesApi, created.id);
        continue;
      }

      if (file.type.startsWith("image/")) {
        imageIndices.add(inputs.length);
      }
      inputs.push({
        path: String(created.id),
        title: created.title ?? file.name,
        type: getOnlyofficeFileType(file.name),
        content: "",
      });
      settledIds.push(pendingId);
    } catch {
      useAttachmentsStore.getState().failPendingAttachments([pendingId]);
      failed.push(file.name);
    }
  }

  if (failed.length > 0) {
    toastr.error(
      t("Common:ErrorUploadingFiles", {
        count: failed.length,
        defaultValue: "Error uploading files: {{count}}",
      }),
    );
  }

  if (inputs.length === 0) return;

  try {
    const attached = await attachFilesToChat(
      useAttachmentsStore,
      inputs,
      imageIndices,
      settledIds,
    );

    onFilesAttached?.(attached);
  } catch (err) {
    // The store fails its own leases on a throw, but be explicit — a
    // stranded spinner would keep Send blocked forever.
    useAttachmentsStore.getState().failPendingAttachments(settledIds);
    toastr.error(toToastData(err));
  }
};
