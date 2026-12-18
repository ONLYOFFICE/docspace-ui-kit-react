# ONLYOFFICE Apps screens: layout guide

How the real ONLYOFFICE Apps screens are put together from this kit, measured
from 93 screenshots of the product (desktop 1440x900, tablet 768x1024, phone
375x812; light theme, fake data). The
portal renders them on mocked data in the client's design-reference
Playwright specs, so every picture shows the same people, rooms and files. The
pictures themselves are in the project under `screenshots/` - open the one
closest to what you are building (index at the end). Sizes are read off the
images and are approximate; component defaults win over these numbers, and
colours below are for orientation - use the components and theme tokens, not
hex values.

## App shell

```
+--------------+------------------------------------------------------+
| Article      | Section header (69px): title, actions, info toggle   |
| 252px        +------------------------------------------------------+
| nav          | toolbar (32px): + New | FilterInput search | filter  |
|              |                 sort | view                          |
|              | table / tiles / settings column                      |
|              |                                                      |
| Dev Tools    |                                    [Info panel 400px]|
| user footer  |                                                      |
+--------------+------------------------------------------------------+
```

- **Left navigation (`Article`)**: 252px wide, light grey surface (`#F8F9F9`),
  1px right border (`#ECEEF1`), 20px side padding. Top row 24px: `PortalLogo`
  (24px tall) + collapse `IconButton` (20px, stroke `#A3A9AE`), 22px above the
  first item. Items 36px tall with no gap between them, padding 0 12px: 16px
  icon (`#657077`) + 8px gap + 13px/600 label (`#555F65`); the active item is
  a grey pill (radius 3px) with accent icon and label; sub-items indent 24px
  (padding-start 36px). Group captions ("Apps") 12px/600 `#555F65` in a 28px
  row, padding 8px 12px 4px, 16px above. `Badge` "BETA" as a violet pill
  (11px/800, `#533ED1`); an unread counter on an item is the same `Badge` in
  the accent colour. Desktop uses the 16px **Navigation** icons. Footer: a 40px
  "Developer Tools" bar (padding 12px 16px, radius 6px, accent at 15%, 12px/600
  `#555F65`), then a 73px user block on `#F3F4F4` with a top border, padding
  16px 20px - `Avatar` size `base` (40px), 12px gap, name 13px/600, and a
  `ContextMenuButton` in `#A3A9AE` (its menu opens upward).
- **Tablet (768)**: the panel collapses to 60px - the collapse toggle (no
  logo), then icon-only items 40x40 on a 44px step with the 20px icon set, in
  the tree's order and gaps; the active item is `#DFE2E3`; an unread counter
  becomes an 8px accent dot on the icon. The Developer Tools bar and the user
  block shrink to an icon and an `Avatar`
  (`screenshots/130-tablet-rooms-list.png`).
- **Mobile (375)**: no panel. A 48px top bar, padding 0 16px, no border:
  burger (20px), logo (24px tall, centred), `Avatar` 32px
  (`screenshots/135-mobile-rooms-list.png`). The burger slides the full tree
  in from the left over a dimmed page, with the Developer Tools bar at its
  foot (`screenshots/138-mobile-navigation-open.png`).
- The tree, exactly as the owner sees it with Rooms open
  (`screenshots/12-rooms-list.png`). Copy it as written - entries,
  order, nesting and the gaps between groups - rather than from memory:

  ```
  [logo]                         [collapse]
  Home
  Apps                           (group caption)
  Files
  Rooms                          (active)
      Recent files
      Favorite files
      Templates
                                 (12px gap)
      Archive
      Trash
                                 (30px gap)
  Forms
  Encrypted rooms
  AI Chat
  ...
  [Developer Tools            >]
  [avatar] Emma Carter          [...]
  ```

  People is not in this tree. Only the open app shows its sub-items:

  | App open        | Sub-items                                             | Picture                 |
  | --------------- | ----------------------------------------------------- | ----------------------- |
  | Files           | Shared with me, Recent files, Favorite files, Trash   | `109-form-context-menu` |
  | Forms           | Recent files, Favorite files, Templates, (gap), Trash | `17-forms-section`      |
  | Encrypted rooms | Archive                                               | `25-private-rooms`      |
  | AI Chat         | Agents, Skill sets, Knowledge bases                   | `26-ai-rooms`           |

  Which entries appear depends on the role and on the apps enabled in
  Settings > Apps: a User has no Templates
  (`screenshots/121-viewer-rooms-list.png`), so check the screenshot of the
  role you are drawing.

- People and Settings swap the tree for a "Back" item plus a flat list of
  their sections, same item styles. People is Back, (gap), Members, Groups,
  Guests, with **no** Developer Tools bar above the user block
  (`screenshots/30-people-members.png`). Settings as the owner of a Community
  edition portal sees it (`screenshots/49-settings-security-audit-trail.png`),
  each entry with its file in the **Navigation** icon group:

  ```
  [logo]                         [collapse]   article-hide-menu-icon.react.svg
  Back                                        arrow-left.react.svg
                                 (gap)
  Customization                               catalog-settings-common.svg
  Security                                    catalog-settings-security.svg
  Backup                                      catalog-settings-data-management.svg
  Restore                                     catalog-settings-restore.svg
  Integration                                 catalog-settings-integration.svg
  Data import                                 catalog.import.react.svg
  Storage management                          catalog-settings-storage-management.svg
  AI settings                                 AI.svg
  Apps                                        catalog.devtools-plugin-sdk.react.svg
  Workspace deletion
  Upgrade                                     gift.react.svg
  ...
  [Developer Tools            >]              catalog.developer.react.svg, arrow.right.react.svg
  [avatar] Emma Carter          [...]
  ```

  Developer Tools (`screenshots/74-devtools-api-keys.png`): Back, then
  Overview (`catalog-settings-integration.svg`), Embed SDK
  (`catalog.devtools-javascript-sdk.react.svg`), Plugin SDK
  (`catalog.devtools-plugin-sdk.react.svg`), Webhooks
  (`catalog.devtools-webhooks.react.svg`), OAuth 2.0
  (`catalog.devtools-oauth.react.svg`) when the portal has OAuth enabled
  (`screenshots/73-devtools-oauth.png`), API keys
  (`catalog.devtools-api-keys.react.svg`); no Developer Tools bar.

- **Content** starts 20px right of the nav (x=272) with a 20px right gutter.

## Section header

- Height: desktop 69px, tablet 61px, mobile 53px (padding 0 16px).
- Title: `Heading`, bold - 18px on desktop and mobile, 21px on tablet. Inside a folder or room, `Navigation`: back
  arrow, title, caret, `ContextMenuButton`.
- Right side: a light-blue "AI Chat" button (32px, padding 6px 10px, radius
  6px, the buttons colour at 10% behind 13px/600 text in the buttons colour,
  16px AI Chat icon) and, on desktop only, the info-panel `IconButton` toggle
  (16px, `#A3A9AE`) at the far right edge.
- The header changes with the page; draw the one its screenshot shows:

  | Page                                                   | Header differs by                                                     | Pictures   |
  | ------------------------------------------------------ | --------------------------------------------------------------------- | ---------- |
  | People                                                 | no AI Chat button, info toggle only                                   | 30-32, 107 |
  | Settings, Developer Tools                              | no AI Chat button and no info toggle                                  | 40-74      |
  | Encrypted rooms                                        | an encryption notice in place of the AI Chat button                   | 25         |
  | Trash                                                  | a `ContextMenuButton` and a "deleted after 30 days" pill by the title | 20, 27     |
  | Templates, Agents, Encrypted rooms, empty My documents | a "+" `IconButton` after the title                                    | 24-26, 124 |
  | Public room                                            | a globe icon and a "Share room" button                                | 16, 98     |

## Lists: toolbar + table

- Toolbar 32px: primary `MainButton` / `Button` "+ New", "+ New room",
  "+ Invite" (32px, accent blue), then `FilterInput` (search fills the width),
  then three 32px square `IconButton`s - filter, sort, view switch - 8px gaps
  (1px `#D0D5DA` border, radius 3px, icons `#A3A9AE`). Tablet drops the view
  switch; mobile drops the "+ New" button too and uses a 48px round accent
  button 16px from the bottom-right corner instead (`FloatingButton` in
  `MainButtonMobile`). Its menu is a white sheet above the button, which turns
  into a minus: the create items, then an accent block with "Upload files"
  at the bottom (`screenshots/139-mobile-new-menu.png`).
- Where the user cannot create, there is no "+ New" and the search starts at
  the content edge: Archive, Trash, Favorites, Guests, a group's members and
  any read-only room (19-21, 27, 32, 107, 121-123). People lists have two
  icon buttons, filter and sort (30-32); the Virtual Data Room has the filter
  only (15, 99).
- In the approved Forms design (see **Forms section**) Forms and Rooms add a
  groups row, which no screenshot shows. It sits 16px under the toolbar
  (34px): the selected group ("All spaces": accent at 15%, accent 13px/600
  text, radius 6px, padding 7px 12px), "+ Add group" (`#F8F9F9`, `#657077`
  text and plus) and, on the right, a 40x30 group-settings button
  (`#F8F9F9`, radius 3px, `#A3A9AE` icon).
  The list or tiles begin 13px under it.
- Lists are a `DataTable` (the deprecated `TableContainer` / `TableHeader` /
  `TableRow` are kept for compatibility only; never draw a design on them):
  header labels 12-13px semi-bold grey with column resize ticks and a
  settings gear at the end; rows 48px with a 1px light divider. First cell: 32px file icon / `RoomLogo` +
  the name as `Link` (page type, 13px, weight 600, the text colour). Every
  other cell is `Text` at 12px, weight 600, grey (`#A3A9AE`, the theme's
  table side colour) - numbers, ids and dates alike; a date carries its time
  (`11/15/2026 4:08 PM`). A person column (Owner, Author) in a file or room
  list is **not** a 32px avatar with a dark name: it is a 16px `Avatar` - the
  person's photo, or `isDefaultSource` for the grey silhouette, never
  initials - 8px before the name in the same 12px grey `Text`. A People list
  draws Type as a dark drop-down with a 16px role icon (`User ▾`, 30).
  Tables on Settings and Developer Tools pages (44, 48, 49, 71, 72, 74) are
  darker than file lists: the name is always dark, and so is every cell of
  the login history and the audit trail. Other columns are `#657077`
  (metadata templates, Plugin SDK) or the usual grey (webhook URLs, API key
  dates and permissions). API keys put a 16px `Avatar` before a dark name,
  webhooks a dark name alone, and the Plugin SDK list a 32px `Avatar`.
  Row end: quick action (link, star) + `ContextMenuButton`. Hover and
  selection paint the full row light grey; selecting rows replaces the
  **section header** at the top of the page with `TableGroupMenu`, and the
  table header stays (101, 102, 106).
- On a tablet and a phone the table becomes rows (`RowContainer` / `Row`):
  32px icon or `RoomLogo`, the name 15px semi-bold with the date in 12px grey
  under it, no columns; a tablet keeps the quick actions (share, link) before
  the `ContextMenuButton` (130-132, 135-137).
- The tile view uses `FileTile` / `FolderTile` / `RoomTile` in a
  `TileContainer`; `Tag`s on rooms are outlined grey.
- Files, Rooms and Forms show a strip of create tiles above the toolbar, and
  so do rooms and folders the user can write to (13-16, 18): the kit's
  `QuickActions`. Forms has Form space, Space template and AI Chat (17); the
  approved Forms design adds Template gallery and a close control
  (`onClose`), which no screenshot shows. Tiles `#F8F9F9`, radius
  12px, 8px apart, 4px between icon and 13px label. Desktop: 184x147, padding
  22px, 81x75 icons, tiles centred, 23px under the header. Tablet and mobile:
  184x120 (mobile 152x120), padding 12px, 48x45 icons, the strip spans the
  content edge to edge with 0 16px inside and the tiles start at the left, 4px
  under the header. The toolbar starts 26px below the strip. With the info
  panel open the tiles start at the left and the last one is cut off
  (93-99). Read-only roles do not see it.

## Forms section (approved reference)

The Forms page as approved on 25 November 2026 against production; the three
screens (1440, 768, 375) are on the Figma canvas named "Forms page" (in Russian).
`screenshots/17-forms-section.png` is the list view of the same page, without
the groups row and the space tiles below.

- Order: header, `QuickActions`, toolbar, groups row, space tiles (above).
- **Space tile** (Room Thumbnail spec): height 104px (production draws 106px),
  padding 16px on every side, 1px `#D0D5DA` border, radius 12px, white. Header
  row 40px: `RoomIcon` 32px (radius 6px, white initials, globe badge for a
  public space), 12px, the name 15px/600/20px on at most two lines then an
  ellipsis, a pin (`#A3A9AE`, 24x32 hit area) on pinned spaces, and a
  `ContextMenuButton`. `Tags` at the bottom; tags that do not fit collapse
  into "+N". A counter `Badge` (11px/800) sits on the top-right corner with a
  2px white ring - accent, or `#A3A9AE` when the space is muted.
- Grid gap 16px: desktop (1440) 3 columns, tablet 2, mobile 1 full width.
- States are interactive, not drawn: hover `#F3F4F4`; the name underlines on
  its own hover; hovering the logo swaps it for a checkbox on a white 32x32
  plate; selected keeps the checkbox checked on `#F3F4F4`; keyboard focus adds
  an accent border.
- The Forms navigation item carries the sum of unread updates of the spaces
  that are not muted.

## Menus

- **A menu of actions is never a hand-built `DropDown` of `DropDownItem`s**,
  though it looks the same. Rows, tiles, `Navigation` and `Article` draw
  their own `ContextMenu` from `contextOptions` / `getContextModel` /
  `getActions`; a lone three-dot button is `ContextMenuButton` with `getData`;
  any other action menu is `ContextMenu` with `model`. `DropDown` is for
  picking a value.
- `ContextMenu` is as wide as its longest label (about 160px for a file,
  184px for a room, 210px for the profile menu), white, radius 6px, soft
  shadow; items 36px with a 16px icon + 13px semi-bold label; submenus carry a
  chevron and open to the right, or to the left near the window's edge
  (`screenshots/100-file-context-menu-share.png`). Separators split the
  groups; copy the order from the menu's own screenshot:

  | Menu                 | Groups, separated by /                                                                                                                                     |
  | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | File (100, 109)      | Select, Edit, Preview (a PDF form: Select, Fill, Edit) / Ask AI / Share, Move or copy, Download, Rename / Mark as favorite, Block, More options / Delete   |
  | Room (96)            | Select, Open / Pin to top, Disable notifications / Edit room, Invite people, Copy shared link, More options / Leave the room, Move to Archive, Delete room |
  | File as Viewer (125) | the same groups, holding only the actions the role has, plus File info at the end                                                                          |
  | + New (145, 146)     | Document, Spreadsheet, Presentation, PDF Form (submenu), Folder / Upload files, Upload folder                                                              |

- The "+ New" menu opens under its button, left-aligned with it, with the
  first item focused (`screenshots/145-files-new-menu.png`). On a phone a
  row's menu is a bottom sheet: the item's icon and name as its header, then
  the same groups full width (`screenshots/140-mobile-file-context-menu.png`).

- `DropDown` lists with descriptions (user types): ~354px wide, 66px items -
  13px semi-bold title + 12px grey description; the current item is grey.
  User type and access pickers are `AccessRightSelect`.

## Panels and dialogs

- **Info panel**: docked on the right, 400px, full height, left border, no
  backdrop. Header "Info" 20px bold + close; centred `Tabs` (accent
  underline): Contacts, History, Details, Metadata for a room (93-95);
  Share, History, Details, Metadata for a file (101, 102); none for a
  person (106). 20px padding. Members are grouped under grey captions -
  Administration, Groups, Users, Guests. Member rows 48px: `Avatar` 32px,
  14px name, 12px grey "type | email", the room role as an
  `AccessRightSelect` on the right (plain text for the owner).
- **Side dialog** (create room, invite, share, profile edit): `Aside` 480px
  from the right over a `Backdrop`; `AsideHeader` 52px (title ~21px bold,
  close, optional back arrow); body 16px padding; sticky 72px footer with two
  equal 40px `Button`s - primary + secondary (disabled primary is pale blue).
- **Centred dialog**: `ModalDialog` ~520px, radius 6px, 52px header with
  divider.
- Notifications: `Toast` top-right.

## Settings pages

- Page title at the top: `Heading type="content"` (18px bold, the section
  header the portal draws) - not a `level`/`size` pair. `Tabs` under it
  (13-14px, active = accent blue with a 3px underline, full-width divider
  below).
- The intro under the tabs is `Text` (13px, regular) in the settings
  description colour, `var(--settings-common-description-color)` - the kit
  does not define it, so give the fallback `#657077` (`#858585` dark) - capped
  at about 700px with 12px below it. A table under it keeps its 25px of room.
- Content column capped at ~660-700px. A tab opens with a 13px grey
  description, on some pages followed by an underlined `Link` "Learn more"
  (41, 42, 44, 48, 49, 61, 62 have none), then sections with 16px bold
  headings, 1px dividers, ~30-35px vertical rhythm.
- Fields: `FieldContainer` with the label above (13px semi-bold, red asterisk
  when required), `TextInput` / `PasswordInput` / `ComboBox` 350x32, 11-12px
  grey hint below, ~20px between groups. Switch rows: `ToggleButton` + bold
  label + 12px grey description, often in a light grey card (radius 6px,
  12-16px padding). `RadioButtonGroup` 26-32px per option, `Checkbox` 24px.
- A form section ends with Save (primary) + Cancel 32px `Button`s, 8px apart;
  Save stays disabled until something changes. Several pages end otherwise,
  so copy the screenshot: Save + Restore (Welcome page, 40), Save + Edit
  (Appearance, 42), Save + Default settings + Send test mail (SMTP, 56),
  Save + Default settings (Document Service, 58), a single Create
  (Backup, 50) or Restore (52), Sync users (LDAP, 53).
- Option cards (integrations, data import, embed modes): bordered boxes,
  radius 6px, 16-20px padding, two columns of ~340px with 20px gaps.

## Empty states

- `EmptyView` centred in the content area, the illustration about 85-100px
  below the header: illustration ~100-180px, 16px bold title, 12-13px grey
  description (max ~475px). Its actions are option rows - icon tile, title,
  grey description, chevron - one per way to start (25, 26; five in 124),
  not a `Button`. The toolbar is hidden when there is nothing to filter.

## Sign-in and first-run wizard

- No app shell. A centred white card ~384px wide, radius 12px, 32px padding
  over a wavy background; 44px inputs, full-width 44px primary `Button`,
  16px vertical gaps.

## Typography and colour at a glance

- Open Sans; sizes 11 / 12 / 13 / 14 / 16 / 20px; labels and names are
  semi-bold (600), headings bold (700).
- Accent blue for primary buttons, active nav, tabs, links and toggles (from
  `currentColorScheme`); text near-black, secondary text grey, muted grey for
  table headers; light grey surfaces for the nav and cards; room logos are
  saturated letter tiles.

## Screen index

| Picture                                                        | What it shows                                                                           |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `screenshots/01-wizard-empty.png`                              | First-run wizard, empty                                                                 |
| `screenshots/02-wizard-filled.png`                             | Wizard filled: owner e-mail, password, language, time zone, licence accepted            |
| `screenshots/03-after-wizard.png`                              | Home right after the wizard; the owner's e-mail not activated yet (banner on top)       |
| `screenshots/05-email-activated.png`                           | Home after the e-mail activation link was opened                                        |
| `screenshots/06-login-page.png`                                | Sign-in page                                                                            |
| `screenshots/10-home-dashboard.png`                            | Home (Dashboard) of the owner                                                           |
| `screenshots/11-files-my-documents.png`                        | Files (My documents): one folder and six files under the create tiles                   |
| `screenshots/12-rooms-list.png`                                | Rooms list: Collaboration, Custom, VDR and Public rooms with tags                       |
| `screenshots/13-room-collaboration-contents.png`               | Collaboration room "Q4 Marketing Campaign": folders and documents                       |
| `screenshots/14-room-custom-vendor-contracts.png`              | Custom room "Vendor Contracts"                                                          |
| `screenshots/15-room-vdr-investor.png`                         | Virtual Data Room "Investor Data Room" with indexed folders                             |
| `screenshots/16-room-public-press-kit.png`                     | Public room "Press Kit 2026"                                                            |
| `screenshots/17-forms-section.png`                             | Forms: one form space in list view under Form space, Space template, AI Chat tiles      |
| `screenshots/18-form-filling-room.png`                         | Form filling room: Complete / In process folders and a PDF form                         |
| `screenshots/19-rooms-archive.png`                             | Rooms archive with the archived room "Summer Campaign 2025"                             |
| `screenshots/20-files-trash.png`                               | Trash: deleted files with their original location and the days left before erasure      |
| `screenshots/21-files-favorites.png`                           | Favorite files                                                                          |
| `screenshots/22-files-recent.png`                              | Recent files (empty)                                                                    |
| `screenshots/23-shared-with-me.png`                            | Shared with me (owner: empty)                                                           |
| `screenshots/24-rooms-templates.png`                           | Room templates (empty)                                                                  |
| `screenshots/25-private-rooms.png`                             | Encrypted rooms, empty                                                                  |
| `screenshots/26-ai-rooms.png`                                  | AI Chat > Agents, empty                                                                 |
| `screenshots/27-rooms-trash.png`                               | Rooms trash with two deleted files                                                      |
| `screenshots/30-people-members.png`                            | Members: owner, Full admin, Room admins, Users, pending invitations                     |
| `screenshots/31-people-groups.png`                             | Groups with heads of group                                                              |
| `screenshots/32-people-guests.png`                             | Guests invited to rooms by e-mail                                                       |
| `screenshots/33-profile.png`                                   | My profile: login settings and active sessions                                          |
| `screenshots/34-profile-notifications.png`                     | My profile: notification switches                                                       |
| `screenshots/35-profile-menu.png`                              | Profile menu                                                                            |
| `screenshots/40-settings-customization-general.png`            | Customization: language, time zone, welcome page, DNS                                   |
| `screenshots/41-settings-customization-document-templates.png` | Customization: document templates                                                       |
| `screenshots/42-settings-customization-appearance.png`         | Customization: appearance (colour theme)                                                |
| `screenshots/43-settings-security-access.png`                  | Security > Access: sharing links, default link type, encrypted links, password strength |
| `screenshots/44-settings-customization-metadata-templates.png` | Customization: metadata templates                                                       |
| `screenshots/48-settings-security-login-history.png`           | Security: login history                                                                 |
| `screenshots/49-settings-security-audit-trail.png`             | Security: audit trail of room, file, user and settings events                           |
| `screenshots/50-settings-backup.png`                           | Backup: manual data backup                                                              |
| `screenshots/51-settings-auto-backup.png`                      | Backup: automatic backup                                                                |
| `screenshots/52-settings-restore.png`                          | Restore                                                                                 |
| `screenshots/53-settings-integration-ldap.png`                 | Integration: LDAP                                                                       |
| `screenshots/54-settings-integration-sso.png`                  | Integration: Single Sign-On                                                             |
| `screenshots/55-settings-integration-third-party.png`          | Integration: third-party services                                                       |
| `screenshots/56-settings-integration-smtp.png`                 | Integration: SMTP settings                                                              |
| `screenshots/57-settings-integration-plugins.png`              | Integration > Plugins: Plugin SDK intro and a "Go to Plugin SDK" button                 |
| `screenshots/58-settings-integration-document-service.png`     | Integration: Document Service                                                           |
| `screenshots/59-settings-data-import.png`                      | Data import sources                                                                     |
| `screenshots/60-settings-storage-management.png`               | Storage management: disk space, quotas, statistics                                      |
| `screenshots/61-settings-ai-models.png`                        | AI settings: AI models                                                                  |
| `screenshots/62-settings-apps.png`                             | Apps: Files, Rooms, Forms, AI Arbiter, Encrypted rooms switches                         |
| `screenshots/63-settings-upgrade-bonus.png`                    | Upgrade (Community edition)                                                             |
| `screenshots/65-about-this-program.png`                        | About this program                                                                      |
| `screenshots/70-devtools-js-sdk.png`                           | Developer Tools: Embed SDK                                                              |
| `screenshots/71-devtools-plugin-sdk.png`                       | Developer Tools: Plugin SDK                                                             |
| `screenshots/72-devtools-webhooks.png`                         | Developer Tools: webhooks                                                               |
| `screenshots/73-devtools-oauth.png`                            | Developer Tools: OAuth 2.0 applications                                                 |
| `screenshots/74-devtools-api-keys.png`                         | Developer Tools: three API keys with their permissions and state                        |
| `screenshots/91-create-room-choose-type.png`                   | Create room: choose room type                                                           |
| `screenshots/92-create-room-collaboration-form.png`            | Create room: Collaboration room form                                                    |
| `screenshots/93-room-info-members.png`                         | Room info panel: members and their roles, incl. a group                                 |
| `screenshots/94-room-info-history.png`                         | Room info panel: history                                                                |
| `screenshots/95-room-info-details.png`                         | Room info panel: details                                                                |
| `screenshots/96-room-context-menu.png`                         | Room row menu (owner)                                                                   |
| `screenshots/97-room-invite-dialog.png`                        | Invite to room: by link or by e-mail with a role                                        |
| `screenshots/98-public-room-links.png`                         | Public room info: shared links                                                          |
| `screenshots/99-vdr-room-info-members.png`                     | VDR members: Room manager, Content creator, Editor, guest Viewer                        |
| `screenshots/100-file-context-menu-share.png`                  | File context menu, Share submenu                                                        |
| `screenshots/101-file-share-panel.png`                         | File Share tab in the info panel: one shared link, no users; TableGroupMenu on top      |
| `screenshots/102-file-info-panel.png`                          | File info panel                                                                         |
| `screenshots/103-people-invite-menu.png`                       | Invite to the portal: choose user type                                                  |
| `screenshots/104-people-invite-dialog.png`                     | Invite User dialog                                                                      |
| `screenshots/105-people-change-type.png`                       | Change user type: the Type column's dropdown                                            |
| `screenshots/106-people-profile-info.png`                      | Profile info panel of a Room admin                                                      |
| `screenshots/107-group-members.png`                            | Group "Marketing" members                                                               |
| `screenshots/108-create-group-dialog.png`                      | Add group dialog                                                                        |
| `screenshots/109-form-context-menu.png`                        | PDF context menu in My documents: Fill, Edit, Share, Move or copy...                    |
| `screenshots/110-document-editor.png`                          | Document editor opened from a room (the one picture not rendered from mocked data)      |
| `screenshots/120-viewer-home.png`                              | Home of the User Ethan Brooks, e-mail not activated                                     |
| `screenshots/121-viewer-rooms-list.png`                        | Rooms list as User: only the three rooms he was invited to                              |
| `screenshots/122-viewer-room-q4-read-only.png`                 | Room "Q4 Marketing Campaign" as Viewer: no "New" button                                 |
| `screenshots/123-viewer-forms-room-filler.png`                 | Form filling room as Form filler: no folders, only the form                             |
| `screenshots/124-viewer-files-before-email-activation.png`     | My documents of a User with e-mail not activated: empty, five create-file rows          |
| `screenshots/125-viewer-file-context-menu.png`                 | File context menu as Viewer                                                             |
| `screenshots/130-tablet-rooms-list.png`                        | Tablet: rooms list as rows, the 60px icon-only navigation                               |
| `screenshots/131-tablet-files-my-documents.png`                | Tablet: My documents                                                                    |
| `screenshots/132-tablet-room-contents.png`                     | Tablet: room "Q4 Marketing Campaign"                                                    |
| `screenshots/135-mobile-rooms-list.png`                        | Phone: rooms list, top bar with burger, floating + button                               |
| `screenshots/136-mobile-files-my-documents.png`                | Phone: My documents                                                                     |
| `screenshots/137-mobile-room-contents.png`                     | Phone: room "Q4 Marketing Campaign"                                                     |
| `screenshots/138-mobile-navigation-open.png`                   | Phone: the navigation opened from the burger                                            |
| `screenshots/139-mobile-new-menu.png`                          | Phone: the floating + button's create menu                                              |
| `screenshots/140-mobile-file-context-menu.png`                 | Phone: a file's menu as a bottom sheet                                                  |
| `screenshots/145-files-new-menu.png`                           | "+ New" menu in My documents                                                            |
| `screenshots/146-room-new-menu.png`                            | "+ New" menu in a room                                                                  |
