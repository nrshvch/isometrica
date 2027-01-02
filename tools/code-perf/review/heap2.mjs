// Memory HELD, not allocated: the page's heap and its typed arrays' bytes once
// the game stands, by what kind of object; and again after a long pan and
// back (what the caches keep).
//   node heap.mjs
import { createRequire } from "node:module";
var REPO = new URL("../../../", import.meta.url).pathname.replace(/\/$/, "");
var require = createRequire(REPO + "/package.json");
var { chromium } = require("playwright");
var { createServer } = await import(
  REPO + "/node_modules/vite/dist/node/index.js"
);
var { seeded } = await import(
  REPO + "/packages/isometrica/tools/world/page.mjs"
);
var root = REPO + "/apps/city-sim";
var server = await createServer({
  root: root,
  configFile: root + "/vite.config.js",
  logLevel: "error",
  server: { port: 0, host: "127.0.0.1", hmr: false, watch: null },
});
await server.listen();
var base = server.resolvedUrls.local[0].replace(/\/$/, "");
var browser = await chromium.launch({
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--js-flags=--expose-gc",
  ],
});
var context = await browser.newContext({
  viewport: { width: 1000, height: 625 },
  deviceScaleFactor: 0.2,
});
var page = await context.newPage();
var cdp = await context.newCDPSession(page);
await page.addInitScript(seeded(9));
await page.goto(base + "/?debug=off");
await page.waitForFunction(
  "window.world3d && window.world3d.view && window.world3d.view.progress() >= 1",
  null,
  { timeout: 240000 },
);
await page.evaluate(function () {
  var v = window.world3d.view;
  function frame() {
    return new Promise((r) => requestAnimationFrame(r));
  }
  window.__settle = async function () {
    for (var n = 0; n < 6000 && v.progress() < 1; n++) await frame();
    for (var k = 0; k < 5; k++) await frame();
  };
  window.__drive = async function (src, n, c0) {
    var move = new Function("i", "n", "c0", src);
    for (var i = 0; i < n; i++) {
      v.setCamera(move(i, n, c0));
      await frame();
    }
  };
});
await page.evaluate(
  "window.world3d.view.setCamera({ scale: " +
    625 / (2 * Math.tan((20 * Math.PI) / 180) * 40) +
    " })",
);
await page.evaluate("window.__settle()");

await page.evaluate("window.gc(); window.gc()");
var chunks = [];
cdp.on("HeapProfiler.addHeapSnapshotChunk", (p) => chunks.push(p.chunk));
await cdp.send("HeapProfiler.takeHeapSnapshot", { reportProgress: false });
var snap = JSON.parse(chunks.join(""));
var m = snap.snapshot.meta,
  nf = m.node_fields.length,
  ef = m.edge_fields.length,
  types = m.node_types[0],
  etypes = m.edge_types[0];
var iT = m.node_fields.indexOf("type"),
  iN = m.node_fields.indexOf("name"),
  iS = m.node_fields.indexOf("self_size"),
  iE = m.node_fields.indexOf("edge_count");
var nodes = snap.nodes,
  edges = snap.edges,
  S = snap.strings,
  N = nodes.length / nf;
// first retainer of each node (not weak, not shortcut)
var ret = new Int32Array(N).fill(-1),
  retEdge = new Int32Array(N).fill(-1),
  e = 0;
for (var n = 0; n < N; n++) {
  var c = nodes[n * nf + iE];
  for (var k = 0; k < c; k++, e += ef) {
    var et = etypes[edges[e]],
      to = edges[e + 2] / nf;
    if (et === "weak" || et === "shortcut") continue;
    if (ret[to] < 0 && to !== n) {
      ret[to] = n;
      retEdge[to] = e;
    }
  }
}
function nm(n) {
  return types[nodes[n * nf + iT]] + ":" + S[nodes[n * nf + iN]].slice(0, 40);
}
function en(eI) {
  var et = etypes[edges[eI]];
  return et === "element" || et === "hidden"
    ? "[" + edges[eI + 1] + "]"
    : "." + S[edges[eI + 1]];
}
var bufs = [];
for (n = 0; n < N; n++)
  if (S[nodes[n * nf + iN]] === "system / JSArrayBufferData") bufs.push(n);
var total = bufs.reduce((a, n) => a + nodes[n * nf + iS], 0);
console.log(
  bufs.length + " array buffers, " + (total / 1e6).toFixed(1) + " MB",
);
var hist = [
  [1 << 10, 0, 0],
  [1 << 14, 0, 0],
  [1 << 17, 0, 0],
  [1 << 20, 0, 0],
  [1 << 23, 0, 0],
  [Infinity, 0, 0],
];
bufs.forEach(function (n) {
  var s = nodes[n * nf + iS];
  for (var h of hist)
    if (s < h[0]) {
      h[1]++;
      h[2] += s;
      break;
    }
});
console.log(
  "by size: " +
    hist
      .map(
        (h) =>
          "<" +
          (h[0] === Infinity
            ? "inf"
            : h[0] >= 1 << 20
              ? (h[0] >> 20) + "MB"
              : (h[0] >> 10) + "KB") +
          ": " +
          h[1] +
          " buffers " +
          (h[2] / 1e6).toFixed(1) +
          " MB",
      )
      .join("; "),
);
// by the way to each: the chain of five holders, summed
var by = new Map();
bufs.forEach(function (n) {
  var s = nodes[n * nf + iS],
    chain = [],
    at = n;
  for (var d = 0; d < 7 && ret[at] >= 0; d++) {
    chain.push(en(retEdge[at]) + " of " + nm(ret[at]));
    at = ret[at];
  }
  var full = chain.join(" < "),
    key;
  if (/BufferAttribute/.test(full))
    key =
      "three BufferAttribute (geometry in the scene or kept by a view)" +
      (/ChunkLod/.test(full)
        ? " - ChunkLod"
        : /Lru/.test(full)
          ? " - Lru"
          : "");
  else if (/values of object:Lru/.test(full))
    key = "shared/lru cache (the worker's chunks kept, models)";
  else if (/\.writer of object:(\w+)/.test(full))
    key =
      "a mesh writer's working room: " +
      full.match(/\.writer of object:(\w+)/)[1];
  else if (/object:Shade/.test(full))
    key = "view3d Shade (the relief's shadow fields)";
  else if (
    /closure:curveDist|\.dither of|scope @110555|scope @148693/.test(full)
  )
    key = "terragen's world fields (module scope)";
  else if (/of object:Ground/.test(full)) key = "view3d Ground: " + chain[2];
  else if (/DataTexture|\.image of|Texture/.test(full))
    key = "a texture's pixels kept on the CPU";
  else
    key = chain
      .slice(2, 5)
      .join(" < ")
      .replace(/\[\d+\]/g, "[i]")
      .replace(/scope @\d+/g, "scope");
  var x = by.get(key) || [0, 0];
  x[0] += s;
  x[1]++;
  by.set(key, x);
});
console.log(
  "by who holds them (the typed array's holder and up), MB / buffers",
);
[...by]
  .sort((a, b) => b[1][0] - a[1][0])
  .slice(0, 45)
  .forEach((x) =>
    console.log(
      "  " +
        (x[1][0] / 1e6).toFixed(1).padStart(7) +
        String(x[1][1]).padStart(6) +
        "  " +
        x[0].slice(0, 230),
    ),
  );
await browser.close();
await server.close();
