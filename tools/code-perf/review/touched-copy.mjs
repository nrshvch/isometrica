// chunkmesh.touched, in the game itself: bytes and ms a call by the chunk's
// row, as written and with its callees swapped one at a time - to find the
// allocation site the audit's finding 9 puts down to the tile's number.
//   node touched.mjs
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
var info = await page.evaluate(async function () {
  var url = performance
    .getEntriesByType("resource")
    .map((r) => r.name)
    .filter((n) => /view3d\/chunkmesh\.js/.test(n))[0];
  var m = await import(url);
  var w = window.world3d,
    core = w.core,
    b = core.buildingService,
    a = core.envService,
    Terrain = core.terrain.constructor;
  var CH = m.CHUNK,
    AC = m.ACROSS;
  var BM = new Map(),
    UM = new Map();
  for (var k in b.byTile) if (b.byTile[k]) BM.set(+k, b.byTile[k]);
  a._usedTiles.forEach(function (t) {
    UM.set(t, true);
  });
  var head =
    "var terrain = core.terrain, shaped = terrain.isShaped(), ambient = core.envService, buildings = core.buildingService," +
    "cx = key % ACROSS, cy = (key / ACROSS) | 0, x0 = Math.max(0, cx * CHUNK - ROCK_REACH), y0 = Math.max(0, cy * CHUNK - ROCK_REACH)," +
    "x1 = Math.min(0xffff, cx * CHUNK + CHUNK + ROCK_REACH + 1), y1 = Math.min(0xffff, cy * CHUNK + CHUNK + ROCK_REACH + 1), x, y;" +
    "if (terrain.store.isDug(x0, y0, x1, y1)) return true; if (terrain.anyBare(x0, y0, x1, y1)) return true;";
  var V = {
    "the game's own touched": null,
    "a copy of it, as written":
      "for (y = y0; y <= y1; y++) { var row = Terrain.convertToIndex(0, y); for (x = x0; x <= x1; x++) { var t = row ^ x; if ((shaped && (terrain.shapedHeight(t) !== undefined || terrain.ownInto(t, CORNERS))) || buildings.get(t) !== null || ambient.used(t)) return true; } } return false;",
    "copy, row = y << 16":
      "for (y = y0; y <= y1; y++) { var row = y << 16; for (x = x0; x <= x1; x++) { var t = row ^ x; if ((shaped && (terrain.shapedHeight(t) !== undefined || terrain.ownInto(t, CORNERS))) || buildings.get(t) !== null || ambient.used(t)) return true; } } return false;",
    "copy, no shaped test":
      "for (y = y0; y <= y1; y++) { var row = Terrain.convertToIndex(0, y); for (x = x0; x <= x1; x++) { var t = row ^ x; if (buildings.get(t) !== null || ambient.used(t)) return true; } } return false;",
    "copy, get alone":
      "for (y = y0; y <= y1; y++) { var row = Terrain.convertToIndex(0, y); for (x = x0; x <= x1; x++) { var t = row ^ x; if (buildings.get(t) !== null) return true; } } return false;",
    "copy, used alone":
      "for (y = y0; y <= y1; y++) { var row = Terrain.convertToIndex(0, y); for (x = x0; x <= x1; x++) { var t = row ^ x; if (ambient.used(t)) return true; } } return false;",
    "copy, both asked of Maps (the same data)":
      "for (y = y0; y <= y1; y++) { var row = Terrain.convertToIndex(0, y); for (x = x0; x <= x1; x++) { var t = row ^ x; if ((shaped && (terrain.shapedHeight(t) !== undefined || terrain.ownInto(t, CORNERS))) || BM.get(t) !== undefined || UM.has(t)) return true; } } return false;",
    "copy, no look-up at all":
      "var s = 0; for (y = y0; y <= y1; y++) { var row = Terrain.convertToIndex(0, y); for (x = x0; x <= x1; x++) { var t = row ^ x; s = (s + (t & 3)) | 0; } } return s < 0;",
  };
  var F = {};
  Object.keys(V).forEach(function (k) {
    F[k] =
      V[k] === null
        ? function (core, T, C, A, R, CO, BM, UM, key) {
            return m.touched(core, key);
          }
        : new Function(
            "core",
            "Terrain",
            "CHUNK",
            "ACROSS",
            "ROCK_REACH",
            "CORNERS",
            "BM",
            "UM",
            "key",
            '"use strict";' + head + V[k],
          );
  });
  var CORNERS = [0, 0, 0, 0];
  window.__names = Object.keys(V);
  window.__run = function (name, row, times) {
    var c = w.view.getCamera({}),
      cx = ((c.x / CH) | 0) + 40,
      f = F[name],
      hits = 0,
      t = performance.now();
    for (var k = 0; k < times; k++)
      for (var i = 0; i < 40; i++)
        if (f(core, Terrain, CH, AC, 3, CORNERS, BM, UM, row * AC + cx + i))
          hits++;
    return { ms: performance.now() - t, hits: hits, calls: times * 40 };
  };
  return {
    cam: w.view.getCamera({}),
    chunk: CH,
    buildings: BM.size,
    used: UM.size,
    shaped: core.terrain.isShaped(),
  };
});
console.log(JSON.stringify(info));
var names = await page.evaluate("window.__names");
var ROWS = [
  ["y~" + Math.round(info.cam.y), Math.floor(info.cam.y / info.chunk)],
  ["y~1000", 20],
  ["y~40000", 833],
];
console.log(
  "in the game's page, on the game's world: bytes a tile / ns a tile (3136 tiles a call), every row warmed first",
);
console.log("".padEnd(44) + ROWS.map((r) => r[0].padStart(18)).join(""));
for (var name of names) {
  for (var k = 0; k < 6; k++)
    for (var r of ROWS)
      await page.evaluate((a) => window.__run(a[0], a[1], 10), [name, r[1]]);
  var line = name.padEnd(44);
  for (r of ROWS) {
    await cdp.send("HeapProfiler.startSampling", {
      samplingInterval: 256,
      includeObjectsCollectedByMajorGC: true,
      includeObjectsCollectedByMinorGC: true,
    });
    var res = await page.evaluate(
      (a) => window.__run(a[0], a[1], 10),
      [name, r[1]],
    );
    var prof = (await cdp.send("HeapProfiler.stopSampling")).profile,
      total = 0;
    (function walk(n) {
      total += n.selfSize;
      n.children.forEach(walk);
    })(prof.head);
    line += (
      (total / res.calls / 3136).toFixed(1) +
      " B " +
      Math.round((res.ms * 1e6) / res.calls / 3136) +
      " ns" +
      (res.hits ? "!" : "")
    ).padStart(18);
  }
  console.log(line);
}
await browser.close();
await server.close();
