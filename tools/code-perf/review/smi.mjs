// Audit finding 9, tested alone: what does a tile's number (y << 16) ^ x cost
// in Chromium, by the row it is on? Bytes allocated an iteration, by V8's
// sampling heap profiler (interval 128 bytes), each loop warmed up first.
//   node smi.mjs
import { createRequire } from "node:module";
var require = createRequire(
  new URL("../../../package.json", import.meta.url).pathname,
);
var { chromium } = require("playwright");

function pageCode() {
  // a callee too big to be put inline (a body never run, but counted)
  var big = "";
  for (var i = 0; i < 400; i++)
    big +=
      "s = (s + t * " + (i + 3) + ") | 0; s ^= s >>> " + ((i % 13) + 1) + ";";
  var bigCallee = new Function(
    "t",
    "var s = 0; if (t === -12345) {" + big + "} return (t & 1) + s;",
  );
  var bigCalleeXY = new Function(
    "x",
    "y",
    "var s = 0; if (x === -12345) {" + big + "} return ((x ^ y) & 1) + s;",
  );
  var bigRet = new Function(
    "x",
    "y",
    "var s = 0; if (x === -12345) {" + big + "} return ((y << 16) ^ x) + s;",
  );

  function Buildings() {
    this.byTile = Object.create(null);
    this.byMap = new Map();
  }
  Buildings.prototype.get = function (idx, y) {
    if (arguments.length === 2) idx = (y << 16) ^ idx;
    return this.byTile[idx] || null;
  };
  Buildings.prototype.getMap = function (idx) {
    return this.byMap.get(idx) || null;
  };
  function Ambient() {
    this._usedTiles = new Set();
  }
  Ambient.prototype.used = function (tile) {
    return this._usedTiles.has(+tile);
  };

  var W = {};

  // populate as a town would: some thousands of tiles of several rows
  function world(y0) {
    var b = new Buildings(),
      a = new Ambient(),
      rec = { tile: 0, other: null },
      list = [];
    for (var y = y0 + 500; y < y0 + 560; y++)
      for (var x = 30000; x < 30060; x++) {
        var t = (y << 16) ^ x;
        if ((x + y) % 3 === 0) {
          b.byTile[t] = { t: t };
          b.byMap.set(t, { t: t });
        }
        if ((x + y) % 5 === 0) a._usedTiles.add(t);
      }
    return {
      b: b,
      a: a,
      rec: rec,
      list: list,
      map: b.byMap,
      set: a._usedTiles,
      dict: b.byTile,
    };
  }

  var SC = {
    // the loop of chunkmesh.touched, as written (shaped false)
    touched: function (w, y0, n) {
      var hits = 0;
      for (var y = y0; y < y0 + n; y++) {
        var row = (y << 16) ^ 0;
        for (var x = 29900; x < 30000; x++) {
          var t = row ^ x;
          if (w.b.get(t) !== null || w.a.used(t)) hits++;
        }
      }
      return hits;
    },
    touchedMap: function (w, y0, n) {
      var hits = 0;
      for (var y = y0; y < y0 + n; y++) {
        var row = (y << 16) ^ 0;
        for (var x = 29900; x < 30000; x++) {
          var t = row ^ x;
          if (w.b.getMap(t) !== null || w.a.used(t)) hits++;
        }
      }
      return hits;
    },
    dictOnly: function (w, y0, n) {
      var hits = 0,
        d = w.dict;
      for (var y = y0; y < y0 + n; y++)
        for (var x = 29900; x < 30000; x++)
          if (d[(y << 16) ^ x] !== undefined) hits++;
      return hits;
    },
    setHas: function (w, y0, n) {
      var hits = 0,
        s = w.set;
      for (var y = y0; y < y0 + n; y++)
        for (var x = 29900; x < 30000; x++) if (s.has((y << 16) ^ x)) hits++;
      return hits;
    },
    mapGet: function (w, y0, n) {
      var hits = 0,
        m = w.map;
      for (var y = y0; y < y0 + n; y++)
        for (var x = 29900; x < 30000; x++)
          if (m.get((y << 16) ^ x) !== undefined) hits++;
      return hits;
    },
    callBig: function (w, y0, n) {
      var s = 0;
      for (var y = y0; y < y0 + n; y++)
        for (var x = 29900; x < 30000; x++)
          s = (s + bigCallee((y << 16) ^ x)) | 0;
      return s;
    },
    callBigXY: function (w, y0, n) {
      var s = 0;
      for (var y = y0; y < y0 + n; y++)
        for (var x = 29900; x < 30000; x++) s = (s + bigCalleeXY(x, y)) | 0;
      return s;
    },
    retBig: function (w, y0, n) {
      var s = 0;
      for (var y = y0; y < y0 + n; y++)
        for (var x = 29900; x < 30000; x++) s = (s + (bigRet(x, y) & 7)) | 0;
      return s;
    },
    // kept in a field that has only ever held numbers
    field: function (w, y0, n) {
      var r = w.rec,
        s = 0;
      for (var y = y0; y < y0 + n; y++)
        for (var x = 29900; x < 30000; x++) {
          r.tile = (y << 16) ^ x;
          s = (s + (r.tile & 1)) | 0;
        }
      return s;
    },
    // kept in a field that sometimes holds null (a tagged field)
    fieldTagged: function (w, y0, n) {
      var r = w.rec,
        s = 0;
      for (var y = y0; y < y0 + n; y++)
        for (var x = 29900; x < 30000; x++) {
          r.other = (y << 16) ^ x;
          s = (s + (r.other & 1)) | 0;
        }
      return s;
    },
    // unsigned: (y * 65536 + x) is past 31 bits from row 16384 too
    setHasUnsigned: function (w, y0, n) {
      var hits = 0,
        s = w.set;
      for (var y = y0; y < y0 + n; y++)
        for (var x = 29900; x < 30000; x++) if (s.has(y * 65536 + x)) hits++;
      return hits;
    },
  };

  window.__scenarios = Object.keys(SC);
  window.__prep = function (y0) {
    W[y0] = world(y0);
  };
  // every scenario sees all three rows while it warms, as the game's code does
  window.__run = function (name, y0, rows) {
    return SC[name](W[y0], y0, rows);
  };
}

var browser = await chromium.launch({ args: ["--enable-precise-memory-info"] });
var page = await browser.newPage();
var cdp = await page.context().newCDPSession(page);
await page.goto("about:blank");
await page.evaluate("(" + pageCode.toString() + ")()");
var names = await page.evaluate("window.__scenarios");
var ROWS = [
  ["y 1000 (Smi)", 1000],
  ["y 20000 (>2^30)", 20000],
  ["y 40000 (negative)", 40000],
];
for (var r of ROWS) await page.evaluate("window.__prep(" + r[1] + ")");
console.log("chromium " + browser.version());
console.log("bytes an iteration (a tile), 1,000,000 iterations, warmed\n");
console.log(
  "scenario".padEnd(18) + ROWS.map((r) => r[0].padStart(20)).join(""),
);
var N = 10000; // rows of 100 tiles
for (var name of names) {
  // warm: all three rows, several times, so the code is compiled for all
  for (var k = 0; k < 6; k++)
    for (r of ROWS)
      await page.evaluate("window.__run('" + name + "', " + r[1] + ", 3000)");
  var line = name.padEnd(18);
  for (r of ROWS) {
    await cdp.send("HeapProfiler.startSampling", {
      samplingInterval: 128,
      includeObjectsCollectedByMajorGC: true,
      includeObjectsCollectedByMinorGC: true,
    });
    await page.evaluate(
      "window.__run('" + name + "', " + r[1] + ", " + N + ")",
    );
    var prof = (await cdp.send("HeapProfiler.stopSampling")).profile;
    var total = 0;
    (function walk(n) {
      total += n.selfSize;
      n.children.forEach(walk);
    })(prof.head);
    line += (total / (N * 100)).toFixed(2).padStart(20);
  }
  console.log(line);
}
await browser.close();
