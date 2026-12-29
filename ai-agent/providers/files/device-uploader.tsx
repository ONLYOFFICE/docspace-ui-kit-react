"use client";

import React from "react";
import { useTranslation } from "react-i18next";
import { useStores, ATTACHMENT_ACCEPT } from "@onlyoffice/ai-chat";

import { useApi as useFilesApi } from "../../../providers/api";

import { useAttachmentLimit } from "./attachment-limit";
import { uploadFilesToChat } from "./upload-files";
import type { OnFilesAttached } from "./attach-files";

export type DeviceUploaderHandle = {
  // Open the hidden file picker (composer "Upload from device" action).
  open: () => void;
};

type DeviceUploaderProps = {
  // Chat scope (current room/folder id). Device files are uploaded there as
  // real portal files; when absent they land in My documents.
  entityId?: string;
  // Reports the attached files so the caller can keep the record flags the
  // attachments store drops (`canAnalyze`).
  onFilesAttached?: OnFilesAttached;
  // Whether the session may use AI at all (`canUseAi` of `AiAgentProviders`).
  // The uploader is mounted either way; with `false` it requests nothing.
  canUseAi?: boolean;
};

// Thin React wrapper around the framework-free `uploadFilesToChat` flow (see
// upload-files.ts): it owns a hidden <input type="file" multiple> and the
// imperative handle, gathers the host context (translation, API clients, chat
// scope, attachments store), and hands picked/dropped files to that shared
// flow so the picker and drag-and-drop behave identically. The parent triggers
// the picker via the `open()` handle attached through `React.forwardRef`.
const DeviceUploader = React.forwardRef<
  DeviceUploaderHandle,
  DeviceUploaderProps
>(({ entityId, onFilesAttached, canUseAi = true }, ref) => {
  const { t } = useTranslation(["Common"]);
  const { useAttachmentsStore } = useStores();
  const { foldersApi, filesApi, operationsApi, filesSettingsApi } =
    useFilesApi();
  // What the composer accepts here, and why (see `AttachmentCap`).
  const attachmentCap = useAttachmentLimit();
  const inputRef = React.useRef<HTMLInputElement>(null);

  // What the picker offers. The widget's own list is written for every host
  // and names formats this portal's AI backend does not read (.doc, .rtf,
  // .odt, ...): picking one only earned the "unsupported file type" toast.
  // So the picker offers what the portal files settings say the backend
  // extracts text from, and falls back to the widget's list until they
  // arrive or if they name none. `uploadFilesToChat` stays the gate either
  // way -- `accept` is a hint the user can switch off in the system dialog.
  const [accept, setAccept] = React.useState(ATTACHMENT_ACCEPT);
  React.useEffect(() => {
    // Mounted on every page of the host, also where there is no chat to pick
    // files for: an anonymous session, a guest, an unpaid portal.
    if (!canUseAi) return;

    let cancelled = false;
    filesSettingsApi
      .getFilesSettings()
      .then((res) => {
        const readable = res.data.response?.extsFilesVectorized;
        if (!cancelled && readable?.length) setAccept(readable.join(","));
      })
      .catch(() => {
        // Keep the widget's list.
      });
    return () => {
      cancelled = true;
    };
  }, [filesSettingsApi, canUseAi]);

  const uploadFiles = React.useCallback(
    (files: File[]) =>
      uploadFilesToChat(files, {
        entityId,
        foldersApi,
        filesApi,
        operationsApi,
        filesSettingsApi,
        useAttachmentsStore,
        onFilesAttached,
        attachmentCap,
        t,
      }),
    [
      useAttachmentsStore,
      foldersApi,
      filesApi,
      operationsApi,
      filesSettingsApi,
      entityId,
      onFilesAttached,
      attachmentCap,
      t,
    ],
  );

  const onChange = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) =>
      uploadFiles(Array.from(e.target.files ?? [])),
    [uploadFiles],
  );

  React.useImperativeHandle(
    ref,
    () => ({
      open: () => {
        const el = inputRef.current;
        if (!el) return;
        // Reset so re-picking the same file fires onChange again.
        el.value = "";
        el.click();
      },
    }),
    [],
  );

  return (
    <input
      ref={inputRef}
      type="file"
      multiple
      hidden
      onChange={onChange}
      accept={accept}
    />
  );
});
DeviceUploader.displayName = "DeviceUploader";

export default DeviceUploader;
