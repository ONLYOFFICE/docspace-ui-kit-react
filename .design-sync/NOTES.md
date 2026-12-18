# Design sync notes

Repo-specific findings for syncing `@onlyoffice/apps-ui-kit` to claude.ai/design.
Read before every re-sync.

## Setup

- Storybook shape, config at `.storybook/`. The reference build is
  `npx --no-install storybook build -c .storybook -o <repo>/.design-sync/sb-reference`
  (about 1000 stories under ~150 titles). Library build: `pnpm build` -> `dist/esm/index.js`.
- Converter runs with `--node-modules ./node_modules --entry ./dist/esm/index.js`
  and `NODE_OPTIONS=--max-old-space-size=8192`.
- First sync (2026-11-12): the user asked to build and verify everything
  locally first and approve the upload later. The project
  (`projectId` in config.json) was created empty and stays empty until then.

## Verification anchor (committed - read before step 2 of a re-sync)

- This repository departs from the skill's "verification state is never
  committed" on purpose: the repository is the source of truth, so the
  anchor of the last verified upload is committed as
  `.design-sync/sync-anchor.json` (the `_ds_sync.json` sidecar: render
  hashes, source keys and source hashes of the 123 components). The
  project's copy is not used: claude.ai/design closes on 14 December 2026,
  and nobody outside our organization can read it.
- On a re-sync, do NOT fetch the anchor with `DesignSync get_file`. Use the
  committed one: `--remote .design-sync/sync-anchor.json` for `resync.mjs`
  (or copy it to `.design-sync/.cache/remote-sync.json` where the skill
  expects that file). Only components whose sources moved since the anchor
  are graded; on an untouched checkout that is none.
- After grading and publishing, copy `ds-bundle/_ds_sync.json` over
  `.design-sync/sync-anchor.json` and commit it with the rest of the sync.
  Never refresh it before every pending grade is done: the anchor vouches
  that what it lists was verified.
- Checked 2026-11-16: the committed file equals the project's `_ds_sync.json`
  (control fields and counts), and a `resync.mjs --remote` run on a fresh
  worktree of `12442893` reported 123 unchanged, 0 changed or added, and a
  canary of two churned renders - `RoomLogoCoverDialog` and
  `TranslationProvider`, whose previews gained the `Private` string after the
  last sync. Those two are the open grades.
- Re-sync 2026-11-17 (converter from Claude Code 2.1.325, still `keyRecipe`
  7): 123 unchanged, the same two canaries, now graded - RoomLogoCoverDialog
  all `match` (against full-viewport reference shots), TranslationProvider
  Default `close` (its `play` clicks "Deutsch"; previews stay English),
  Without Translations `match`. Uploaded; the anchor here was refreshed from
  the uploaded `_ds_sync.json`.
- Re-sync 2026-12-04 (converter from Claude Code 2.1.335, still `keyRecipe`
  7; local build and grading only, nothing uploaded): 7 unchanged (the
  error pages), 116 changed - the kit's sources moved a lot since the anchor
  (`components/` and `locales/en` among them), so every one was re-graded
  from fresh sheets. Result: 587 stories `match`, 41 `close`, 0 `mismatch`;
  the closes follow the conventions below. Four owned previews changed to get
  there (ImageEditor, OperationsProgressButton, new ErrorBoundary and
  TranslationProvider - see Fixes). The anchor here was refreshed from that
  run's `ds-bundle/_ds_sync.json`, which therefore vouches for a build the
  artifact does not hold yet: it was not published, because this sync's
  publish step is refused for anyone but the artifact's owner. The next
  publish sends those 116 components.
- Re-sync 2026-12-18 (converter from Claude Code 2.1.352, still `keyRecipe`
  7), after release/v4.1.0 merged: 112 unchanged, 6 changed
  (InfiniteLoaderComponent, ModalDialog, NavMenu, Section, SelectionArea,
  TableGroupMenu), DataTable added, the five deprecated Table components
  removed (titleMap null), and LoaderWrapper / TranslationProvider /
  RoomLogoCoverDialog as the render-churn canary. All graded: no mismatch;
  the closes are play-only end states. Published by the repo's own
  `design-system-publish`, not by the skill's publish step (its layout does
  not know the asset groups); the anchor was refreshed from this run.
- Upload only what changed. On an anchored re-sync, write the shared files
  (bundle, CSS, styles, README, guidelines, fonts, `_vendor/`) and only the
  `components/` and `_preview/` files of the components the verdict lists in
  `upload.components`, then the sentinel and `_ds_sync.json`. The user asked
  for this on 2026-11-17: re-sending 120 unchanged components costs time and
  changes nothing, because the anchor's render hashes already prove the
  project holds those exact bytes. `upload.deletePaths` still goes in
  verbatim.
- A different converter version may change `keyRecipe` (now 7); the diff then
  falls back to render hashes, and more components may come up for grading.

## Fixes

- [GENERAL] Decorator bundle fails: `.storybook/mocks/handlers/portal.ts`
  imports `*.svg?raw`, which the converter's esbuild has no loader for, so the
  Storybook decorators never wrap previews. Fix: explicit `cfg.provider`
  (TranslationProvider -> ThemeProviderComponent), mirroring the decorator in
  `.storybook/preview.tsx`. Its data (translations Map, light theme, light
  colour scheme, brand lookup) lives in `.design-sync/preview-context.mjs`,
  bundled through `cfg.extraEntries` and referenced with `$ref`.
- [GENERAL] Story titles that differ from export names are mapped in
  `titleMap` (Circle -> CircleSkeleton, Filter -> FilterInput, ...).
- [GENERAL] `.design-sync/overrides/story-imports.mjs` (fork, declared in
  `libOverrides`) teaches preview compiles what the repo's Vite setup does:
  - plain `*.svg` imports compile through svgr (`exportType: default`, ref,
    titleProp, no svgo - the `vite-plugin-svgr` options in
    `.storybook/main.ts`); `?url` stays a data URL, `?raw` is text. Without
    it about half the previews threw "tag name ... data:image/svg+xml".
    `@svgr/core` is reached via `realpath(node_modules/@svgr/rollup)` - pnpm
    does not hoist it.
  - component folders are kebab-case, so `import { DropDown } from "."`
    (-> `drop-down/index.tsx`) maps to the export ignoring case and dashes;
    otherwise the story renders a second source copy ("Element type is
    invalid").
  - imports into `utils|hooks|context|enums|constants|providers` that the
    repo-root `index.ts` re-exports (checked against each `<dir>/index.ts`)
    use the shipped bundle - a source copy broke `EmailSettings` instanceof
    checks in EmailInput. The repo-root `index.ts` counts as the barrel.
  - `@vueless/storybook-dark-mode` -> `useDarkMode() === false` (light).
  - the `fn(impl)` stub calls through to `impl` (TableBody's
    `fetchMoreFiles: fn(async () => {})` needs the promise).
  - eager `import.meta.glob("dir/*.ext", { query, import: "default",
eager: true })` is expanded to static imports (RoomLogoCoverDialog).
- `storyImports.bundle: ["components/room-logo/RoomLogo.tsx"]` - the story
  imports `RoomLogoPure`, which the root barrel does not export.
- Excluded via `titleMap: null`:
  - portal-coupled modules, not in the root barrel and needing a live portal
    (docs/public-api.md): AI Chat/Settings, Files/Rooms/Forms sections,
    Document Editor, the six data-driven selectors, ApiProvider;
  - `Samples/*` (whole demo apps, not components);
  - sub-components with no root export: ArticleItem, GroupMenuItem,
    TableHeaderCell, TableSettings, TilesSkeleton;
  - the deprecated `Table` (TableContainer, TableHeader, TableBody,
    TableRow, TableCell). It stays in the package for compatibility, but
    the design system shows `DataTable` only, so a design never picks it.

## Grading conventions (learned in the solo phase)

- [GENERAL] Reference shots are cropped to the story root and are often much
  smaller than the 900x700 preview shots, so the sheet scales them up. Compare
  sizes from `raw/` PNG dimensions, never from the sheet.
- [GENERAL] Many stories have `play` functions that click, type or focus.
  The reference captures the state after `play`; previews never run it. A
  focus ring, a typed value or a validation error that only `play` produces
  is a reference artifact: grade the component's render and say so in the
  note. If the play state is the whole point (a stateful error demo), grade
  `close` with that reason.
- [GENERAL] Overlays opened only by `play` (ModalDialog) render as a bare
  trigger button. Own the preview and force the open arg (`visible: true`)
  in the copied `compose()`, and set `cardMode: "single"`. The reference then
  shows only a backdrop band (fixed content falls outside the crop): judge
  the open dialog on its own.
- Story assets under Storybook's `staticDirs` (`/static/...`, e.g. Avatar's
  `/static/@.react.svg`) do not exist outside Storybook. Grade `close` with
  that reason; do not fake the asset.
- [GENERAL] Two copies of react-i18next: a story calling `useTranslation`
  under the bundle's `TranslationProvider` rendered raw keys
  (TranslationProvider Default). Fixed in the fork: story-side
  `react-i18next` resolves to `window.AppsUiKit.__dsReactI18next`, which
  `preview-context.mjs` re-exports from the bundle. The story's `./i18n`
  import shims to the root namespace via
  `storyImports.shim: ["providers/translation/i18n.ts"]`.
- [GENERAL] Lists/calendars opened only by `play` (AccessRightSelect
  CssCustomization, ComboBox WithOptionDescriptions, DatePicker
  FutureDatesOnly): the owned preview wraps just that story in an
  `openOnMount(Story, selector)` helper that clicks the trigger once after
  mount. Other stories stay generated-equivalent.
- [GENERAL] RTL stories set `globals.direction: "rtl"`, which flips the whole
  Storybook page; the preview provider is fixed LTR, so a fixed-width RTL
  component sits at the opposite edge. Framing only - grade the component.
- ToggleButton `right-to-left` is skipped: no root content in Storybook either
  (absolutely positioned label with no intrinsic size inside a bare `dir`
  div).
- PasswordInput CustomValidation / WithPasswordGenerator: the requirements
  tooltip opens only from typing (internal `displayTooltip` state, no prop) -
  graded `close`.
- Calendar Locale Examples is 868px tall; the 700px capture crops the last two
  calendars. Cosmetic; a `viewport` override would re-grade Calendar.
- `cardMode` overrides were applied as `package-validate` suggested
  (`[GRID_OVERFLOW]`: `wide` -> `column`, `escape` -> `single`).
- [GENERAL] Story-local `*.stories.module.scss` / `*.stories.scss` compiled
  to empty modules, so 13 story scenes lost their page background, cards and
  private `--<x>-story-*` tokens (Aside, Navigation, Row, NavMenu, ...). The
  fork compiles them with the repo's `sass` (`local-css` for modules, `css`
  otherwise); the output lands in `_preview/<Name>.css`.
- [GENERAL] `cardMode: "single"` wraps the story in `.ds-single`, which has
  `transform: translateZ(0)` and so is the containing block for
  `position: fixed` content. Fixed layers are inset by its 24px padding, and
  when the only child is fixed the wrapper is 0px tall (MainButtonMobile's
  `bottom: 24px` button landed above the card). The template is emitted by
  `lib/emit.mjs`, which must not be forked: give such a preview a tall box in
  its owned `.tsx` (MainButtonMobile: `minHeight: 640`), otherwise grade the
  inset `close` (Aside, Backdrop).
- [GENERAL] Open-on-mount helpers: some overlays attach listeners after
  mount (react-tooltip in HelpButton ignored a click in the first effect -
  300ms delay works); multi-step sequences (ContextMenu Dynamic Model) should
  advance on DOM changes (MutationObserver), not fixed timers.
- Owned previews that open a play-only overlay: AccessRightSelect, ComboBox,
  DatePicker, ContextMenu, DropDown, HelpButton, LinkWithDropdown, MainButton,
  Aside, Backdrop, ImageEditor (replays the upload), ModalDialog.
- Dropzone Loading: graded `close` because of a COMPONENT defect - the
  spinner (`.dropzoneLoader`, absolute 50%/50%) has no positioned ancestor
  (`.dropzoneWrapper` lacks `position: relative`), so in Storybook it centres
  on the page, outside the box. The preview cell is positioned and shows it in
  the box. Fix belongs in `components/dropzone/Dropzone.module.scss`.
- ImageEditor: all `match` since 2026-12-04 (the reference now draws the SVG
  picture). Its owned preview replays the upload through
  `input[type="file"]`; it used `#customFileInput`, an id the component no
  longer sets, and silently showed the URL picture with no zoom row. Owned
  replays that select by id or class break this way when the component drops
  the hook.
- [GENERAL] Story imports of a COMPONENT's own `*.module.scss` (Card's
  `styles.connectedStatus`, Portal) got an empty map. Rollup drops unused keys
  from the shipped JS map, but the rules ship in `_ds_bundle.css`; the fork
  reads every `dsui-<Name>-module__<local>--<hash5>` class from
  `dist/esm/<path>/index.css` and exports that map.
- [GENERAL] Component-file mapping in the fork is case-insensitive under
  `components/` (`./Snackbar` -> `SnackBar`) and follows the barrel's
  renames (`export { default as FilterInput } from "./filter"`). Without it
  SnackBar and FilterInput rendered unstyled source copies.
- [GENERAL] Previews ignore `parameters.layout: "centered"`; auto-fill grids
  under it lay out differently (RoomLogo). Framing only.
- TwoStateToggle Right To Left: the thumb direction comes from the theme's
  `interfaceDirection`; the preview provider is LTR for the whole page, and an
  RTL provider per story would flip every other story in a grid card. Graded
  `close`.
- OperationsProgressButton and Toast: owned previews (fixed bottom-right
  button in a `minHeight` box; Toast clicks the story's first trigger after
  300ms). OperationsProgressButton Completed Operation is `close` - autoHide
  slide-out caught mid-animation. Since 2026-12-04 its "With cancel cross"
  story is wrapped in `focusCancelOnMount` (focuses
  `[data-testid="floating-button-close-icon"]` after 300ms): the cross shows
  only on focus, which the story's `play` gives it.
- Toast: compare may photograph the Default story before the owned
  preview's 300ms click, so the sheet shows only the trigger. A capture at
  500ms shows the toast identical to the reference; grade from that.
- ErrorBoundary Default and TranslationProvider "Language switch": owned
  previews since 2026-12-04 click once ~100ms after mount (`button`,
  `input[value="de"]`), as the stories' `play` does, so the cards show the
  fallback page and the German labels. This replaces the earlier
  TranslationProvider `close` ("previews stay English").
- RoomType "All room types" (nine rows, ~814px) and Calendar Locales run past
  the 700px capture: `close`. A `viewport` override would make them match
  (it re-grades the component).
- FilterInput "Rooms listing" `close`: FilterBlock shows a rooms skeleton for
  a fixed 500ms, and the capture fires before it ends. Its two filter-panel
  stories are `close` too: the preview shows the panel open (the story's
  OpenOnMount), the reference the closed bar after `play` applies it.
- Aside closed stories: the off-screen panel's edge shows in the right 24px
  of the single card (positioned against `.ds-single`) - `close`, inset
  convention. RowContent "Right to left" `close` - fixed-LTR provider.
- Full-viewport reference shots of animated loaders (AppLoader) need
  `reducedMotion: 'reduce'` and `animations: 'disabled'`, as compare uses;
  a plain screenshot catches the loader mid-cycle.
- StatusMessage Toggle Visibility / Message Swap / Quick Change: end states
  reachable only through `play` - `close`.
- Component defects found while grading (not preview faults):
  - Dropzone: `.dropzoneWrapper` lacks `position: relative` (above).
  - RoomType: fixed by 2026-12-04 - the open-state border now falls back to
    `--color-scheme-main-accent`, then `$light-blue-main`.
  - ColumnarInfoBar: the close cross is invisible in every variant but
    `page` (`.closeBtn` is 12px plus 16px padding and the svg does not
    paint) - on both sides. Fix belongs in
    `components/columnar-info-bar/ColumnarInfoBar.module.scss`.
  - HelpButton "Word as the anchor": the story's `play` fails in the
    reference build (it clicks before react-tooltip binds its listeners), so
    the reference shows no tooltip; graded `match` on the owned preview.
    Story fix belongs in `components/help-button/HelpButton.stories.tsx`.
  - MainButton "Items with descriptions": in Storybook the menu stays at the
    button's 210px (its Scrollbar goes `trackXVisible`) and the story's own
    `play` assertion fails; the preview shows the 354px menu the story
    describes. Graded `close`; look at components/context-menu and
    components/scrollbar.
  - RoomLogoCoverDialog "Room with a logo" (suspected): the selected icon cell
    is blank - `var(--icon-hover-color)` is set by SelectIcon only when
    `currentColorScheme` is passed. The cropped reference cannot confirm.
- [GENERAL] A component `*.module.scss` with no shipped CSS (story-only:
  `Portal.module.scss`, which Portal.tsx never imports) or a Storybook
  helper's module (`.storybook/utils/RenameField.module.scss`, the tiles'
  Renaming State icon) is compiled with sass as `local-css` by the fork.
- [GENERAL] HARNESS PATCH, lost on every re-stage of `.ds-sync/`: the compare
  reference server `.ds-sync/storybook/http-serve.mjs` had no `.svg` MIME
  type, so `*.svg?url` images in the REFERENCE rendered as broken `<img>`
  (EmptyScreenContainer, likely ImageEditor). Re-apply after copying the
  scripts: add `'.svg': 'image/svg+xml'` (and woff/woff2) to its `MIME` map.
- AppLoader: owned preview, `minHeight: 652` box (fixed loader at
  `top: 35%` in the single card). Css Customization `close` - 24px inset.
- RowsSkeleton / CircleSkeleton / RectangleSkeleton `[RENDER_THIN]` are
  validator false positives: skeletons have no text; both sides paint.
- HelpButton / MainButton `[RENDER_THIN]` (0px measured height) are benign
  too: single-card owned previews whose open overlay is `position: fixed`,
  so the measured wrapper collapses. The render check still counts them
  clean and their grades carry.
- InfiniteLoaderComponent Right To Left `close` - same fixed-LTR provider
  cause as TwoStateToggle.
- [GENERAL] Stories whose only content is `position: fixed`
  (MainButtonMobile, AppLoader, Aside, Backdrop, OperationsProgressButton,
  Portal) photograph BLANK on the reference side: compare crops to the story
  root. Grade them against a full 900x700 viewport shot of
  `sb-reference/iframe.html?id=<id>&viewMode=story`.
- [GENERAL] DropDown re-measures its direction only on resize. Storybook's
  iframe fires a resize after load (menus near the bottom flip above the
  trigger); previews do not. Owned open-on-mount previews that need the flip
  dispatch `window` "resize" ~50ms after opening (MainButtonMobile).
- Owned previews with a `minHeight: 652` box for the single card: Aside,
  Backdrop, ContextMenu, HelpButton, MainButton, AppLoader, Portal,
  OperationsProgressButton (MainButtonMobile: 640).

## Re-sync risks

- DataTable has an owned preview (`previews/DataTable.tsx`) that replays the
  `play` of Default, Rows And Menus, Index Editing, Virtualized and Infinite
  Scroll through the DOM (`replayOnMount`, by `data-table-*` test ids and
  button text). Virtualized starts at 30ms so the 200ms fast-scroll hold
  (`DATA_TABLE_FAST_SCROLL_HOLD`) ends before capture - if that constant
  grows, the story captures skeletons. Infinite Scroll matches only while the
  capture lands inside the story's 600ms fake-server delay. Five stories are
  1520px tall in Storybook; the 700px capture grades rows 1-13 (no viewport
  override). The card is `cardMode: "column"` (`[GRID_OVERFLOW]`).
- Owned previews do not pick up story exports added later: ModalDialog's
  missed LongContent, LongContentAutoMaxHeight and ContentChangesWhileOpen
  until 2026-12-18 (the last needs `openOnMount`: its template ignores
  `visible`). After a story file gains exports, check its owned preview.
- The skill's `artifact-layout.mjs` checks the README header against the
  skill's own layout, not the one `artifact/build.mjs` publishes. Paths in
  `conventions.md` must name the published files (`components/bundle.css`,
  `components/<Name>/README.md`, `components/<Name>/<Name>.d.ts`,
  `components/index.d.ts`, `tokens.json`, `screens.md`).

- A git worktree nested in this checkout (`.claude/worktrees/...`, left by
  another session) breaks `pnpm build`: `scripts/check-dist.mjs` walks the
  whole tree, counts the worktree's `"use client"` sources and fails with
  "missing from N built module(s)" on paths under `.claude/worktrees/`. The
  dist itself is fine. Remove the stale worktree (`git worktree list`) before
  building. Storybook's `stories` globs are rooted, so the reference is not
  affected.

- `.design-sync/overrides/story-imports.mjs` is a fork of the converter's
  `lib/story-imports.mjs`. A converter update can change the stock module;
  diff the fork against the new stock copy and re-apply the `FORK
(apps-ui-kit)` blocks. Any fork edit clears EVERY grade (global contract) -
  budget a full re-grade. As of 2.1.335 the stock module has gained CSF
  factories (`definePreview`) and a fuller storybook-API stub; the fork has
  neither and was left as is (the repo uses no `definePreview`). Re-base it
  the next time a full re-grade happens anyway.
- The `.svg` MIME patch in `.ds-sync/storybook/http-serve.mjs` is lost on
  every re-stage of `.ds-sync/` (see above). Without it the reference shows
  broken images and ImageEditor / EmptyScreenContainer grade falsely.
- 21 owned previews in `.design-sync/previews/` copy the generated
  `compose()` and replay `play` steps by selector / text / timer
  (`openOnMount`, clicks after 300ms, MutationObserver sequences). They
  shadow story edits: when a `[STORY_CHANGED]` names one, update it by hand.
- `[STORY_CAP]`: compare grades only the first 6 stories per component; the
  tail stories of ~40 components were never individually graded.
- Accepted `close` grades (play-only end states, 24px single-card inset,
  fixed-LTR provider for RTL stories, Avatar's `/static/` icon, Dropzone and
  RoomType component defects) are listed above - re-check them if the
  component changes.
- `preview-context.mjs` imports `dist/esm/index.js`, the locales and
  `test/fixtures/brands.json`; it rebuilds from those on every build.
- `[TOKENS_MISSING]` (~77 portal tokens referenced, not shipped) is expected:
  the portal defines them (`.claude/rules/theming.md`). Not a sync defect.
- Toolchain at first sync: Node 25.9, pnpm 12.11.2, Storybook 10, converter
  bundled with Claude Code 2.1.321.
- The screen layout guide lives at `docs/guides/screens.md` (picked up by the
  converter's default `guidelinesGlob`). It is distilled from the 93 product
  screenshots of the Screenshots asset group, committed at
  `.design-sync/screenshots/` so an artifact can be filled without a client
  checkout. Since 2026-12-04 all but one are rendered on mocked data by two
  Playwright specs in DocSpace-client, `packages/client` and `packages/login`
  `__tests__/design-reference.spec.ts`. They are Playwright baselines,
  committed in the client under
  `__tests__/screenshots/chromium/design-reference/`, and the client's CI
  fails when a screen stops matching its picture. `pnpm sync-screenshots`
  copies the baselines here, no Docker needed, and lists the ones that
  changed. The names are the contract with designs made earlier: the script
  never renames or removes a picture, and lists a name the spec adds so it
  gets a row in the guide's index. The one hand-made picture,
  `110-document-editor.png`, is ONLYOFFICE Docs, which the client's tests
  replace with a stand-in; it stays as it was. After a refresh the group's
  uploads in `artifact/assets.json` are stale until the next sync re-uploads
  them. Rewrite the matching rows of the guide's index when a picture changes
  what it shows. They were uploaded to the project under `screenshots/` -
  outside every path this sync writes or deletes, so re-syncs leave them alone. The guide cannot
  live under `.design-sync/`: the guideline path mirrors the source path, and a
  dot folder in the project path is treated as local. `docs/guides/` is not in
  `package.json` `files` and Storybook indexes only `.mdx` there.

## Claude Design templates run React 18

- [GENERAL] Templates the design agent creates (`templates/<name>/`) boot
  Claude Design's own runtime (`support.js`), which loads React 18.3.1 from a
  CDN when the page has no React. The kit is React 19: `use(context)`,
  `useEffectEvent` (19.2) and `<Context value>` as a provider. The first
  template ("Markdown Editor") failed with "d is not a function" at the
  first provider. Component cards were fine - they load React 19.2.8 from
  `_vendor/`.
- Fix: `.design-sync/react18-compat.mjs`, re-exported from
  `preview-context.mjs` (so `extraEntries` and the grade contract did not
  change), patches `window.React` when the bundle loads: `use` ->
  `useContext` (every call in the kit passes a context), a `useEffectEvent`
  polyfill, and `createElement(Context)` -> `Context.Provider` on React 18
  only. No-op on React 19.
- Verified on React 18.3.1 with the providers, Button, TextInput, Scrollbar,
  an open DropDown and Tooltip: renders with no errors; the same page with
  `use`/`useEffectEvent` removed reproduces "use is not a function" in
  `useInterfaceDirection`.
- Not covered on React 18: `ref` passed as a plain prop to a function
  component is dropped (refs created inside the kit still work).
- Re-sync risk: a new React 19-only API in the kit (`useActionState`,
  `useOptimistic`, `use(promise)`, a `ref` the kit depends on) breaks
  templates again. Grep the bundle's `import_react*.<name>` list against
  React 18 after a kit upgrade.
- A table on a Design canvas failed with "Maximum call stack size exceeded"
  as soon as anything re-rendered it (a `FilterInput` above it was enough).
  React 18 puts an enumerable `_owner` (the fiber) on every element, and
  `TableRow`, `TableGroupMenu`, `DragAndDrop` and `Section` are memoised with
  plain `fast-deep-equal`, which walks from `children[i]._owner` round the
  fiber's `alternate` cycle. React 19 production leaves `_owner` null, so the
  product never sees it. Fix: `react18-compat.mjs` wraps `React.memo`
  comparators on React 18 so they get props whose elements carry no
  `_owner` - what `fast-deep-equal/react` skips anyway. Verified on the
  Skills canvas page with the real canvas runtime: the overflow reproduced
  with an instrumented `fast-deep-equal` (path `children.13._owner.alternate…`)
  and is gone with the patch.
- `Navigation` rendered nothing on a Design canvas: its body is
  `<Consumer>{(context) => …}</Consumer>` (`utils/context`), and React 18
  makes a context its own Consumer (`Context.Consumer === Context` in
  production). The provider mapping above turned that Consumer into a
  Provider with a function child, which renders nothing, with no error.
  Fix: map `createElement(Context, props)` to the Provider only when the
  props carry `value`; a Consumer never does. Verified with the real canvas
  runtime on the AI Workspace Skills canvas: header title, plus button and
  info-panel toggle render, providers still work. Component cards never saw
  it (React 19), so no grade changed and only the shared bundle was
  uploaded.
