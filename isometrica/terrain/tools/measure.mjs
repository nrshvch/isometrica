/**
 * Measures a world's ground and draws it: the terrain program's one tool
 * for "what is this world's shape" (skill `terrain`, §3). The same numbers
 * for the game's terrain and for any round's option, so they compare.
 *
 * Usage (from isometrica/):
 *   node terrain/tools/measure.mjs [--source terrain/rounds/NN-slug/a.mjs]
 *        [--out dir] [--px 1024] [--windows x,y;x,y...] [--wpx 512]
 *
 * A source is a module whose default export has height(x, y): the height
 * of grid point x, y (0..65535) in the game's steps, <= 0 water. Without
 * --source, the game's own (core/terrain getGridPointHeight).
 *
 * Writes <out>/world.png (the whole world, hypsometric + hillshade),
 * <out>/w<i>.png (a window, a tile a pixel) and <out>/measures.json;
 * prints one table.
 */
import { createServer } from "vite";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

var require = createRequire(import.meta.url),
  PNG = require("pngjs").PNG;

globalThis.window = globalThis;

var here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.join(here, "../..");

function options(argv) {
  var o = {
    source: null,
    out: "terrain/out/game",
    px: 1024,
    //the starting cities' ground (city-sim 5,600 out, food-rider 15,100),
    //the arctic, and the north
    windows: [
      [38368, 32768],
      [32768, 47868],
      [32768, 12368],
      [6000, 32768],
    ],
    wpx: 512,
  };

  for (var i = 0; i < argv.length; i++) {
    var a = argv[i];

    if (a === "--source") o.source = argv[++i];
    else if (a === "--out") o.out = argv[++i];
    else if (a === "--px") o.px = parseInt(argv[++i], 10);
    else if (a === "--wpx") o.wpx = parseInt(argv[++i], 10);
    else if (a === "--windows")
      o.windows = argv[++i].split(";").map((s) => s.split(",").map(Number));
    else throw new Error("unknown option " + a);
  }

  return o;
}

//heights of px by px points, size tiles across round cx, cy; row 0 north
function sample(height, cx, cy, size, px) {
  var a = new Int16Array(px * px),
    step = size / px,
    x0 = cx - size / 2,
    y0 = cy - size / 2;

  for (var r = 0; r < px; r++)
    for (var c = 0; c < px; c++) {
      var x = Math.floor(x0 + (c + 0.5) * step),
        y = Math.floor(y0 + (px - r - 0.5) * step);

      a[r * px + c] =
        x >= 0 && y >= 0 && x < 65536 && y < 65536 ? height(x, y) : -128;
    }

  return a;
}

//landmasses by 4-neighbour flood fill: their sizes in cells, largest first
function landmasses(a, px) {
  var seen = new Uint8Array(a.length),
    stack = new Int32Array(a.length),
    sizes = [];

  for (var i = 0; i < a.length; i++) {
    if (seen[i] || a[i] <= 0) continue;

    var n = 0,
      sp = 0;

    stack[sp++] = i;
    seen[i] = 1;

    while (sp > 0) {
      var p = stack[--sp],
        x = p % px,
        nb = [x > 0 ? p - 1 : -1, x < px - 1 ? p + 1 : -1, p - px, p + px];

      n++;

      for (var k = 0; k < 4; k++) {
        var q = nb[k];

        if (q >= 0 && q < a.length && !seen[q] && a[q] > 0) {
          seen[q] = 1;
          stack[sp++] = q;
        }
      }
    }

    sizes.push(n);
  }

  return sizes.sort((p, q) => q - p);
}

function measureWorld(a, px) {
  var land = 0,
    lo = 127,
    hi = -128,
    hist = {},
    cell = 65536 / px;

  for (var i = 0; i < a.length; i++) {
    if (a[i] === -128) continue;
    if (a[i] > 0) land++;
    lo = Math.min(lo, a[i]);
    hi = Math.max(hi, a[i]);
    hist[a[i]] = (hist[a[i]] || 0) + 1;
  }

  var sizes = landmasses(a, px),
    total = sizes.reduce((s, n) => s + n, 0) || 1,
    //how alike the world's regions are: land share in 8 x 8 regions
    R = 8,
    rs = px / R,
    shares = [];

  for (var ry = 0; ry < R; ry++)
    for (var rx = 0; rx < R; rx++) {
      var l = 0;

      for (var y = ry * rs; y < (ry + 1) * rs; y++)
        for (var x = rx * rs; x < (rx + 1) * rs; x++)
          if (a[y * px + x] > 0) l++;

      shares.push(l / (rs * rs));
    }

  var mean = shares.reduce((s, v) => s + v, 0) / shares.length,
    sd = Math.sqrt(
      shares.reduce((s, v) => s + (v - mean) * (v - mean), 0) / shares.length,
    );

  return {
    cellTiles: cell,
    land: land / a.length,
    min: lo,
    max: hi,
    heights: hist,
    landmasses: sizes.length,
    largestTiles: Math.round(sizes[0] * cell * cell) || 0,
    top1: (sizes[0] || 0) / total,
    top5: sizes.slice(0, 5).reduce((s, n) => s + n, 0) / total,
    //how many landmasses at least 1, 10, 100... cells
    sizeBins: [1, 10, 100, 1000, 10000, 100000].map(
      (b) => sizes.filter((n) => n >= b).length,
    ),
    regionLandSd: sd,
  };
}

//a window a tile a pixel: steps between grid points, relief in 32-tile cells
function measureWindow(a, px) {
  var steps = [0, 0, 0, 0],
    landPts = 0,
    C = 32,
    relief = { flat: 0, rolling: 0, hilly: 0, mountain: 0 },
    cells = 0;

  for (var y = 0; y < px; y++)
    for (var x = 0; x < px; x++) {
      var h = a[y * px + x];

      if (h <= 0) continue;
      landPts++;

      if (x < px - 1) steps[Math.min(3, Math.abs(h - a[y * px + x + 1]))]++;
      if (y < px - 1) steps[Math.min(3, Math.abs(h - a[(y + 1) * px + x]))]++;
    }

  for (var cy = 0; cy + C <= px; cy += C)
    for (var cx = 0; cx + C <= px; cx += C) {
      var lo = 127,
        hi = -128,
        l = 0;

      for (y = cy; y < cy + C; y++)
        for (x = cx; x < cx + C; x++) {
          h = a[y * px + x];
          if (h > 0) l++;
          lo = Math.min(lo, Math.max(0, h));
          hi = Math.max(hi, h);
        }

      if (l < (C * C) / 2) continue;
      cells++;

      var d = hi - lo;

      relief[
        d <= 1 ? "flat" : d <= 3 ? "rolling" : d <= 7 ? "hilly" : "mountain"
      ]++;
    }

  var n = steps.reduce((s, v) => s + v, 0) || 1;

  for (var k in relief) relief[k] = cells ? relief[k] / cells : 0;

  return {
    land: landPts / a.length,
    steps: steps.map((v) => v / n),
    relief: relief,
  };
}

function draw(a, px, cx, cy, size, Climate, file) {
  var png = new PNG({ width: px, height: px }),
    step = size / px,
    x0 = cx - size / 2,
    y0 = cy - size / 2;

  for (var r = 0; r < px; r++)
    for (var c = 0; c < px; c++) {
      var h = a[r * px + c],
        p = (r * px + c) * 4,
        col;

      if (h === -128) col = [0, 0, 0];
      else {
        var zone = Climate.zoneAt(
          Math.floor(x0 + (c + 0.5) * step),
          Math.floor(y0 + (px - r - 0.5) * step),
        );

        col = colour(h, zone);

        if (h > 0) {
          //light from the north-west, by the steps to the neighbours
          var w = c > 0 ? a[r * px + c - 1] : h,
            n = r > 0 ? a[(r - 1) * px + c] : h,
            shade = Math.max(
              0.55,
              Math.min(1.35, 1 + (h - w + (h - n)) * 0.12),
            );

          col = col.map((v) => Math.min(255, v * shade));
        }
      }

      png.data[p] = col[0];
      png.data[p + 1] = col[1];
      png.data[p + 2] = col[2];
      png.data[p + 3] = 255;
    }

  fs.writeFileSync(file, PNG.sync.write(png));
}

//sea by depth (ice where the climate freezes it), land by height in a
//hypsometric ramp tinted by the zone
var RAMP = [
  [0, [120, 170, 90]],
  [4, [170, 190, 110]],
  [10, [190, 160, 110]],
  [20, [150, 120, 100]],
  [40, [235, 235, 240]],
];

function mix(a, b, t) {
  return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t);
}

function colour(h, zone) {
  if (h <= 0) {
    var t = Math.min(1, -h / 16);

    return zone.water !== null
      ? mix([206, 226, 238], [170, 200, 222], t)
      : mix([74, 150, 214], [18, 46, 118], t);
  }

  var col = RAMP[RAMP.length - 1][1];

  for (var i = 1; i < RAMP.length; i++)
    if (h <= RAMP[i][0]) {
      col = mix(
        RAMP[i - 1][1],
        RAMP[i][1],
        (h - RAMP[i - 1][0]) / (RAMP[i][0] - RAMP[i - 1][0]),
      );
      break;
    }

  if (zone.id === "arctic" || zone.id === "polar")
    col = mix(col, [240, 244, 250], 0.6);
  else if (zone.id === "desert" || zone.id === "savannah")
    col = mix(col, [220, 190, 130], 0.5);

  return col;
}

function report(m) {
  var w = m.world,
    pct = (v) => (v * 100).toFixed(0) + "%";

  console.log("source: " + m.source);
  console.log(
    "world  land " +
      pct(w.land) +
      ", heights " +
      w.min +
      ".." +
      w.max +
      ", landmasses " +
      w.landmasses +
      " (cells " +
      w.cellTiles +
      " tiles)" +
      ", largest " +
      w.largestTiles +
      " tiles (" +
      pct(w.top1) +
      " of land; top 5 " +
      pct(w.top5) +
      ")",
  );
  console.log(
    "       landmasses >= 1/10/100/1k/10k/100k cells: " +
      w.sizeBins.join("/") +
      "; regions' land share sd " +
      w.regionLandSd.toFixed(3),
  );
  m.windows.forEach(function (v, i) {
    console.log(
      "w" +
        i +
        " " +
        v.at.join(",") +
        "  land " +
        pct(v.land) +
        "  steps 0/1/2/3+ " +
        v.steps.map(pct).join("/") +
        "  relief flat/rolling/hilly/mountain " +
        Object.values(v.relief).map(pct).join("/"),
    );
  });
}

var o = options(process.argv.slice(2)),
  server = await createServer({
    root: root,
    configFile: false,
    logLevel: "error",
    appType: "custom",
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });

try {
  var Climate = (await server.ssrLoadModule("/src/core/climate.js")).default,
    height;

  if (o.source) {
    var src = (await server.ssrLoadModule("/" + o.source)).default;

    height = (x, y) => src.height(x, y);
  } else {
    var Terrain = (await server.ssrLoadModule("/src/core/terrain.js")).default,
      terrain = new Terrain(null);

    height = (x, y) => terrain.getGridPointHeight(x, y);
  }

  fs.mkdirSync(o.out, { recursive: true });

  var world = sample(height, 32768, 32768, 65536, o.px),
    m = { source: o.source || "game", world: measureWorld(world, o.px) };

  draw(
    world,
    o.px,
    32768,
    32768,
    65536,
    Climate,
    path.join(o.out, "world.png"),
  );

  m.windows = o.windows.map(function (at, i) {
    var w = sample(height, at[0], at[1], o.wpx, o.wpx);

    draw(
      w,
      o.wpx,
      at[0],
      at[1],
      o.wpx,
      Climate,
      path.join(o.out, "w" + i + ".png"),
    );

    return Object.assign({ at: at }, measureWindow(w, o.wpx));
  });

  fs.writeFileSync(
    path.join(o.out, "measures.json"),
    JSON.stringify(m, null, 1),
  );
  report(m);
} finally {
  await server.close();
}
