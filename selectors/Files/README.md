# Files Selector

A comprehensive file and folder browser selector for navigating the ONLYOFFICE Apps file system. Supports rooms, folders, files, and AI agents with breadcrumb navigation, search, and filtering.

## What It Does

- Provides a full file-system browser within a selector panel (Aside or embedded)
- Navigates through rooms, folders, and files with breadcrumb trail
- Supports tree folder roots: Recent, Favorites, AI Agents
- Handles file type filtering (documents, images, PDFs, spreadsheets, etc.)
- Supports room creation via `withCreate` + `createDefineRoomLabel`/`createDefineRoomType`
- Real-time updates via WebSocket subscriptions
- Renders in a Portal on mobile/tablet devices
- With `withHeader`, the header's close cross calls `headerProps.onCloseClick`; `onCancel` is called there only when `headerProps` has no `onCloseClick`. The footer's Cancel button always calls `onCancel`
- Supports SSR initialization with pre-fetched data
- Validates folder write access via `checkCreating` (creates and deletes a test file)
- Handles third-party storage providers
- Supports file selection with detailed info (extension, type, viewUrl)
- Lists the host's own sections, such as an outside storage, after the portal's ones via `extraSections`

## Import

```tsx
import FilesSelector from "@onlyoffice/apps-ui-kit/selectors/Files";
```

## Props

| Prop                        | Type                                                                                                                                                              | Required     | Description                                                             |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------- |
| `onSubmit`                  | `(selectedItemId, folderTitle, isPublic, breadCrumbs, fileName, isChecked, selectedTreeNode, selectedFileInfo, isInsideKnowledge, isInsideResultStorage) => void` | Yes          | Callback on submit with full context                                    |
| `onCancel`                  | `() => void`                                                                                                                                                      | Yes          | Callback to close/cancel the selector                                   |
| `getIsDisabled`             | `(isFirstLoad, isSelectedParentFolder, ...) => boolean`                                                                                                           | Yes          | Function to determine if submit is disabled                             |
| `getFilesArchiveError`      | `(name: string) => string`                                                                                                                                        | Yes          | Error message generator for archived items                              |
| `disabledItems`             | `(string \| number)[]`                                                                                                                                            | Yes          | IDs of folders that cannot be selected as targets                       |
| `isRoomsOnly`               | `boolean`                                                                                                                                                         | Yes          | Restrict navigation to rooms level only                                 |
| `isThirdParty`              | `boolean`                                                                                                                                                         | Yes          | Whether navigating third-party storage                                  |
| `currentFolderId`           | `number \| string`                                                                                                                                                | Yes          | Initial folder to open                                                  |
| `rootFolderType`            | `FolderType`                                                                                                                                                      | Yes          | Root folder type for context                                            |
| `isPanelVisible`            | `boolean`                                                                                                                                                         | Yes          | Controls visibility of the selector panel                               |
| `currentDeviceType`         | `DeviceType`                                                                                                                                                      | Yes          | Current device type for responsive behavior                             |
| `filesSettings` / `getIcon` | `FilesSettingsDto` / `TGetIcon`                                                                                                                                   | One required | File settings or icon resolver function                                 |
| `submitButtonLabel`         | `string`                                                                                                                                                          | Yes          | Text for the submit button                                              |
| `cancelButtonLabel`         | `string`                                                                                                                                                          | Yes          | Text for the cancel button                                              |
| `withBreadCrumbs`           | `boolean`                                                                                                                                                         | Yes          | Show breadcrumb navigation                                              |
| `withoutBackButton`         | `boolean`                                                                                                                                                         | Yes          | Hide the back button                                                    |
| `withSearch`                | `boolean`                                                                                                                                                         | Yes          | Enable search functionality                                             |
| `withCancelButton`          | `boolean`                                                                                                                                                         | Yes          | Show cancel button                                                      |
| `withFooterInput`           | `boolean`                                                                                                                                                         | Yes          | Show input field in footer                                              |
| `withFooterCheckbox`        | `boolean`                                                                                                                                                         | Yes          | Show checkbox in footer                                                 |
| `footerInputHeader`         | `string`                                                                                                                                                          | Yes          | Header text for footer input                                            |
| `currentFooterInputValue`   | `string`                                                                                                                                                          | Yes          | Default value for footer input                                          |
| `footerCheckboxLabel`       | `string`                                                                                                                                                          | Yes          | Label for footer checkbox                                               |
| `descriptionText`           | `string`                                                                                                                                                          | Yes          | Description text shown in the selector                                  |
| `withCreate`                | `boolean`                                                                                                                                                         | Yes          | Enable room/folder creation                                             |
| `disabledCreatePublicRoom`  | `boolean`                                                                                                                                                         | No           | Disable the Public room type in the create-room dropdown                |
| `embedded`                  | `boolean`                                                                                                                                                         | No           | Render without Aside wrapper                                            |
| `treeFolders`               | `FolderDtoInteger[]`                                                                                                                                              | No           | Tree folder structure for root navigation                               |
| `roomType`                  | `RoomType \| RoomType[]`                                                                                                                                          | No           | Filter rooms by type                                                    |
| `filterParam`               | `string \| number`                                                                                                                                                | No           | File type filter                                                        |
| `shareKey`                  | `string`                                                                                                                                                          | No           | Share key for public access                                             |
| `withInit`                  | `boolean`                                                                                                                                                         | No           | SSR initialization mode                                                 |
| `disableBySecurity`         | `string`                                                                                                                                                          | No           | Security key to disable items                                           |
| `resolveItemTitle`          | `(file: TFilesSelectorFile) => string \| undefined`                                                                                                               | No           | Title to show for a file instead of the server's, e.g. a decrypted name |
| `itemTitlesVersion`         | `number`                                                                                                                                                          | No           | Change it to redraw rows when resolved titles change                    |
| `onFilesLoaded`             | `(files: TFilesSelectorFile[], context: TFilesSelectorLoadedFiles) => void`                                                                                       | No           | Called with each loaded page of files and the room they sit in          |
| `extraSections`             | `TFilesSelectorSection[]`                                                                                                                                         | No           | The host's own sections, listed at the root after the portal's ones     |

## Usage

```tsx
import FilesSelector from "@onlyoffice/apps-ui-kit/selectors/Files";

const MoveDialog = () => {
  const handleSubmit = (
    selectedItemId,
    folderTitle,
    isPublic,
    breadCrumbs,
    fileName,
    isChecked,
  ) => {
    moveFiles(selectedItemId, fileName);
  };

  return (
    <FilesSelector
      isPanelVisible={true}
      currentFolderId={folderId}
      rootFolderType={FolderType.VirtualRooms}
      currentDeviceType={DeviceType.desktop}
      filesSettings={filesSettings}
      disabledItems={[currentFolderId]}
      isRoomsOnly={false}
      isThirdParty={false}
      withBreadCrumbs
      withSearch
      withoutBackButton={false}
      withCancelButton
      withCreate={false}
      withFooterInput
      withFooterCheckbox={false}
      submitButtonLabel="Move here"
      cancelButtonLabel="Cancel"
      footerInputHeader="File name"
      currentFooterInputValue={fileName}
      footerCheckboxLabel=""
      descriptionText=""
      onSubmit={handleSubmit}
      onCancel={handleClose}
      getIsDisabled={getIsDisabled}
      getFilesArchiveError={getArchiveError}
    />
  );
};
```

## Titles the server does not hold

The selector lists files under the titles the server sends. An end-to-end
encrypted file has an opaque one there; its name is known only to the host.
`resolveItemTitle` lets the host supply the title to show, `itemTitlesVersion`
redraws the rows when the host learns new titles, and `onFilesLoaded` tells the
host which files a page brought and which room they sit in, so it can prepare
their titles. The resolved title is also the selected file's title in
`onSubmit`. Search and sorting still use the server's titles.

```tsx
const titlesVersion = useNameCacheVersion();

<FilesSelector
  {...props}
  resolveItemTitle={(file) =>
    file.encrypted ? nameCache.get(file.id) : undefined
  }
  itemTitlesVersion={titlesVersion}
  onFilesLoaded={(files, { roomId, isInsidePrivateRoom }) => {
    if (isInsidePrivateRoom) recoverNames(files, roomId);
  }}
/>;
```

## Sections of the host

`extraSections` adds sections of an outside service to the root, after the portal's own. The host returns
their folders and files from `getItems`, and the selector draws the rows, breadcrumbs, search and loader. For a
folder or a file of such a section the selector calls the section's `onSubmit` instead of its own.

```tsx
<FilesSelector
  {...props}
  extraSections={[
    {
      id: "crm",
      label: "CRM",
      icon: <CrmIcon />,
      getItems: async ({ folderId, search, startIndex }) => {
        const { deals, total } = await loadDeals(folderId, search, startIndex);

        return {
          items: deals.map(({ id, name }) => ({ id, label: name })),
          hasNextPage: startIndex + deals.length < total,
          isSubmitDisabled: folderId === undefined,
        };
      },
      createFolder: async ({ folderId, title }) => {
        const deal = await createDeal(folderId, title);

        return { id: deal.id, label: deal.name };
      },
      onSubmit: ({ folderId }) => copyToDeal(folderId),
    },
  ]}
/>
```

- `folderId` is `undefined` at the top level of the section, and `startIndex` counts the rows already loaded.
- A file (`isFile`) and a disabled folder are greyed out and do not open. Where the selector picks files (`filterParam`), a file can be picked, also in a folder with `isSubmitDisabled`. `onSubmit` gets `files`: the picked one, with `isMultiSelect` those ticked in all folders of the section, and an empty list when the open folder is submitted. The filter itself is not applied to a section.
- Without `createFolder` the section has no "New folder" row; `isCreateDisabled` hides it in one folder.
- A rejected `getItems`, `createFolder` or `onSubmit` shows its error. A folder that failed to open returns the user to the root; a failed search or next page keeps the rows already loaded.
- The host closes the selector after `onSubmit`, as it does for the portal's folders.
- `getIsDisabled`, `onSelectItem`, `withCreate` and `onSubmit` of the selector do not apply inside a section. The section's `onSubmit` gets the footer's `fileName` and `isChecked` too.

## Key Files

| File                        | Description                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------ |
| `index.tsx`                 | Main component orchestrating rooms, files, agents navigation                         |
| `FilesSelector.types.ts`    | TypeScript definitions for all props and helper types                                |
| `FilesSelector.utils.ts`    | `getFilterParams`, the host-supplied file titles and the rows of the host's sections |
| `hooks/useFilesHelper.ts`   | Hook for fetching and managing file/folder lists                                     |
| `hooks/useRootHelper.tsx`   | Hook for root-level tree folder navigation                                           |
| `hooks/useSectionHelper.ts` | Hook loading the folders of the host's sections                                      |
| `hooks/useSelectorState.ts` | Hook managing selector state (breadcrumbs, items, selection)                         |
| `hooks/useSelectorBody.tsx` | Hook composing the Selector UI body with all props                                   |
