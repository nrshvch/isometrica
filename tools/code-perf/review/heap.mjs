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
var caps = await page.evaluate("window.world3d.view.caps()"),
  start = await page.evaluate("window.world3d.view.getCamera({})");

async function usage(label) {
  await page.evaluate("window.gc(); window.gc()");
  var u = await cdp.send("Runtime.getHeapUsage");
  var s = await page.evaluate("JSON.stringify(window.world3d.view.stats())");
  console.log(
    label +
      ": JS heap used " +
      (u.usedSize / 1e6).toFixed(1) +
      " MB (of " +
      (u.totalSize / 1e6).toFixed(1) +
      "), typed arrays' and buffers' bytes " +
      ((u.backingStorageSize || 0) / 1e6).toFixed(1) +
      " MB, embedder " +
      ((u.embedderHeapUsedSize || 0) / 1e6).toFixed(1) +
      " MB",
  );
  console.log("   view.stats: " + s.slice(0, 600));
  return u;
}
async function snapshot(label) {
  var chunks = [];
  var on = (p) => chunks.push(p.chunk);
  cdp.on("HeapProfiler.addHeapSnapshotChunk", on);
  await cdp.send("HeapProfiler.takeHeapSnapshot", {
    reportProgress: false,
    captureNumericValue: false,
  });
  cdp.off("HeapProfiler.addHeapSnapshotChunk", on);
  var snap = JSON.parse(chunks.join(""));
  var f = snap.snapshot.meta.node_fields,
    nf = f.length,
    types = snap.snapshot.meta.node_types[0];
  var iT = f.indexOf("type"),
    iN = f.indexOf("name"),
    iS = f.indexOf("self_size");
  var by = new Map(),
    byType = new Map(),
    nodes = snap.nodes,
    total = 0,
    count = 0;
  for (var i = 0; i < nodes.length; i += nf) {
    var t = types[nodes[i + iT]],
      name = snap.strings[nodes[i + iN]],
      size = nodes[i + iS];
    total += size;
    count++;
    var bt = byType.get(t) || [0, 0];
    bt[0] += size;
    bt[1]++;
    byType.set(t, bt);
    var key =
      t === "object" || t === "closure"
        ? t + " " + name
        : t === "native"
          ? "native " + name.replace(/\d+/g, "#")
          : t === "array" || t === "hidden" || t === "object shape"
            ? t + " " + name.slice(0, 30)
            : t;
    var e = by.get(key) || [0, 0];
    e[0] += size;
    e[1]++;
    by.set(key, e);
  }
  console.log(
    "\n" +
      label +
      ": " +
      count +
      " heap nodes, " +
      (total / 1e6).toFixed(1) +
      " MB self size in the snapshot",
  );
  console.log(
    "  by type: " +
      [...byType]
        .sort((a, b) => b[1][0] - a[1][0])
        .slice(0, 10)
        .map((e) => e[0] + " " + (e[1][0] / 1e6).toFixed(1) + " MB/" + e[1][1])
        .join("; "),
  );
  console.log("  the largest kinds (MB, how many)");
  [...by]
    .sort((a, b) => b[1][0] - a[1][0])
    .slice(0, 30)
    .forEach((e) =>
      console.log(
        "   " +
          (e[1][0] / 1e6).toFixed(2).padStart(8) +
          String(e[1][1]).padStart(9) +
          "  " +
          e[0],
      ),
    );
  console.log("  the most numerous objects");
  [...by]
    .filter((e) => /^(object|closure) /.test(e[0]))
    .sort((a, b) => b[1][1] - a[1][1])
    .slice(0, 25)
    .forEach((e) =>
      console.log(
        "   " +
          String(e[1][1]).padStart(9) +
          (e[1][0] / 1e6).toFixed(2).padStart(8) +
          " MB  " +
          e[0],
      ),
    );
}
await usage("the game standing at its start (seed 9, a town in sight)");
await snapshot("snapshot at the start");
await page.evaluate(
  (a) => window.__drive(a[0], a[1], a[2]),
  [
    "return { scale: " +
      caps.scaleMin +
      ", x: c0.x + 12 * (i + 1) * 0.8, y: c0.y - 12 * (i + 1) * 0.6 };",
    150,
    start,
  ],
);
await page.evaluate("window.__settle()");
await usage("\nafter 150 frames panned far (1800 tiles), standing there");
await page.evaluate((c) => window.world3d.view.setCamera(c), start);
await page.evaluate("window.__settle()");
await usage("back at the start");
await snapshot("snapshot back at the start");
await browser.close();
await server.close();
