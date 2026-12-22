"use client";

import React from "react";
import { useTranslation } from "react-i18next";
import { FolderType } from "@onlyoffice/docspace-api-sdk";

import { useApi as useFilesApi } from "../../../providers/api";
import FilesSelector from "../../../selectors/Files";
import { toastr, type TData } from "../../../components/toast";
import SocketHelper, {
  SocketCommands,
  SocketEvents,
  type TOptSocket,
} from "../../../utils/socket";
import { CommonTrans } from "../../../utils/i18n/CommonTrans";
import useGetIcon from "../../hooks/useGetIcon";

import {
  EXTENSION_BY_FORMAT,
  extensionOf,
  resolveFormat,
  stripExt,
} from "./export-format";
import useDeviceType from "./use-device-type";

// How long to wait for the AI Worker to deliver the exported file before
// silently dropping the completion watcher (no error toast — the file may
// still arrive later; the user just won't get the notification).
const EXPORT_WATCH_TIMEOUT_MS = 2 * 60 * 1000;

// The export is asynchronous: `startTextToDocx` only queues the conversion,
// and the saved file surfaces as the standard `s:modify-folder` create
// event. Watch that event for a file with the expected name in the target
// folder and toast once it lands. Module-level on purpose — the dialog
// closes right after the export starts, so the watcher must outlive it.
const watchForExportedFile = (
  folderId: number,
  title: string,
  extension: string,
  onCreated: (createdTitle: string) => void,
) => {
  const roomPart = `DIR-${folderId}`;
  // Join the folder's socket room if nobody has yet — and never leave it.
  // SocketHelper's subscription map is flat (no ref-counting), so an
  // unsubscribe here would also kill the room for any consumer that
  // subscribed after us (e.g. the files view navigating into this folder).
  // A lingering joined room is cheap: its events just go unhandled once
  // the watcher below detaches, and the natural owner's own lifecycle
  // (subscribe on enter / unsubscribe on leave) keeps working.
  if (!SocketHelper?.socketSubscribers.has(roomPart)) {
    SocketHelper?.emit(SocketCommands.Subscribe, {
      roomParts: roomPart,
      individual: true,
    });
  }

  const expectedBase = stripExt(title, extension);
  let timer: ReturnType<typeof setTimeout> | null = null;

  const cleanup = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    SocketHelper?.off(SocketEvents.ModifyFolder, handler);
  };

  const handler = (opt?: TOptSocket) => {
    if (opt?.cmd !== "create" || opt?.type !== "file" || !opt?.data) return;
    try {
      const file = JSON.parse(opt.data) as {
        folderId?: unknown;
        title?: unknown;
      };
      if (String(file.folderId) !== String(folderId)) return;
      // The converter dedupes clashing names ("name (1).docx"), so match by
      // the base-name prefix rather than exact equality. The extension is
      // matched exactly: exporting the same thread twice in two formats leaves
      // "chat.docx" and "chat.pdf" in one folder, and a prefix-only match
      // would let either watcher toast for the other's file.
      if (
        typeof file.title !== "string" ||
        extensionOf(file.title) !== extension ||
        !stripExt(file.title, extension).startsWith(expectedBase)
      )
        return;
      cleanup();
      onCreated(file.title);
    } catch {
      // malformed payload — keep watching
    }
  };

  SocketHelper?.on(SocketEvents.ModifyFolder, handler);
  timer = setTimeout(cleanup, EXPORT_WATCH_TIMEOUT_MS);
};

type SaveDialogProps = {
  // Markdown body of the message to save, and the library's default file name
  // (e.g. "<title>.docx").
  content: string;
  defaultName: string;
  // `ExportFormat.id` chosen in the "Export to…" submenu, absent for the plain
  // save action. See `resolveFormat`.
  format?: string;
  // Called once the user has saved or cancelled, to close the dialog and
  // resolve the library's awaiting saveAsFile promise.
  onFinish: () => void;
  /**
   * The Rooms section is offered. A host passes `false` while the section is
   * switched off in Settings -> Apps: a room nobody can open is no place to
   * pick. Shown by default.
   */
  withRoomsTreeFolder?: boolean;
};

// Folder selector for the chat library's message "Save" action. The user picks
// a folder/filename and the message markdown is written to a file there via the
// host files API. Rendered inside <AiAgentProviders> so ui-kit
// useApi()/useGetIcon() resolve their context.
const SaveDialog = ({
  content,
  defaultName,
  format,
  onFinish,
  withRoomsTreeFolder = true,
}: SaveDialogProps) => {
  const { t } = useTranslation(["Common"]);
  const { currentDeviceType } = useDeviceType();
  const { getIcon } = useGetIcon();
  const { filesApi, aiApi } = useFilesApi();

  const exportFormat = resolveFormat(format, defaultName);
  const extension = EXTENSION_BY_FORMAT[exportFormat];

  const onSubmit = React.useCallback<
    React.ComponentProps<typeof FilesSelector>["onSubmit"]
  >(
    async (selectedItemId, _folderTitle, _isPublic, _breadCrumbs, fileName) => {
      if (selectedItemId != null) {
        const title =
          extensionOf(fileName) === extension
            ? fileName
            : `${fileName}.${extension}`;
        const folderId = Number(selectedItemId);
        // Reuse the message-export toast key from the legacy chat (it has
        // translations for every locale); without a `components` entry the
        // <1>…</1> file name renders as plain text.
        const exportedToast = (createdTitle: string) =>
          toastr.success(
            <CommonTrans
              i18nKey="MessageExported"
              values={{ fileName: createdTitle }}
            />,
          );
        try {
          // Real export via the AI Worker: docx and pdf go through
          // DocumentService, md is stored verbatim. The call only queues the
          // job; the toast fires when the file lands in the folder (files
          // socket create event, emitted for every format). Arm the watcher
          // only after the queueing succeeded so a fallback save can't
          // trigger a duplicate toast.
          await aiApi.startTextToDocx(folderId, title, content, exportFormat);
          watchForExportedFile(folderId, title, extension, exportedToast);
        } catch (err) {
          // Legacy fallback: write the raw markdown as a text file, exactly
          // as this dialog behaved before the async export existed. The
          // creation is synchronous here, so toast right away.
          //
          // Docx only, on purpose: `createTextFile` derives the extension
          // from the content (.txt, or .html when it looks like markup) and
          // appends it to the title, so a failed pdf export would land as
          // "chat.pdf.txt" — markdown source wearing a document's name. For
          // the other formats a failure is reported as a failure.
          if (exportFormat !== "Docx") {
            toastr.error(err as TData);
          } else {
            try {
              await filesApi.createTextFile({
                folderId,
                createTextOrHtmlFileRequest: { title, content },
              });
              exportedToast(title);
            } catch (e) {
              toastr.error(e as TData);
            }
          }
        }
      }
      onFinish();
    },
    [content, filesApi, aiApi, exportFormat, extension, onFinish],
  );

  const getIsDisabled = React.useCallback<
    React.ComponentProps<typeof FilesSelector>["getIsDisabled"]
  >(
    (
      _isFirstLoad,
      _isSelectedParent,
      _selectedItemId,
      selectedItemType,
      _isRoot,
      selectedItemSecurity,
    ) => {
      if (selectedItemType === "rooms") return true;
      if (
        selectedItemSecurity &&
        "Create" in selectedItemSecurity &&
        selectedItemSecurity.Create
      )
        return false;
      return true;
    },
    [],
  );

  return (
    <FilesSelector
      isPanelVisible
      openRoot
      isRoomsOnly={false}
      // The Forms section only accepts PDF forms, which a chat message can
      // never produce, so a save target inside it does not exist (Bug 83486).
      // The attach dialog keeps the section — reading forms is legitimate.
      withFormsTreeFolder={false}
      // An Instructions room only accepts skill files with a frontmatter and
      // a Knowledge room is a RAG source, not a place for chat exports, so
      // the AI rooms section is no save target either.
      withAIRoomsTreeFolder={false}
      // Rooms goes with its section: a file saved to a room of a section
      // that is switched off cannot be opened (Bug 84833).
      withRoomsTreeFolder={withRoomsTreeFolder}
      // Form-filling rooms are still reachable through the Rooms section and
      // pass the security.Create check, but the export into them dies
      // silently in the AI Worker. Block entering them with the selector's
      // own warning toast instead (Bug 83615). Kept for every format: such a
      // space only accepts PDF forms, and an exported chat is never one —
      // not even when it is exported as a .pdf.
      formProps={{
        isRoomFormAccessible: false,
        message: t("Common:ChatMessageNotAllowedInFormRoom", {
          defaultValue:
            "The chat message cannot be saved to the Form Filling space since this space type can only contain PDF forms.",
        }),
      }}
      isThirdParty={false}
      withCreate={false}
      // A title and a close button of its own, as the product's other
      // selectors have: without them the root crumb stands in the title's
      // place.
      withHeader
      headerProps={{
        headerLabel: t("Common:SelectFolder", {
          defaultValue: "Select folder",
        }),
        onCloseClick: onFinish,
        isCloseable: true,
      }}
      withSearch
      withBreadCrumbs
      withoutBackButton
      withCancelButton
      withFooterInput
      withFooterCheckbox={false}
      onCancel={onFinish}
      onSubmit={onSubmit}
      getIcon={getIcon}
      getIsDisabled={getIsDisabled}
      currentFolderId=""
      rootFolderType={FolderType.USER}
      disabledItems={[]}
      filterParam="ALL"
      submitButtonLabel={t("Common:SaveButton", { defaultValue: "Save" })}
      cancelButtonLabel={t("Common:CancelButton", { defaultValue: "Cancel" })}
      descriptionText=""
      footerCheckboxLabel=""
      footerInputHeader={t("Common:FileName", { defaultValue: "File name" })}
      currentFooterInputValue={stripExt(defaultName, extension)}
      getFilesArchiveError={() => ""}
      currentDeviceType={currentDeviceType}
    />
  );
};

export default SaveDialog;
