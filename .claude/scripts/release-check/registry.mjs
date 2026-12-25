// Publish order: every vendored package has to be on npm before this one is.
//
// Some packages reach this repository as a tarball committed beside
// package.json because the version needed here is not on the registry yet. The
// tarball is named either by a `file:` spec in devDependencies or by a `file:`
// override in pnpm-workspace.yaml. Both are fine here and invisible to
// consumers: they see only the range in dependencies or peerDependencies, and
// it can only be satisfied from a registry. Publishing this package while
// nothing on npm meets that range ships a manifest no consumer can install
// cleanly.
//
// So, before a publish (not before a merge -- until then the range is a
// placeholder, fixed at publish time):
//
//   1. A `file:` spec in dependencies or peerDependencies is a hard failure:
//      it resolves against the consumer's directory, not this one.
//   2. For every dependency or peer resolved here from a `file:` tarball, the
//      registry must hold a version the range accepts. The range is resolved
//      by npm itself, prerelease rules included.
//
//   node .claude/scripts/release-check/registry.mjs
//
// Exit 1 on any finding, 2 when the registry could not be asked. Needs the
// network; reads no build.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);

const pkg = JSON.parse(
  fs.readFileSync(path.join(ROOT, "package.json"), "utf8"),
);
const deps = pkg.dependencies ?? {};
const peers = pkg.peerDependencies ?? {};
const devs = pkg.devDependencies ?? {};

// The `file:` entries of the `overrides` block, by package name. A selector
// (`pkg@^1`) counts for the package it narrows.
const fileOverrides = () => {
  const lines = fs
    .readFileSync(path.join(ROOT, "pnpm-workspace.yaml"), "utf8")
    .split(/\r?\n/);
  const found = {};
  let inside = false;
  for (const line of lines) {
    if (/^[^\s#]/.test(line)) inside = /^overrides:/.test(line);
    if (!inside) continue;
    const entry = line.match(
      /^\s+["']?(@?[^@"':\s]+)(?:@[^"':]*)?["']?:\s*["']?(file:[^"'\s]+)/,
    );
    if (entry) found[entry[1]] = entry[2];
  }
  return found;
};
const overrides = fileOverrides();

const findings = [];
const add = (title, detail) => findings.push({ title, detail });
let unreachable = false;

// --- 1. file: specs a consumer would see --------------------------------------

for (const [field, specs] of [
  ["dependencies", deps],
  ["peerDependencies", peers],
]) {
  for (const [name, spec] of Object.entries(specs)) {
    if (spec.startsWith("file:"))
      add(
        `file: spec in ${field}`,
        `${name}: ${spec}\n    Resolves against the consumer's directory, where no such tarball exists.`,
      );
  }
}

// --- 2. vendored packages must be on the registry ------------------------------

// `npm` is a .cmd shim on Windows, which execFile cannot start without a shell.
// The shell reads `>` and `^` of a range as its own syntax unless it is quoted.
const WINDOWS = process.platform === "win32";
const npmView = (spec) => {
  try {
    const out = execFileSync(
      "npm",
      ["view", WINDOWS ? `"${spec}"` : spec, "version", "--json"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], shell: WINDOWS },
    ).trim();
    if (!out) return { versions: [] };
    const parsed = JSON.parse(out);
    return { versions: Array.isArray(parsed) ? parsed : [parsed] };
  } catch (error) {
    const text = `${error.stdout ?? ""}${error.stderr ?? ""}`;
    if (/E404|Not Found/.test(text)) return { missing: true };
    return { error: text.trim().split("\n")[0] || String(error) };
  }
};

const localCopy = (name) =>
  overrides[name] ?? (devs[name]?.startsWith("file:") ? devs[name] : undefined);

const vendored = [
  ...Object.entries(deps).map(([name, range]) => ["dependency", name, range]),
  ...Object.entries(peers).map(([name, range]) => ["peer", name, range]),
]
  .filter(([, name, range]) => localCopy(name) && !range.startsWith("file:"))
  .sort(([, a], [, b]) => a.localeCompare(b));

for (const [kind, name, range] of vendored) {
  let result = npmView(`${name}@${range}`);
  // npm answers E404 both for an unknown package and for a range nothing
  // matches; asking for the bare name tells the two apart.
  if (result.missing && !npmView(name).missing) result = { versions: [] };
  if (result.error) {
    unreachable = true;
    add("registry not reachable", `${name}: ${result.error}`);
  } else if (result.missing)
    add(
      `vendored ${kind} is not on npm`,
      `${name} (local copy ${localCopy(name)})\n    Publish it first, then set the ${kind} range to the version published there.`,
    );
  else if (result.versions.length === 0)
    add(
      `no published version satisfies the ${kind} range`,
      `${name}: ${kind} ${range}, local copy ${localCopy(name)}\n    The package is on npm, but nothing there matches the range consumers will be held to.`,
    );
}

// --- report -------------------------------------------------------------------

if (findings.length === 0) {
  console.log(
    `registry: clean -- ${vendored.length} vendored package(s) resolvable on npm` +
      (vendored.length
        ? ` (${vendored.map(([, name]) => name).join(", ")})`
        : ""),
  );
  process.exit(0);
}

for (const { title, detail } of findings)
  console.log(`- ${title}\n    ${detail}`);
process.exit(unreachable ? 2 : 1);
