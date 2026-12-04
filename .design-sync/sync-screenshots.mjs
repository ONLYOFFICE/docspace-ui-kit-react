// Refreshes .design-sync/screenshots/ from a DocSpace client checkout.
//
// Two design-reference specs in the client checkout render the product's
// screens on mocked data and compare each with a committed baseline, named as
// the Screenshots asset group has always named it: packages/client's for the
// portal, packages/login's for the setup wizard and the sign-in page. They run
// in the client's CI, so a screen that changes fails there until its baseline
// is updated. This script copies the committed baselines over; it needs the
// checkout, not Docker:
//
//   pnpm sync-screenshots
//
// 110-document-editor.png is the one picture no spec takes: the editor is
// ONLYOFFICE Docs, which the client's tests replace with a stand-in. It stays
// committed, and the script leaves it alone.
//
// The names are the contract: an agent that read the design system last month
// asks for `13-room-collaboration-contents.png`, so a picture here is never
// renamed or removed by this script. A name the spec does not produce keeps
// the picture already here, and is listed; a name the spec adds is a new
// picture of the group, and is listed too - give it a row in the index of
// docs/guides/screens.md.
//
// DOCSPACE_CLIENT_ROOT points at the client checkout. Like
// scripts/copy-locales.js it is resolved from this script's folder, so the
// default `../../DocSpace/client` is the client beside this repository.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { GROUPS } from "./artifact/asset-groups.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..");

const clientRoot = path.resolve(
  here,
  process.env.DOCSPACE_CLIENT_ROOT || "../../DocSpace/client",
);
const sources = ["client", "login"].map((pkg) =>
  path.join(
    clientRoot,
    "packages",
    pkg,
    "__tests__",
    "screenshots",
    "chromium",
    "design-reference",
  ),
);
const target = path.join(repo, ...GROUPS.Screenshots.dir.split("/"));

const fail = (message) => {
  console.error(`sync-screenshots: ${message}`);
  process.exit(1);
};

if (!fs.existsSync(clientRoot))
  fail(
    `no DocSpace client at ${clientRoot}. Set DOCSPACE_CLIENT_ROOT to its checkout.`,
  );

// Name -> the file that holds it, from whichever package took it.
const produced = new Map();
for (const dir of sources) {
  if (!fs.existsSync(dir)) continue;
  for (const name of fs.readdirSync(dir))
    if (name.endsWith(".png")) produced.set(name, path.join(dir, name));
}

if (produced.size === 0)
  fail(
    `no pictures in ${sources.join(" or ")}. Check out a client branch that has the design-reference baselines.`,
  );

fs.mkdirSync(target, { recursive: true });
// The group mirrors this folder, file for file (artifact/asset-groups.mjs).
const known = new Set(
  fs.readdirSync(target).filter((name) => name.endsWith(".png")),
);

const changed = [];
const added = [];
for (const [name, file] of [...produced].sort()) {
  const dest = path.join(target, name);
  const bytes = fs.readFileSync(file);
  if (!known.has(name)) added.push(name);
  else if (bytes.equals(fs.readFileSync(dest))) continue;
  else changed.push(name);
  fs.writeFileSync(dest, bytes);
}

const kept = [...known].filter((name) => !produced.has(name)).sort();
const list = (names) => `:\n  ${names.join("\n  ")}`;

console.log(
  `${changed.length} of ${known.size} screenshots changed${changed.length ? list(changed) : "."}`,
);
if (added.length)
  console.log(
    `New, add a row for each to docs/guides/screens.md (${added.length})${list(added)}`,
  );
if (kept.length)
  console.log(
    `Kept as they were, the spec does not take them (${kept.length})${list(kept)}`,
  );
