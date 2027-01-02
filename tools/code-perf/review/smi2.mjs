// chunkmesh.touched copied out of the game (strict, as a module's code is),
// and cut down a piece at a time: which piece allocates, by the row.
//   node smi2.mjs
import { createRequire } from "node:module";
var require = createRequire(
  new URL("../../../package.json", import.meta.url).pathname,
);
var { chromium } = require("playwright");

var SRC = `"use strict";
var CHUNK = 48, ACROSS = Math.ceil(65536 / CHUNK), ROCK_REACH = 3, CORNERS = [0, 0, 0, 0];
function Terrain() { this.store = { isDug: function () { return false; } }; this.shaped = false; }
Terrain.convertToIndex = function (x, y) { return (y << 16) ^ x; };
Terrain.prototype.isShaped = function () { return this.shaped; };
Terrain.prototype.anyBare = function () { return false; };
Terrain.prototype.shapedHeight = function (t) { return undefined; };
Terrain.prototype.ownInto = function (t, out) { return false; };
function Buildings() { this.byTile = Object.create(null); this.map = new Map(); }
Buildings.prototype.get = function (idx, y) {
  if (arguments.length === 2) idx = Terrain.convertToIndex(idx, y);
  return this.byTile[idx] || null;
};
Buildings.prototype.getPlain = function (idx) { return this.byTile[idx] || null; };
Buildings.prototype.getMap = function (idx) { var v = this.map.get(idx); return v === undefined ? null : v; };
Buildings.prototype.getXY = function (x, y) { var v = this.map.get((y << 16) ^ x); return v === undefined ? null : v; };
Buildings.prototype.getU = function (x, y) { var v = this.map.get(y * 65536 + x); return v === undefined ? null : v; };
function Ambient() { this._usedTiles = new Set(); this.usedMap = new Map(); }
Ambient.prototype.used = function (tile) { return this._usedTiles.has(+tile); };
Ambient.prototype.usedNoPlus = function (tile) { return this._usedTiles.has(tile); };
Ambient.prototype.usedMapHas = function (tile) { return this.usedMap.has(tile); };
Ambient.prototype.usedXY = function (x, y) { return this.usedMap.has((y << 16) ^ x); };

var core = { terrain: new Terrain(), envService: new Ambient(), buildingService: new Buildings() };
// a town's worth, at each of the rows tried
[1000, 30116, 40000].forEach(function (y0) {
  for (var y = y0 + 500; y < y0 + 530; y++) for (var x = 30000; x < 30040; x++) {
    var t = (y << 16) ^ x;
    if ((x + y) % 3 === 0) { core.buildingService.byTile[t] = { t: t }; core.buildingService.map.set(t, { t: t }); }
    if ((x + y) % 5 === 0) { core.envService._usedTiles.add(t); core.envService.usedMap.set(t, true); }
  }
});

function head(key) {
  return "var terrain = core.terrain, shaped = terrain.isShaped(), ambient = core.envService, buildings = core.buildingService," +
    "cx = key % ACROSS, cy = (key / ACROSS) | 0, x0 = Math.max(0, cx * CHUNK - ROCK_REACH), y0 = Math.max(0, cy * CHUNK - ROCK_REACH)," +
    "x1 = Math.min(0xffff, cx * CHUNK + CHUNK + ROCK_REACH + 1), y1 = Math.min(0xffff, cy * CHUNK + CHUNK + ROCK_REACH + 1), x, y;" +
    "if (terrain.store.isDug(x0, y0, x1, y1)) return true; if (terrain.anyBare(x0, y0, x1, y1)) return true;";
}
var V = {
  "as written": "for (y = y0; y <= y1; y++) { var row = Terrain.convertToIndex(0, y); for (x = x0; x <= x1; x++) { var t = row ^ x; if ((shaped && (terrain.shapedHeight(t) !== undefined || terrain.ownInto(t, CORNERS))) || buildings.get(t) !== null || ambient.used(t)) return true; } } return false;",
  "no shaped test": "for (y = y0; y <= y1; y++) { var row = Terrain.convertToIndex(0, y); for (x = x0; x <= x1; x++) { var t = row ^ x; if (buildings.get(t) !== null || ambient.used(t)) return true; } } return false;",
  "get alone": "for (y = y0; y <= y1; y++) { var row = Terrain.convertToIndex(0, y); for (x = x0; x <= x1; x++) { var t = row ^ x; if (buildings.get(t) !== null) return true; } } return false;",
  "getPlain alone (no arguments)": "for (y = y0; y <= y1; y++) { var row = Terrain.convertToIndex(0, y); for (x = x0; x <= x1; x++) { var t = row ^ x; if (buildings.getPlain(t) !== null) return true; } } return false;",
  "getMap alone": "for (y = y0; y <= y1; y++) { var row = Terrain.convertToIndex(0, y); for (x = x0; x <= x1; x++) { var t = row ^ x; if (buildings.getMap(t) !== null) return true; } } return false;",
  "used alone (+tile, Set)": "for (y = y0; y <= y1; y++) { var row = Terrain.convertToIndex(0, y); for (x = x0; x <= x1; x++) { var t = row ^ x; if (ambient.used(t)) return true; } } return false;",
  "used without + (Set)": "for (y = y0; y <= y1; y++) { var row = Terrain.convertToIndex(0, y); for (x = x0; x <= x1; x++) { var t = row ^ x; if (ambient.usedNoPlus(t)) return true; } } return false;",
  "used by a Map's has": "for (y = y0; y <= y1; y++) { var row = Terrain.convertToIndex(0, y); for (x = x0; x <= x1; x++) { var t = row ^ x; if (ambient.usedMapHas(t)) return true; } } return false;",
  "getMap + Map's has": "for (y = y0; y <= y1; y++) { var row = Terrain.convertToIndex(0, y); for (x = x0; x <= x1; x++) { var t = row ^ x; if (buildings.getMap(t) !== null || ambient.usedMapHas(t)) return true; } } return false;",
  "by x, y: Maps, the number made inside": "for (y = y0; y <= y1; y++) { for (x = x0; x <= x1; x++) { if (buildings.getXY(x, y) !== null || ambient.usedXY(x, y)) return true; } } return false;",
  "by x, y: y * 65536 + x (unsigned) in a Map": "for (y = y0; y <= y1; y++) { for (x = x0; x <= x1; x++) { if (buildings.getU(x, y) !== null) return true; } } return false;",
};
var F = {};
Object.keys(V).forEach(function (k) { F[k] = new Function("core", "Terrain", "CHUNK", "ACROSS", "ROCK_REACH", "CORNERS", "key", '"use strict";' + head() + V[k]); });
window.__names = Object.keys(V);
window.__run = function (name, row, times) {
  var f = F[name], hits = 0, t = performance.now();
  for (var k = 0; k < times; k++) for (var i = 0; i < 40; i++) if (f(core, Terrain, CHUNK, ACROSS, ROCK_REACH, CORNERS, row * ACROSS + 826 + i)) hits++;
  return { ms: performance.now() - t, hits: hits, calls: times * 40 };
};`;

var browser = await chromium.launch();
var page = await browser.newPage();
var cdp = await page.context().newCDPSession(page);
await page.goto("about:blank");
await page.addScriptTag({ content: SRC });
var names = await page.evaluate("window.__names");
var ROWS = [
  ["y~30116", 627],
  ["y~1000", 20],
  ["y~40000", 833],
];
console.log(
  "chromium " +
    browser.version() +
    "; bytes a tile / ns a tile (3136 tiles a call), every row warmed first",
);
console.log("".padEnd(46) + ROWS.map((r) => r[0].padStart(18)).join(""));
for (var name of names) {
  for (var k = 0; k < 6; k++)
    for (var r of ROWS)
      await page.evaluate((a) => window.__run(a[0], a[1], 10), [name, r[1]]);
  var line = name.padEnd(46);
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
