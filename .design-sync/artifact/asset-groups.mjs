// Where each asset group of the Design System artifact comes from. Every
// group mirrors one folder of this repository file for file, so any artifact
// - ours or one another organization publishes - can be filled from a
// checkout alone. build.mjs, assets.mjs and export.mjs all read this table.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { toPosix } from "../../scripts/lib/fs-ids.mjs";

export const GROUPS = {
  Logos: { dir: "assets/logo", ext: ".svg" },
  Screenshots: { dir: ".design-sync/screenshots", ext: ".png" },
  Icons: { dir: "assets/icons", ext: ".svg" },
  Navigation: { dir: ".design-sync/artifact/nav-icons", ext: ".svg" },
};

// The file's bytes as they are uploaded and copied: an SVG with CRLF folded to
// LF, so a checkout's line endings never count as a change.
export const assetBytes = (file) => {
  const bytes = fs.readFileSync(file);
  return file.endsWith(".svg")
    ? Buffer.from(bytes.toString("utf8").replace(/\r\n/g, "\n"))
    : bytes;
};

// Map of name (path below the group folder, `/`-separated) to
// { file, size, sha256 } for every file of the group on disk, both taken from
// the bytes as they are uploaded.
export const listGroup = (repo, group) => {
  const { dir, ext } = GROUPS[group];
  const root = path.join(repo, ...dir.split("/"));
  const out = new Map();
  if (!fs.existsSync(root)) return out;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith(ext)) {
        const bytes = assetBytes(full);
        out.set(toPosix(path.relative(root, full)), {
          file: full,
          size: bytes.length,
          sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
        });
      }
    }
  };
  walk(root);
  return out;
};

// What a record ({group: {name: {blob, size, type, sha256}}}) lacks against
// the disk: files never uploaded, files changed since their upload, and
// records whose file is gone. A change is a different sha256; a record written
// before the hash was kept has none, and falls back to its size until the file
// is uploaded again - a PNG redrawn to the same byte count slips through that.
export const diffGroup = (repo, group, record = {}) => {
  const onDisk = listGroup(repo, group);
  const missing = [];
  const changed = [];
  for (const [name, { size, sha256 }] of onDisk) {
    const kept = record[name];
    if (!kept) missing.push(name);
    else if (kept.sha256 ? kept.sha256 !== sha256 : kept.size !== size)
      changed.push(name);
  }
  const gone = Object.keys(record).filter((name) => !onDisk.has(name));
  return { onDisk, missing, changed, gone };
};
