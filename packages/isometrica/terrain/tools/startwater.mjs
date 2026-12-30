/**
 * How far a new city's start is from water (round 07): start spots from a
 * source's startSpot (the game's: src/terragen/index.js) for --seeds
 * random seeds, and from each the nearest sea and the nearest inland water
 * (src.water: rivers, lakes) by rings outward - every 4 tiles near, ever
 * coarser far (r/50). Also the water tiles a screen shows round the start.
 *
 * Usage (from isometrica/):
 *   node terrain/tools/startwater.mjs [--source <module>] [--seeds 40]
 *        [--max 4000] [--json out.json] [--land 1]
 *
 * --land 1: not start spots but any land in the temperate zone (the
 * world's own reach from water, whatever the start rule).
 *
 * The source: default export {height, water}, and startSpot(random) as a
 * named export (else the game's startSpot over its Earth).
 */
import { createServer } from "vite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

var here = path.dirname(fileURLToPath(import.meta.url)),
  o = { source: null, seeds: 40, max: 4000, json: null, land: 0 };

for (var i = 2; i < process.argv.length; i += 2) {
  var a = process.argv[i].slice(2),
    v = process.argv[i + 1];

  o[a] = a === "source" || a === "json" ? v : +v;
}

globalThis.window = globalThis;

var server = await createServer({
  root: path.join(here, "../.."),
  configFile: false,
  logLevel: "error",
  appType: "custom",
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});

try {
  var t0 = Date.now(),
    src,
    startSpot;

  if (o.source) {
    var m = await server.ssrLoadModule("/" + o.source);

    src = m.default;
    startSpot = m.startSpot;
  }
  if (!startSpot || !src) {
    var game = await server.ssrLoadModule("/src/terragen/index.js");

    src = src || game.useTerragen().earth;
    startSpot = startSpot || game.startSpot;
  }
  if (o.land) {
    var Climate = (await server.ssrLoadModule("/src/core/climate.js")).default;

    startSpot = (random) => {
      for (;;) {
        var x = Math.round(2768 + random() * 60000),
          y = Math.round(2768 + random() * 60000);

        if (src.height(x, y) > 0 && Climate.zoneAt(x, y).id === "temperate")
          return [x, y];
      }
    };
  }
  console.log("built in", ((Date.now() - t0) / 1000).toFixed(1), "s");
  run();
} finally {
  await server.close();
}

function rng(seed) {
  return () => (
    (seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0),
    (seed ^ (seed >>> 13)) / 4294967296
  );
}

//the nearest tile passing test, by rings out from (x, y), up to max
function nearest(x, y, test, max) {
  if (test(x, y)) return 0;
  for (var r = 4; r <= max; r += Math.max(4, Math.round(r / 50))) {
    var ds = Math.max(3, r / 50),
      k = Math.ceil((2 * Math.PI * r) / ds);

    for (var j = 0; j < k; j++) {
      var a = (j / k) * 2 * Math.PI;

      if (
        test(Math.round(x + r * Math.cos(a)), Math.round(y + r * Math.sin(a)))
      )
        return r;
    }
  }
  return Infinity;
}

//water tiles within r tiles (every 2nd tile, scaled)
function seen(x, y, r, test) {
  var n = 0,
    all = 0;

  for (var j = -r; j <= r; j += 2)
    for (var i = -r; i <= r; i += 2) {
      if (i * i + j * j > r * r) continue;
      all++;
      if (test(x + i, y + j)) n++;
    }
  return n / all;
}

function run() {
  var sea = (x, y) => src.height(x, y) <= 0,
    inland = (x, y) =>
      !!(src.water && src.height(x, y) > 0 && src.water(x + 0.5, y + 0.5)),
    any = (x, y) => sea(x, y) || inland(x, y),
    rows = [];

  for (var s = 1; s <= o.seeds; s++) {
    var t = Date.now(),
      [x, y] = startSpot(rng(s * 7919)),
      ds = nearest(x, y, sea, o.max),
      dw = nearest(x, y, inland, Math.min(o.max, 1500)),
      row = {
        seed: s,
        x,
        y,
        sea: ds,
        inland: dw,
        any: Math.min(ds, dw),
        //a 1080p screen at the farthest zoom (0.5) shows ~45 tiles round
        //the middle, at zoom 1 ~22 (tile 64 px wide, 32 tall)
        screen45: seen(x, y, 45, any),
        ms: Date.now() - t,
      };

    rows.push(row);
    console.log(
      [s, x, y, ds, dw, (row.screen45 * 100).toFixed(1) + "%", row.ms].join(
        "\t",
      ),
    );
  }

  var q = (k, p) => {
      var v = rows.map((r) => r[k]).sort((a, b) => a - b);

      return v[Math.min(v.length - 1, Math.floor(p * v.length))];
    },
    within = (k, d) => rows.filter((r) => r[k] <= d).length / rows.length;

  console.log("\n| measure | median | p90 | max | within 45 | 150 | 400 |");
  for (var k of ["sea", "inland", "any"])
    console.log(
      `| ${k} | ${q(k, 0.5)} | ${q(k, 0.9)} | ${q(k, 1)} | ${(within(k, 45) * 100).toFixed(0)}% | ${(within(k, 150) * 100).toFixed(0)}% | ${(within(k, 400) * 100).toFixed(0)}% |`,
    );
  console.log(
    "water on the first screen (45 tiles), starts with any:",
    ((rows.filter((r) => r.screen45 > 0).length / rows.length) * 100).toFixed(
      0,
    ) + "%",
  );
  if (o.json) fs.writeFileSync(o.json, JSON.stringify(rows, null, 1));
}
