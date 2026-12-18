// Plans a publish of the Design System artifact: which files of a build
// (`build.mjs --out <dir>`) differ from the artifact's live ones, in batches
// a publish call takes, with the index held back for a call of its own.
//
//   node .design-sync/artifact/publish-plan.mjs --out <dir> --remote <listing> [--json <plan.json>]
//
// --remote is the artifact's file listing as the artifact server's
// `list_files` returned it, saved to a file: plain JSON, or the saved tool
// result with a notice before the JSON. Files marked `of_type` are the
// type's and are ignored; so is everything outside `project/`.
//
// The plan sends only what changed: a file whose sha256 equals the live one
// is left out, because re-sending it changes nothing. `remove` lists live
// files the build no longer has; the skill asks before removing any of them.
// --json writes {batches: [[{as, path}]], index: {as, path}, remove: [as]},
// `path` absolute, ready for a publish call's `files`.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { walk } from "../../scripts/lib/fs-ids.mjs";

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const out = arg("out");
const remotePath = arg("remote");
if (!out || !remotePath)
  throw new Error(
    "usage: publish-plan.mjs --out <dir> --remote <listing> [--json <plan.json>]",
  );

/** Files a publish call takes at most; the server's limit is 256. */
const BATCH = 255;
const INDEX = "project/design-system.json";

const root = path.resolve(out);
const projectDir = path.join(root, "project");
// build.mjs leaves the index beside project/, as design-system.index.json, so
// that it goes out last; a copy made by export.mjs has it inside project/.
const indexPath = [
  path.join(root, "design-system.index.json"),
  path.join(projectDir, "design-system.json"),
].find((p) => fs.existsSync(p));
if (!indexPath)
  throw new Error(
    `${root} has no design-system.index.json: run build.mjs first`,
  );

const text = fs.readFileSync(remotePath, "utf8");
const start = text.search(/\{\s*"(authorship_notice|note|read|files)"/);
const end = text.lastIndexOf("}");
if (start < 0 || end < start)
  throw new Error(`${remotePath} holds no list_files JSON`);
const listing = JSON.parse(text.slice(start, end + 1));
if (!Array.isArray(listing.files))
  throw new Error(`${remotePath}: the listing has no "files" array`);

const live = new Map(
  listing.files
    .filter((f) => !f.of_type && f.path.startsWith("project/"))
    .map((f) => [f.path, f.sha256]),
);

const sha256 = (file) =>
  crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

const send = [];
// The index is always built, wherever it lies, so it is never "no longer built".
const local = new Set([INDEX]);
let unchanged = 0;
for (const entry of walk(projectDir, { sort: true })) {
  if (entry.isDir) continue;
  const as = `project/${entry.id}`;
  local.add(as);
  if (as === INDEX) continue;
  if (live.get(as) === sha256(entry.full)) {
    unchanged++;
    continue;
  }
  send.push({ as, path: entry.full, added: !live.has(as) });
}

const remove = [...live.keys()].filter((as) => !local.has(as)).sort();
const batches = [];
for (let i = 0; i < send.length; i += BATCH)
  batches.push(
    send.slice(i, i + BATCH).map(({ as, path: p }) => ({ as, path: p })),
  );

const added = send.filter((f) => f.added).length;
console.log(
  `${send.length - added} changed, ${added} new, ${unchanged} unchanged, ${remove.length} no longer built`,
);
console.log(
  `${batches.length} publish call(s) of files, then the index (${INDEX}) alone`,
);
for (const as of remove) console.log(`  not built any more: ${as}`);

if (arg("json"))
  fs.writeFileSync(
    arg("json"),
    `${JSON.stringify(
      {
        batches,
        index: { as: INDEX, path: indexPath },
        remove,
      },
      null,
      2,
    )}\n`,
  );
