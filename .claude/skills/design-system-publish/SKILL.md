---
name: design-system-publish
description: Publish the ONLYOFFICE Apps UI Kit Design System artifact on claude.ai from this checkout -- upload the screenshots, icons and logos that changed, rebuild the artifact's files from ds-bundle/, and send only what differs, the index last. Use after /design-sync, or after the screenshots or docs/guides/screens.md changed, when someone with edit rights on the artifact asks to publish or update the design system.
argument-hint: "[<artifact url>] [--by <name>]"
---

# Publish the design system

This skill takes what is in this checkout to the team's Design System artifact:
"ONLYOFFICE Apps UI Kit", `https://claude.ai/artifact/UsKAVyuwJwaiK56sBGCV3i`
(`.design-sync/README.md`, "Where the design system lives"). An artifact url
given as the argument replaces it -- another organization's own artifact, for
instance, with its own record of uploads (`.design-sync/README.md`,
"Publishing in another organization").

It uploads, builds and publishes. It never commits, never pushes and never
deletes an upload. `/design-sync` is a different step: it builds `ds-bundle/`
and grades the component previews, and this skill starts where it ends.

Run every step from the repository root. Stop at the first failure and report
it with its output; do not work around a failed step. Keep every file this
skill writes -- the listing, the plans, the ids, the build -- in one scratch
folder (`<tmp>` below), never in the repository.

The tools are the claude.ai artifact server's: `get_artifact`, `list_files`,
`upload_asset`, `publish_files`. Claude Code's built-in Artifact tool does the
same with `action: "publish"`, `asset: true` and `root`/`files`; the steps do
not change.

## 1 -- preflight

- `ds-bundle/_ds_bundle.js` must exist. If it does not:
  - with the converter present (`.ds-sync/package-build.mjs`), build the bundle
    as `design-system-init` step 3 does: `pnpm build`, the Storybook build,
    then the converter;
  - without it, stop: the converter comes only with `/design-sync`, which the
    person runs themselves. Say so in one line.
- A bundle older than the last commit that touched `components/`, `.design-sync/previews/`
  or `.storybook/` (`git log -1 --format=%ct -- <paths>` against the bundle's
  mtime) was built from other code: say so and ask whether to go on or to run
  `/design-sync` first.
- With the client checkout present (`DOCSPACE_CLIENT_ROOT`, default the
  `DocSpace/client` beside this repository),
  `node .design-sync/sync-screenshots.mjs --check`. It exits 1 when a
  screenshot here differs from the client's committed baseline, or the client
  has one this checkout lacks. List them and offer to run
  `pnpm sync-screenshots`, reread the rows of `docs/guides/screens.md` for the
  changed pictures, and commit before publishing; going on publishes the old
  pictures. It also warns when the client is not on `master` or a `release/*`
  branch: pass that warning on, since a feature branch may show unshipped
  screens. Without the checkout, say the screenshots were not checked.
- `git status --short`. Uncommitted changes under `.design-sync/` or
  `docs/guides/` will be published as they are: list them and ask.

## 2 -- the target and the right to change it

1. `get_artifact` on the url. Keep `slug`, `version`, `title` and `read`.
   `read` other than `owner` goes into every later call as `shared_live`, and
   the `title` as `artifact_title`.
2. Pick the record of uploads, `<record>` below. An upload id opens only in
   the artifact it was uploaded to, so each artifact has its own record:
   - the team's artifact (slug `e1ad204b-76ca-42aa-95b6-5a0de7e43d75`):
     `.design-sync/artifact/assets.json`, committed;
   - any other artifact - a personal preview, another organization's copy:
     `.design-sync/artifact/assets.<name>.json`, `<name>` a short word the
     person gives (`preview`, a team name). A record that does not exist yet
     means every asset is uploaded, about 340 files.

   Never write another artifact's ids into `assets.json`: the next publish to
   the team's artifact would then build an index naming uploads it cannot
   open.

3. `list_files` on the slug. Its answer is large: save it whole to
   `<tmp>/listing.json` (a saved tool result will do as it is). Read its `note`
   and `owned_by_user`. A note saying the files are served to read, and that
   the user changes them on the artifact's page, means this session cannot
   publish: stop and say who can -- the artifact's owner, or someone they give
   edit rights. Upload nothing in that case: an upload this session cannot
   follow with a publish only fills the store, and there is no tool to take it
   back from an artifact the user does not own.
4. The live `project/design-system.json` must hold `"editing": "code"`. If it
   does not, someone has taken the artifact off code sync: stop and ask.

## 3 -- assets

```bash
node .design-sync/artifact/assets.mjs plan --assets <record> --out <tmp>/assets-plan.json
```

It lists every logo, screenshot and icon that was never uploaded or changed
since its upload. Show the count per group, then the publish plan of step 5,
and ask once to go ahead with both. That one answer covers the uploads and the
publish.

- `upload_asset`, at most 10 files a call (the built-in tool: one per call),
  each with `name` = the file name and `path` = its absolute path.
- Each result gives a url `/_blob/<id>`: the 32 hex characters are the id.
  Collect `{"<group>/<name>": "<id>"}` into `<tmp>/asset-ids.json`.
- The store refuses a call now and then (`store_unavailable`): repeat only the
  files that were not stored. Any other refusal: stop.
- Then write the ids into the record:

```bash
node .design-sync/artifact/assets.mjs record --assets <record> --ids <tmp>/asset-ids.json
```

A plan with nothing to upload skips to step 4. The three logos are a known
gap (`.design-sync/README.md`, "Assets"): the plan lists them until they are
uploaded once.

## 4 -- build

```bash
node .design-sync/artifact/build.mjs --out <tmp>/build --assets <record> --by "<name>"
```

`--by` is the person publishing: the argument, else `git config user.name`.
The build refuses while the record and the disk disagree; that means step 3
was skipped or failed.

## 5 -- the publish plan

```bash
node .design-sync/artifact/publish-plan.mjs --out <tmp>/build --remote <tmp>/listing.json --json <tmp>/publish-plan.json
```

It compares each built file's sha256 with the live one and keeps only what
differs, in batches of at most 255, the index held back. It also lists live
files the build no longer makes. Removing one is a decision: list them and ask;
send none by default.

## 6 -- publish

One call at a time: each returns the version the next one needs.

1. For every batch of `publish-plan.json`: `publish_files` with `slug`,
   `base_version` (the last version you got), `mode: "patch"`, `files` = the
   batch as it is (`as` and `path`), and `shared_live` / `artifact_title`
   from step 2.
2. Last, in a call of its own: the index (`plan.index`), and in `remove` the
   paths the person agreed to remove.
3. A conflict means someone published meanwhile: run `list_files` again,
   rebuild the plan (step 5) and send what it lists, once. A second conflict,
   or any other refusal: stop and report which batches went out.

## 7 -- check and hand over

- `list_files` again: the index's sha256 must equal the built one, and the
  plan from step 5, run against the new listing, must say 0 changed and 0 new.
- Report: the artifact's url, how many files and uploads went out, what was
  left out (files not removed, refusals), and the new version.
- `git status --short`: after uploads, `<record>` changed. Offer to commit
  `assets.json` after a publish to the team's artifact. A personal preview's
  record stays out of git: add it to `.git/info/exclude`. Another
  organization's record is committed only when that team asks for it.
- If `/design-sync` ran before this, `.design-sync/sync-anchor.json` is
  refreshed from `ds-bundle/_ds_sync.json` (`.design-sync/NOTES.md`,
  "Verification anchor"). Offer to commit it with the team's record. Commit
  only when asked, and never push.
