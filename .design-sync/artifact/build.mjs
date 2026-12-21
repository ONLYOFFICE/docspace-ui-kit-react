// Builds the files of the "ONLYOFFICE Apps UI Kit" Design System artifact
// (claude.ai) from the verified design-sync output in ds-bundle/.
//
//   node .design-sync/artifact/build.mjs --out <dir> [--assets <assets.json>]
//
// Run from the repository root, after a design-sync build has produced
// ds-bundle/ (see .design-sync/README.md). Writes <dir>/project/... in the
// artifact's file layout; publishing is a separate step. --assets is the
// record of uploaded logos, screenshots and icons ({group: {file: {blob,
// size, type}}}); without it the index is written with no asset groups.
import fs from "node:fs";
import path from "node:path";

import { GROUPS, diffGroup } from "./asset-groups.mjs";
import { buildTokens, RULES } from "./tokens.mjs";

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const REPO = process.cwd();
const DS = path.join(REPO, "ds-bundle");
const HERE = path.join(REPO, ".design-sync", "artifact");
const OUT = arg("out");
if (!OUT) throw new Error("--out <dir> is required");
if (!fs.existsSync(path.join(DS, "_ds_bundle.js")))
  throw new Error("ds-bundle/ is missing: run the design-sync build first");

const P = (p) => path.join(OUT, "project", p);
const write = (rel, data) => {
  fs.mkdirSync(path.dirname(P(rel)), { recursive: true });
  fs.writeFileSync(P(rel), data);
};
fs.rmSync(path.join(OUT, "project"), { recursive: true, force: true });

const config = JSON.parse(
  fs.readFileSync(path.join(REPO, ".design-sync", "config.json"), "utf8"),
);
const overrides = config.overrides || {};
const pkg = JSON.parse(
  fs.readFileSync(path.join(REPO, "package.json"), "utf8"),
);
const nice = (g) =>
  g
    .split("-")
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");

// ---------- components ----------
const map = JSON.parse(
  fs.readFileSync(path.join(DS, ".stories-map.json"), "utf8"),
);
const comps = map.components.map((c) => ({ name: c.name, group: c.group }));

// bundle.js: header in the type's format, no literal "<!--" or "</script"
// (the page inlines it). Every occurrence in the kit's bundle sits inside a
// string, where \x3C is the same character.
let bundle = fs.readFileSync(path.join(DS, "_ds_bundle.js"), "utf8");
bundle = bundle.replace(/^\/\* @ds-bundle:.*?\*\/\n?/, "");
bundle = bundle
  .replace(/<!--/g, "\\x3C!--")
  .replace(/<\/script/gi, "\\x3C/script");
const DATA_URL_REQUESTS = `(${dataUrlRequests.toString()})();`;
const header = {
  format: 4,
  namespace: config.globalName,
  components: comps.map((c) => ({ name: c.name })),
};
write(
  "components/bundle.js",
  `/* @ds-bundle: ${JSON.stringify(header)} */\n${DATA_URL_REQUESTS}\n${bundle}`,
);

// The kit draws its icons with react-svg, whose injector fetches every SVG
// with XMLHttpRequest - the bundled ones too, which are data: URLs. The
// artifact's Content-Security-Policy (connect-src) refuses a request to a
// data: URL, so in the artifact every such icon stayed empty while Storybook
// showed it. This answers XMLHttpRequest and fetch for data: URLs from the
// URL itself, with no request; every other URL goes through untouched.
function dataUrlRequests() {
  /* global XMLHttpRequest, DOMParser, TextDecoder, Event, Response, atob */
  var decode = function (url) {
    var comma = url.indexOf(",");
    var meta = url.slice(5, comma);
    var body = url.slice(comma + 1);
    var type = (meta.split(";")[0] || "text/plain").toLowerCase();
    var text = "";
    try {
      if (/;base64/i.test(meta)) {
        var bin = atob(body);
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        text = new TextDecoder().decode(bytes);
      } else text = decodeURIComponent(body);
    } catch {
      text = "";
    }
    return { type: type, text: text };
  };
  var isData = function (url) {
    return typeof url === "string" && /^data:/i.test(url);
  };
  if (typeof XMLHttpRequest !== "undefined") {
    var proto = XMLHttpRequest.prototype;
    var open = proto.open;
    var send = proto.send;
    var setHeader = proto.setRequestHeader;
    proto.open = function (method, url) {
      this.__dsDataUrl = isData(url) ? url : null;
      if (!this.__dsDataUrl) return open.apply(this, arguments);
    };
    proto.setRequestHeader = function () {
      if (!this.__dsDataUrl) return setHeader.apply(this, arguments);
    };
    proto.send = function () {
      var xhr = this;
      var url = xhr.__dsDataUrl;
      if (!url) return send.apply(xhr, arguments);
      var res = decode(url);
      var xml = null;
      if (/xml|svg/.test(res.type)) {
        var doc = new DOMParser().parseFromString(res.text, "image/svg+xml");
        if (!doc.querySelector("parsererror")) xml = doc;
      }
      var set = function (key, value) {
        Object.defineProperty(xhr, key, {
          configurable: true,
          get: function () {
            return value;
          },
        });
      };
      set("status", 200);
      set("statusText", "OK");
      set("responseURL", url);
      set("responseText", res.text);
      set("response", res.text);
      set("responseXML", xml);
      xhr.getResponseHeader = function (name) {
        return /^content-type$/i.test(name) ? res.type : null;
      };
      xhr.getAllResponseHeaders = function () {
        return "content-type: " + res.type + "\r\n";
      };
      setTimeout(function () {
        [2, 3, 4].forEach(function (state) {
          set("readyState", state);
          xhr.dispatchEvent(new Event("readystatechange"));
        });
        xhr.dispatchEvent(new Event("load"));
        xhr.dispatchEvent(new Event("loadend"));
      }, 0);
    };
  }
  if (typeof window.fetch === "function") {
    var fetchUrl = window.fetch;
    window.fetch = function (input, init) {
      var url = typeof input === "string" ? input : input && input.url;
      if (!isData(url)) return fetchUrl.apply(this, arguments);
      var res = decode(url);
      return Promise.resolve(
        new Response(res.text, { headers: { "Content-Type": res.type } }),
      );
    };
  }
}
write(
  "components/bundle.css",
  fs.readFileSync(path.join(DS, "_ds_bundle.css")),
);
// React 19, the version the kit's previews were verified with, as one classic
// script that assigns window.React and window.ReactDOM (React DOM ships in
// react.js; react-dom.js only says so).
//
// The production build, not the converter's ds-bundle/_vendor/react.js: that
// one is React's development build, whose Performance-track logging walks the
// props that changed. The artifact runs every card in a frame whose parent is
// claude.ai, on another origin, so a Window in props (DataTable's scroller
// once it has found the page) leads it into window.parent, the read throws
// a SecurityError, and every root on the card stops: a blank card that renders
// fine in Storybook and in a local check. Production React has none of that
// logging. The four CommonJS files below require only each other, so a small
// loader stands in for a bundler.
write("components/lib/react.js", reactProduction());
function reactProduction() {
  const reactDir = path.dirname(
    path.join(REPO, "node_modules", "react", "package.json"),
  );
  const domDir = path.dirname(
    fs.realpathSync(
      path.join(REPO, "node_modules", "react-dom", "package.json"),
    ),
  );
  const schedulerDir = path.dirname(
    fs.realpathSync(path.join(domDir, "..", "scheduler", "package.json")),
  );
  const modules = {
    react: path.join(reactDir, "cjs", "react.production.js"),
    "react-dom": path.join(domDir, "cjs", "react-dom.production.js"),
    "react-dom/client": path.join(
      domDir,
      "cjs",
      "react-dom-client.production.js",
    ),
    scheduler: path.join(schedulerDir, "cjs", "scheduler.production.js"),
  };
  const defs = Object.entries(modules)
    .map(
      ([name, file]) =>
        `${JSON.stringify(name)}: function (module, exports, require) {\n${fs.readFileSync(file, "utf8")}\n}`,
    )
    .join(",\n");
  return `/* React ${pkgVersion("react")} and React DOM ${pkgVersion("react-dom")}, production builds; assigns window.React and window.ReactDOM. */
(function () {
  var process = { env: { NODE_ENV: "production" } };
  var defs = {
${defs}
  };
  var cache = {};
  function require(name) {
    if (cache[name]) return cache[name].exports;
    if (!defs[name]) throw new Error("react.js: no module " + name);
    var module = (cache[name] = { exports: {} });
    defs[name].call(module.exports, module, module.exports, require);
    return module.exports;
  }
  // Plain copies: the bundle writes onto window.React (Fragment and others).
  window.React = Object.assign({}, require("react"));
  window.ReactDOM = Object.assign({}, require("react-dom"), require("react-dom/client"));
})();
`;
}
// The stories' order in a component's CSF file, Default first. The file is
// named in the header of the generated .d.ts:
// "<Name> - from <package>@<version> (./components/.../<Name>.stories.tsx)".
function storyOrder(dts, name) {
  const m = dts.match(/\((\.\/[^)\s]+\.stories\.tsx)\)/);
  if (!m) return [];
  const file = path.join(REPO, m[1]);
  if (!fs.existsSync(file))
    throw new Error(`${name}: stories file ${m[1]} not found`);
  const names = [
    ...fs
      .readFileSync(file, "utf8")
      .matchAll(/^export\s+const\s+([A-Z][A-Za-z0-9_]*)\b/gm),
  ].map((x) => x[1]);
  return names.includes("Default")
    ? ["Default", ...names.filter((n) => n !== "Default")]
    : names;
}
function pkgVersion(name) {
  return JSON.parse(
    fs.readFileSync(
      path.join(REPO, "node_modules", name, "package.json"),
      "utf8",
    ),
  ).version;
}
write(
  "components/lib/react-dom.js",
  "/* React DOM ships inside lib/react.js, which assigns window.React and window.ReactDOM. */\n",
);

let dts = `// ${pkg.name} - component props, generated from the package's declarations.\n`;
for (const c of comps) {
  const dir = path.join(DS, "components", c.group, c.name);
  const d = fs.readFileSync(path.join(dir, `${c.name}.d.ts`), "utf8");
  dts += `\n// ---- ${c.name} ----\n${d}\n`;
  write(`components/${c.name}/${c.name}.d.ts`, d);
  let readme = fs.readFileSync(path.join(dir, `${c.name}.prompt.md`), "utf8");
  if (Buffer.byteLength(readme) > 63000)
    readme = `${readme.slice(0, 62000)}\n\n_(truncated)_\n`;
  write(`components/${c.name}/README.md`, readme);

  // Preview: the Storybook-verified card, minus what the frame preloads
  // (React, the bundle, the stylesheets).
  let html = fs.readFileSync(path.join(dir, `${c.name}.html`), "utf8");
  html = html
    .replace(/^<!-- @dsCard[^\n]*-->\n/, "")
    .replace(
      /\s*<link rel="stylesheet" href="\.\.\/\.\.\/\.\.\/(styles\.css|_ds_bundle\.css)">/g,
      "",
    )
    .replace(
      /\s*<script src="\.\.\/\.\.\/\.\.\/(_vendor\/react\.js|_vendor\/react-dom\.js|_ds_bundle\.js)"><\/script>/g,
      "",
    )
    .replace(/\.\.\/\.\.\/\.\.\/_preview\/[A-Za-z0-9]+\.js/g, "./preview.js")
    .replace(/\.\.\/\.\.\/\.\.\/_preview\/[A-Za-z0-9]+\.css/g, "./preview.css");
  // Story order. The card lists the preview module's exports, which the
  // converter's bundler emits in alphabetical order, so CssCustomization
  // came before Default and a single card showed it instead. Sort them as
  // Storybook does, by their order in the stories file, with Default first;
  // a column card's primaryStory still moves to the top after this.
  const order = storyOrder(d, c.name);
  if (order.length) {
    const marker = "window.__dsCells=E.slice();";
    if (!html.includes(marker))
      throw new Error(`${c.name}: no story list to order in its preview`);
    html = html.replace(
      marker,
      `var O=${JSON.stringify(order)};E.sort(function(a,b){var i=O.indexOf(a),j=O.indexOf(b);return (i<0?O.length:i)-(j<0?O.length:j)});\n    ${marker}`,
    );
  }
  html = remountWhenFramed(html, c.name);
  const left = [...html.matchAll(/(?:src|href)="(\.\.\/[^"]*)"/g)].map(
    (m) => m[1],
  );
  if (left.length)
    throw new Error(`unresolved references in ${c.name}: ${left.join(", ")}`);
  const height = overrides[c.name]?.cardMode === "single" ? 700 : 480;
  write(
    `components/${c.name}/preview.html`,
    `<!-- @dsCard group="${nice(c.group)}" height=${height} -->\n${html}`,
  );
  write(
    `components/${c.name}/preview.js`,
    fs.readFileSync(path.join(DS, "_preview", `${c.name}.js`)),
  );
  const css = path.join(DS, "_preview", `${c.name}.css`);
  if (fs.existsSync(css))
    write(`components/${c.name}/preview.css`, fs.readFileSync(css));
}
write("components/index.d.ts", dts);
write(
  "components/Cover/preview.html",
  fs.readFileSync(path.join(HERE, "cover.html")),
);

// ---------- fonts ----------
const fontsCss = fs.readFileSync(path.join(DS, "fonts", "fonts.css"), "utf8");
const faces = new Map();
for (const m of fontsCss.matchAll(/@font-face\s*{([^}]*)}/g)) {
  const b = m[1];
  const style = /font-style:\s*(\w+)/.exec(b)?.[1] || "normal";
  const weight = Number(/font-weight:\s*(\d+)/.exec(b)?.[1]);
  const file = /url\(["']?([^"')]+)["']?\)/.exec(b)?.[1].split("/").pop();
  if (!file) continue;
  const key = `${file}|${style}`;
  const prev = faces.get(key);
  if (!prev) faces.set(key, { file, style, min: weight, max: weight });
  else {
    prev.min = Math.min(prev.min, weight);
    prev.max = Math.max(prev.max, weight);
  }
}
const fonts = [];
for (const f of faces.values()) {
  write(`fonts/${f.file}`, fs.readFileSync(path.join(DS, "fonts", f.file)));
  fonts.push({
    family: "Open Sans",
    file: `fonts/${f.file}`,
    weight: f.min === f.max ? String(f.min) : `${f.min} ${f.max}`,
    style: f.style,
  });
}

// ---------- tokens ----------
// Every token is a value the kit's code uses, with where and how often in its
// usage note (tokens.mjs); token-sources.md is the full inventory, what
// became a token and what did not.
const T = buildTokens(REPO);
const tokens = {
  name: "ONLYOFFICE Apps UI Kit",
  version: 1,
  color: {
    themes: [
      { id: "light", name: "Light" },
      { id: "dark", name: "Dark" },
    ],
    tokens: T.color,
  },
  type: {
    fonts,
    families: { sans: '"Open Sans", sans-serif, Arial' },
    groups: [
      { name: "Headings", family: "sans", styles: T.headings },
      { name: "Text", family: "sans", styles: T.textStyles },
    ],
  },
  spacing: { tokens: T.spacing },
  radius: { tokens: T.radius },
  shadow: { tokens: T.shadow },
  meta: {
    source: "github",
    repo: "ONLYOFFICE/docspace-ui-kit-react",
    package: `${pkg.name}@${pkg.version}`,
    paths: {
      tokens: [
        "styles/variables/_colors.scss",
        "components/**/*.scss",
        "components/**/*.tsx",
        "components/theme-provider/index.tsx",
      ],
      fonts: ["css/fonts.css"],
      assets: ["assets/logo"],
      docs: [".design-sync/artifact/README.md", "docs/guides/screens.md"],
    },
    rules: RULES,
    synced: new Date().toISOString().slice(0, 10),
  },
};
write("tokens.json", `${JSON.stringify(tokens, null, 2)}\n`);
write(
  "token-sources.md",
  [
    "# Token sources",
    "",
    "Where every token comes from, and what the code has that did not become one. Generated from the kit's source by `.design-sync/artifact/tokens.mjs` on every build; nothing here is chosen by hand. A colour, size or shadow that is in neither the tokens nor this inventory is not in the product.",
    "",
    T.report,
  ].join("\n"),
);

// ---------- docs ----------
write("README.md", fs.readFileSync(path.join(HERE, "README.md")));
const screens = fs
  .readFileSync(path.join(REPO, "docs", "guides", "screens.md"), "utf8")
  .replace(/^# ONLYOFFICE Apps screens: layout guide/m, "# Screens")
  .replace(
    /The\s+pictures themselves are in the project under `screenshots\/`/,
    "The pictures are in the Screenshots asset group",
  )
  .replace(/`screenshots\/([^`]+)`/g, "`$1`");
write("screens.md", screens);

// ---------- index ----------
const assets = arg("assets")
  ? JSON.parse(fs.readFileSync(arg("assets"), "utf8"))
  : {};

// Every asset group mirrors a folder of this repository (asset-groups.mjs),
// and its uploads are made by hand (assets.mjs), so a refresh of a folder
// leaves the record behind without anyone noticing: refuse to build until
// every file on disk has an upload of the same content (its sha256, or its
// size for a record older than the hash), and nothing is recorded that is
// gone from disk. Bytes are compared with CRLF folded to LF, so a checkout's
// line endings do not count as a change.
//
// Logos are not checked yet: the artifact holds another revision of the three
// logos (re-serialized, `></path>` for `/>`), and the check would refuse the
// build until they are uploaded again from assets/logo.
const README_OF = {
  Icons: "icons-readme.md",
  Navigation: "nav-icons-readme.md",
};
for (const group of ["Screenshots", "Icons", "Navigation"]) {
  if (!assets[group]) continue;
  const { missing, changed, gone } = diffGroup(REPO, group, assets[group]);
  const dir = GROUPS[group].dir;
  const problems = [
    ...missing.map((n) => `not uploaded: ${dir}/${n}`),
    ...changed.map((n) => `changed since upload: ${dir}/${n}`),
    ...gone.map((n) => `gone from disk: ${dir}/${n}`),
  ];
  if (problems.length)
    throw new Error(
      `the ${group} record in ${arg("assets")} is out of date ` +
        `(run assets.mjs plan; see .design-sync/README.md):\n  ${problems.join("\n  ")}`,
    );
  if (README_OF[group])
    write(
      `assets/${group}/README.md`,
      fs.readFileSync(path.join(HERE, README_OF[group])),
    );
}

const TILES = { Logos: "l", Icons: "xs", Navigation: "xs" };
const assetGroups = {};
for (const [group, files] of Object.entries(assets)) {
  const names = Object.keys(files).sort();
  assetGroups[group] = {
    name: group,
    tile: TILES[group] || "m",
    order: names,
    files: Object.fromEntries(
      names.map((n) => [
        n.replace(
          /[^A-Za-z0-9_./-]/g,
          (ch) => `~${ch.charCodeAt(0).toString(16).padStart(2, "0")}`,
        ),
        // The index's record shape; the hash stays in assets.json.
        {
          name: n,
          blob: files[n].blob,
          size: files[n].size,
          type: files[n].type,
        },
      ]),
    ),
  };
}
const index = {
  v: 3,
  layout: "files",
  createdOnFiles: { v: 1, at: new Date().toISOString() },
  title: "ONLYOFFICE Apps UI Kit",
  namespace: config.globalName,
  editing: "code",
  libraries: [
    {
      name: "react",
      version: pkgVersion("react"),
      global: "React",
      file: "components/lib/react.js",
    },
    {
      name: "react-dom",
      version: pkgVersion("react-dom"),
      global: "ReactDOM",
      file: "components/lib/react-dom.js",
    },
  ],
  sections: {},
  groups: Object.keys(assetGroups),
  assetGroups,
  blobs: {},
  docs: { readme: "project/README.md", sections: [] },
  lastChange: {
    by: arg("by") || "design-sync",
    at: new Date().toISOString(),
    via: `Claude Code · ${pkg.name}@${pkg.version}`,
    note:
      arg("note") || "Built from the Storybook-verified design-sync output.",
  },
};
fs.writeFileSync(
  path.join(OUT, "design-system.index.json"),
  `${JSON.stringify(index, null, 2)}\n`,
);

console.log(
  `components ${comps.length}, fonts ${fonts.length}, colours ${T.color.length}, text styles ${T.headings.length + T.textStyles.length}, spacing ${T.spacing.length}, radius ${T.radius.length}, shadows ${T.shadow.length}`,
);

// The artifact opens a card's frame at the height its marker guesses and
// grows it to the content afterwards. A story that renders a list already
// open, or opens one at mount, measured the short frame, found no room below
// its trigger and flipped the list up, out of its cell. So the card keeps
// its React roots and, once the frame has grown and settled, mounts every
// story again: the lists then measure the frame they are shown in.
function remountWhenFramed(html, name) {
  const create = "ReactDOM.createRoot(document.getElementById(id)).render(";
  const mount = "function mount(id,key){";
  if (!html.includes(create) || !html.includes(mount))
    throw new Error(`${name}: no story mount to make remountable`);
  const watch = `var __dsRoots={},__dsKeys={},__dsH=window.innerHeight,__dsT=0;
    window.addEventListener('resize',function(){clearTimeout(__dsT);__dsT=setTimeout(function(){
      var h=window.innerHeight;if(h<=__dsH+8){__dsH=Math.max(__dsH,h);return}__dsH=h;
      for(var id in __dsRoots){try{__dsRoots[id].unmount()}catch(e){}mount(id,__dsKeys[id])}
    },250)});
    ${mount}__dsKeys[id]=key;`;
  return html
    .replace(
      create,
      "(__dsRoots[id]=ReactDOM.createRoot(document.getElementById(id))).render(",
    )
    .replace(mount, watch);
}
