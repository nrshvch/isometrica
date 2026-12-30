#!/usr/bin/env node
/* Import graph of the repo. node graph.mjs <repo> [outdir]
 * kinds: static, reexport, dynamic, url (new URL(x, import.meta.url)), worker (such a URL, or ?worker,
 * handed to a Worker), worklet, glob (import.meta.glob), require, ssr (ssrLoadModule), html (script src),
 * css (@import/@source), pathstr (a string literal in a tool that names an existing file/dir, joined or not).
 * test: *.test.js *.bench.js fixtures/. Writes graph.json and graph.txt */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
const repo = path.resolve(process.argv[2]),
  out = path.resolve(process.argv[3] || ".");
const { parse } = createRequire(repo + "/package.json")("@babel/parser");
const tracked = execSync("git ls-files", { cwd: repo, maxBuffer: 1e8 })
  .toString()
  .trim()
  .split("\n")
  .filter((f) => fs.existsSync(path.join(repo, f)));
const DENY =
  /^(package-lock\.json|(packages\/)?isometrica\/src\/data\/initialcity\.js|(packages\/)?isometrica\/assets\/|(apps\/)?city-sim\/src\/ui\/icons\/)/;
const set = new Set(tracked),
  dirs = new Set();
tracked.forEach((f) => {
  let d = path.posix.dirname(f);
  while (d !== ".") {
    dirs.add(d);
    d = path.posix.dirname(d);
  }
});
const code = tracked.filter(
  (f) => /\.(m?js|cjs|jsx)$/.test(f) && !DENY.test(f),
);
const isTest = (f) => /\.(test|bench)\.js$|\/fixtures\//.test(f);
const isTool = (f) =>
  /\/tools\/|vite(st)?\.config|eslint\.config|perf\/|rounds\//.test(f) &&
  !/^(packages\/)?isometrica\/src\//.test(f);
const PK = JSON.parse(
  fs.readFileSync(repo + "/package.json"),
).workspaces.flatMap((w) =>
  w.endsWith("/*")
    ? [...dirs].filter(
        (d) =>
          path.posix.dirname(d) === w.slice(0, -2) &&
          set.has(d + "/package.json"),
      )
    : [w],
);
// the workspace a file is in, before the move and after it
const home = (f) =>
  PK.filter((d) => f.startsWith(d + "/")).sort(
    (a, b) => b.length - a.length,
  )[0] || f.split("/")[0];
const pkgs = Object.fromEntries(
  PK.map((d) => {
    const j = JSON.parse(fs.readFileSync(path.join(repo, d, "package.json")));
    return [j.name, { dir: d, j }];
  }),
);
function file(p) {
  for (const c of [
    p,
    p + ".js",
    p + ".jsx",
    p + ".mjs",
    p + "/index.js",
    p + "/main.js",
  ])
    if (set.has(c)) return c;
  return null;
}
function resolve(from, spec) {
  const s = spec.replace(/\?.*$/, "");
  if (s.startsWith("."))
    return (
      file(
        path.posix.normalize(path.posix.join(path.posix.dirname(from), s)),
      ) || "MISSING:" + s
    );
  if (s.startsWith("node:")) return s;
  const parts = s.split("/"),
    name = s[0] === "@" ? parts.slice(0, 2).join("/") : parts[0],
    rest = parts.slice(name.split("/").length).join("/");
  const p = pkgs[name];
  if (p) {
    if (!rest)
      return (
        file(
          path.posix.join(p.dir, p.j.exports?.["."] || p.j.main || "index.js"),
        ) || "MISSING:" + s
      );
    // the longest key of its exports that takes it, as node does
    let to = rest;
    const keys = Object.keys(p.j.exports || {}).sort(
      (a, b) => b.length - a.length,
    );
    for (const k of keys) {
      const [head, tail] = k.slice(2).split("*");
      if (tail === undefined ? rest !== head : !rest.startsWith(head)) continue;
      to = p.j.exports[k].replace("*", rest.slice(head.length));
      break;
    }
    return file(path.posix.join(p.dir, to)) || "MISSING:" + s;
  }
  return "npm:" + name;
}
const edges = [],
  globals = {};
function add(f, spec, kind, line, to) {
  edges.push({
    from: f,
    to: to || resolve(f, spec),
    spec,
    kind,
    line,
    test: isTest(f),
    tool: isTool(f),
  });
}
const BROWSER = new Set(
  "window document navigator location localStorage sessionStorage indexedDB Worker SharedWorker HTMLElement HTMLCanvasElement OffscreenCanvas Image ImageData AudioContext webkitAudioContext requestAnimationFrame cancelAnimationFrame WebGL2RenderingContext createImageBitmap ResizeObserver DOMParser CustomEvent Event EventTarget KeyboardEvent PointerEvent matchMedia alert history screen devicePixelRatio innerWidth innerHeight addEventListener caches self postMessage importScripts WebSocket fetch XMLHttpRequest Blob FileReader Path2D process Buffer __dirname performance setTimeout setInterval crypto URL".split(
    " ",
  ),
);
function walk(n, fn, anc) {
  if (!n || typeof n.type !== "string") return;
  fn(n, anc);
  const a = anc.concat(n);
  for (const k in n) {
    if (k === "loc" || /omments$/.test(k)) continue;
    const v = n[k];
    if (Array.isArray(v)) v.forEach((c) => c && walk(c, fn, a));
    else if (v && typeof v.type === "string") walk(v, fn, a);
  }
}
for (const f of code) {
  const src = fs.readFileSync(path.join(repo, f), "utf8");
  let ast;
  try {
    ast = parse(src, {
      sourceType: "unambiguous",
      plugins: ["jsx"],
      errorRecovery: true,
    });
  } catch (e) {
    console.error("PARSE", f, e.message);
    continue;
  }
  const local = new Set(),
    g = {},
    seenStr = new Set();
  walk(
    ast.program,
    (n) => {
      // rough scope: any name declared in the file is not a global
      const id = (p) => {
        if (!p) return;
        if (p.type === "Identifier") local.add(p.name);
        else if (p.type === "ObjectPattern")
          p.properties.forEach((x) => id(x.value || x.argument));
        else if (p.type === "ArrayPattern") p.elements.forEach(id);
        else if (p.type === "AssignmentPattern") id(p.left);
        else if (p.type === "RestElement") id(p.argument);
      };
      if (n.type === "VariableDeclarator") id(n.id);
      if (
        /Function/.test(n.type) ||
        n.type === "ObjectMethod" ||
        n.type === "ClassMethod"
      ) {
        id(n.id);
        n.params.forEach(id);
      }
      if (/^Class/.test(n.type)) id(n.id);
      if (/Import.*Specifier/.test(n.type)) id(n.local);
      if (n.type === "CatchClause") id(n.param);
    },
    [],
  );
  walk(
    ast.program,
    (n, anc) => {
      const L = n.loc && n.loc.start.line,
        up = anc[anc.length - 1];
      const seen = (x) => x && seenStr.add(x.start);
      if (n.type === "ImportDeclaration") {
        seen(n.source);
        const s = n.source.value;
        add(
          f,
          s,
          /\?worker/.test(s)
            ? /worklet/.test(s)
              ? "worklet"
              : "worker"
            : "static",
          L,
        );
      } else if (/^Export(Named|All)Declaration$/.test(n.type) && n.source) {
        seen(n.source);
        add(f, n.source.value, "reexport", L);
      } else if (
        (n.type === "CallExpression" && n.callee.type === "Import") ||
        n.type === "ImportExpression"
      ) {
        const a = n.source || n.arguments[0];
        if (a.type === "StringLiteral") {
          seen(a);
          add(f, a.value, "dynamic", L);
        } else
          add(
            f,
            src.slice(a.start, a.end).slice(0, 80),
            "dynamic",
            L,
            "COMPUTED",
          );
      } else if (
        n.type === "CallExpression" &&
        n.callee.name === "require" &&
        n.arguments[0]?.type === "StringLiteral"
      ) {
        seen(n.arguments[0]);
        add(f, n.arguments[0].value, "require", L);
      } else if (
        n.type === "CallExpression" &&
        n.callee.property?.name === "ssrLoadModule"
      ) {
        const a = n.arguments[0];
        if (a.type === "StringLiteral") {
          seen(a);
          const base = home(f);
          add(
            f,
            a.value,
            "ssr",
            L,
            file(base + a.value) ||
              file(a.value.slice(1)) ||
              resolve(f, a.value),
          );
        } else
          add(f, src.slice(a.start, a.end).slice(0, 80), "ssr", L, "COMPUTED");
      } else if (
        n.type === "NewExpression" &&
        n.callee.name === "URL" &&
        n.arguments[1] &&
        /import\.meta\.url/.test(
          src.slice(n.arguments[1].start, n.arguments[1].end),
        ) &&
        n.arguments[0].type === "StringLiteral"
      ) {
        const s = n.arguments[0].value;
        seen(n.arguments[0]);
        const w =
          up &&
          up.type === "NewExpression" &&
          /Worker/.test(up.callee.name || "");
        const p = path.posix
          .normalize(path.posix.join(path.posix.dirname(f), s))
          .replace(/\/$/, "");
        add(
          f,
          s,
          w ? "worker" : "url",
          L,
          file(p) || (dirs.has(p) ? p + "/" : "MISSING:" + s),
        );
      } else if (
        n.type === "CallExpression" &&
        src.slice(n.callee.start, n.callee.end) === "import.meta.glob"
      )
        add(
          f,
          src.slice(n.arguments[0].start, n.arguments[0].end),
          "glob",
          L,
          "GLOB",
        );
      else if (
        n.type === "Identifier" &&
        BROWSER.has(n.name) &&
        !local.has(n.name)
      ) {
        if (
          up &&
          ((up.type.endsWith("MemberExpression") &&
            up.property === n &&
            !up.computed) ||
            ((up.type === "ObjectProperty" ||
              up.type === "ObjectMethod" ||
              up.type === "ClassMethod" ||
              up.type === "ClassProperty") &&
              up.key === n &&
              !up.computed &&
              !up.shorthand))
        )
          return;
        const infn = anc.some(
          (a) =>
            /Function/.test(a.type) ||
            a.type === "ObjectMethod" ||
            a.type === "ClassMethod",
        );
        const guarded = anc.some(
          (a) => a.type === "UnaryExpression" && a.operator === "typeof",
        );
        (g[n.name] ||= []).push(L + (guarded ? "t" : infn ? "f" : "!"));
      }
    },
    [],
  );
  if (isTool(f))
    walk(
      ast.program,
      (n) => {
        const s =
          n.type === "StringLiteral"
            ? n.value
            : n.type === "TemplateElement"
              ? n.value.cooked
              : null;
        if (
          !s ||
          seenStr.has(n.start) ||
          !/[/.]/.test(s) ||
          /\s/.test(s) ||
          s.length < 3
        )
          return;
        const t = s
          .replace(/[?#].*$/, "")
          .replace(/^\/+/, "")
          .replace(/\/$/, "");
        if (!t || (/^\.*$/.test(t) && s !== "..")) return;
        const d = path.posix.dirname(f),
          roots = [
            d,
            path.posix.dirname(d),
            home(f),
            "isometrica/lab",
            "apps/lab",
            ".",
          ];
        for (const r of roots) {
          const p = path.posix.normalize(path.posix.join(r, t));
          if (set.has(p) || dirs.has(p) || p === ".") {
            add(f, s, "pathstr", n.loc.start.line, set.has(p) ? p : p + "/");
            break;
          }
        }
      },
      [],
    );
  if (Object.keys(g).length) globals[f] = g;
}
for (const f of tracked.filter((f) => /\.html$/.test(f))) {
  const s = fs.readFileSync(path.join(repo, f), "utf8");
  for (const m of s.matchAll(/<(?:script|link)[^>]*(?:src|href)="([^"]+)"/g)) {
    const p = path.posix.normalize(
      path.posix.join(m[1][0] === "/" ? home(f) : path.posix.dirname(f), m[1]),
    );
    if (set.has(p))
      add(f, m[1], "html", s.slice(0, m.index).split("\n").length, p);
  }
  for (const m of s.matchAll(/import[^"';]*["']([./][^"']+)["']/g)) {
    const p = file(
      path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1])),
    );
    if (p) add(f, m[1], "html", 0, p);
  }
}
for (const f of tracked.filter((f) => /\.css$/.test(f))) {
  const s = fs.readFileSync(path.join(repo, f), "utf8");
  for (const m of s.matchAll(/@(import|source)\s+["']([^"']+)["']/g))
    add(
      f,
      m[2],
      "css",
      s.slice(0, m.index).split("\n").length,
      m[2][0] === "."
        ? path.posix.normalize(path.posix.join(path.posix.dirname(f), m[2]))
        : "npm:" + m[2],
    );
}
// zones
export function zone(f) {
  if (/^(npm|node):|^MISSING|^COMPUTED|^GLOB/.test(f))
    return f.split(":")[0] === "npm" ? f : f.split(":")[0];
  const p = f.replace(/^(packages|apps)\//, "").split("/");
  if (p[0] === "isometrica" && p[1] === "src")
    return p[2] === "shared"
      ? p[3] === "gen"
        ? "src/shared/gen"
        : "src/shared"
      : "src/" + p[2];
  if (p[0] === "isometrica") return "isometrica/" + (p.length > 2 ? p[1] : "");
  if (p[0] === "engine") return "engine/" + (p.length > 2 ? p[1] : "");
  if (p[0] === "city-sim") return "city-sim/" + (p.length > 2 ? p[1] : "");
  if (p[0] === "shared" || p[0] === "lab") return p[0];
  return p.length > 1 ? p[0] : "root";
}
export function target(f) {
  const z = zone(f);
  if (z === "src/terragen") return "terragen";
  if (z === "src/ground") return "ground";
  if (z === "isometrica/lab") return "lab";
  return z.replace(/^src\/.*/, "isometrica").replace(/\/.*/, "");
}
const REAL = new Set([
  "static",
  "reexport",
  "dynamic",
  "worker",
  "worklet",
  "url",
  "require",
  "ssr",
  "html",
  "glob",
  "css",
]);
function matrix(es, key) {
  const m = {};
  for (const e of es) {
    const a = key(e.from),
      b = key(e.to);
    if (a === b) continue;
    ((m[a] ||= {})[b] ||= { n: 0, k: {} }).n++;
    const c = m[a][b].k;
    c[e.kind] = (c[e.kind] || 0) + 1;
  }
  return m;
}
function show(m) {
  return Object.keys(m)
    .sort()
    .map((a) =>
      Object.keys(m[a])
        .sort()
        .map(
          (b) =>
            `${a} -> ${b}: ${m[a][b].n} (${Object.entries(m[a][b].k)
              .map(([k, n]) => k + " " + n)
              .join(", ")})`,
        )
        .join("\n"),
    )
    .join("\n");
}
function scc(es, key) {
  const g = {};
  for (const e of es) {
    const a = key(e.from),
      b = key(e.to);
    if (/^(npm|node|MISSING|COMPUTED|GLOB)/.test(b)) continue;
    g[a] ||= new Set();
    g[b] ||= new Set();
    if (a !== b) g[a].add(b);
  }
  const idx = {},
    low = {},
    on = {},
    st = [],
    res = [];
  let i = 0;
  const go = (v) => {
    idx[v] = low[v] = i++;
    st.push(v);
    on[v] = 1;
    for (const w of g[v]) {
      if (idx[w] === undefined) {
        go(w);
        low[v] = Math.min(low[v], low[w]);
      } else if (on[w]) low[v] = Math.min(low[v], idx[w]);
    }
    if (low[v] === idx[v]) {
      const c = [];
      let w;
      do {
        w = st.pop();
        on[w] = 0;
        c.push(w);
      } while (w !== v);
      if (c.length > 1) res.push(c.sort());
    }
  };
  Object.keys(g)
    .sort()
    .forEach((v) => idx[v] === undefined && go(v));
  return res;
}
const real = edges.filter((e) => REAL.has(e.kind)),
  prod = real.filter((e) => !e.test && !e.tool),
  stat = prod.filter((e) => ["static", "reexport"].includes(e.kind));
const T = [];
const sec = (t, b) =>
  T.push(
    "## " +
      t +
      "\n" +
      (typeof b === "string" ? b : JSON.stringify(b, null, 1)) +
      "\n",
  );
sec("production, by directory", show(matrix(prod, zone)));
sec(
  "tests/bench/fixtures, by directory",
  show(
    matrix(
      real.filter((e) => e.test),
      zone,
    ),
  ),
);
sec(
  "tools/configs, by directory",
  show(
    matrix(
      real.filter((e) => e.tool && !e.test),
      zone,
    ),
  ),
);
sec("production, by target package", show(matrix(prod, target)));
sec(
  "tests, by target package",
  show(
    matrix(
      real.filter((e) => e.test),
      target,
    ),
  ),
);
sec(
  "file cycles (static)",
  scc(stat, (f) => f),
);
sec(
  "file cycles (static+dynamic+worker)",
  scc(prod, (f) => f),
);
sec("directory cycles (static)", scc(stat, zone));
sec("target package cycles (static)", scc(stat, target));
sec("target package cycles (all production)", scc(prod, target));
sec(
  "MISSING/COMPUTED/GLOB",
  edges
    .filter((e) => /^(MISSING|COMPUTED|GLOB)/.test(e.to))
    .map((e) => `${e.from}:${e.line} ${e.kind} ${e.spec}`)
    .join("\n"),
);
sec(
  "path strings in tools",
  edges
    .filter((e) => e.kind === "pathstr")
    .map((e) => `${e.from}:${e.line} "${e.spec}" -> ${e.to}`)
    .join("\n"),
);
fs.writeFileSync(
  out + "/graph.json",
  JSON.stringify({ edges, globals }, null, 0),
);
fs.writeFileSync(out + "/graph.txt", T.join("\n"));
