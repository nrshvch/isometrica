/**
 * Measures a world's ground and draws it: the terrain program's one tool
 * for "what is this world's shape" (skill `terrain`, §3). The same numbers
 * for the game's terrain and for any round's option, so they compare.
 *
 * Usage (from isometrica/):
 *   node terrain/tools/measure.mjs [--source terrain/rounds/NN-slug/a.mjs]
 *        [--out dir] [--px 1024] [--windows x,y;x,y...] [--wpx 512]
 * A window is given by its centre, x,y in tiles; pictures have north
 * (higher y) at the top, so row 0 is the window's highest y.
 * A source's windows are picked from its world unless given: its highest
 * point, the most land in the green ring, a coast there, the north.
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

var OUT = -32768;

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
      ((o.windows = argv[++i].split(";").map((s) => s.split(",").map(Number))),
        (o.windowsGiven = true));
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
        x >= 0 && y >= 0 && x < 65536 && y < 65536 ? height(x, y) : OUT;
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
    lo = Infinity,
    hi = -Infinity,
    hist = {},
    cell = 65536 / px;

  for (var i = 0; i < a.length; i++) {
    if (a[i] === OUT) continue;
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
    belts: belts(a, px, Math.max(12, Math.round(hi / 3))),
    //the same over heights averaged 5x5 cells: a range cut by its valleys
    //(and the samples) still one belt (round 04)
    beltsSmooth: belts(box(a, px, 2), px, Math.max(12, Math.round(hi / 3))),
    widestOceanTiles: Math.round(widestOcean(a, px) * cell),
  };
}

//a box average, r cells each way (sea and land alike)
function box(a, px, r) {
  var out = new Float32Array(a.length);

  for (var y = 0; y < px; y++)
    for (var x = 0; x < px; x++) {
      var s = 0,
        n = 0;

      for (var dy = -r; dy <= r; dy++)
        for (var dx = -r; dx <= r; dx++) {
          var u = x + dx,
            v = y + dy;

          if (u < 0 || v < 0 || u >= px || v >= px || a[v * px + u] === OUT)
            continue;
          s += a[v * px + u];
          n++;
        }
      out[y * px + x] = n ? s / n : 0;
    }

  return out;
}

//mountain belts: connected cells at least a third of the highest point
//(and 12 steps), as long as their longer side; those over 1,000 tiles
function belts(a, px, t) {
  var m = new Int16Array(a.length),
    cell = 65536 / px,
    seen = new Uint8Array(a.length),
    stack = [],
    lengths = [];

  for (var i = 0; i < a.length; i++) m[i] = a[i] >= t ? 1 : 0;

  for (i = 0; i < a.length; i++) {
    if (seen[i] || !m[i]) continue;

    var x0 = Infinity,
      x1 = -1,
      y0 = Infinity,
      y1 = -1;

    stack.push(i);
    seen[i] = 1;

    while (stack.length) {
      var p = stack.pop(),
        x = p % px,
        y = (p - x) / px;

      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);

      for (var k = 0; k < 8; k++) {
        var dx = [1, -1, 0, 0, 1, 1, -1, -1][k],
          dy = [0, 0, 1, -1, 1, -1, 1, -1][k],
          q = p + dy * px + dx;

        if (x + dx < 0 || x + dx >= px || y + dy < 0 || y + dy >= px) continue;
        if (!seen[q] && m[q]) {
          seen[q] = 1;
          stack.push(q);
        }
      }
    }

    lengths.push(Math.round((Math.max(x1 - x0, y1 - y0) + 1) * cell));
  }

  lengths.sort((p, q) => q - p);

  return {
    threshold: t,
    over1000: lengths.filter((n) => n >= 1000).length,
    longest: lengths[0] || 0,
  };
}

//the widest open water: twice the farthest any water cell is from land, in
//cells (4-neighbour steps)
function widestOcean(a, px) {
  var d = new Int32Array(a.length).fill(-1),
    q = new Int32Array(a.length),
    head = 0,
    tail = 0,
    far = 0;

  for (var i = 0; i < a.length; i++)
    if (a[i] > 0) {
      d[i] = 0;
      q[tail++] = i;
    }

  while (head < tail) {
    var p = q[head++],
      x = p % px,
      nb = [x > 0 ? p - 1 : -1, x < px - 1 ? p + 1 : -1, p - px, p + px];

    for (var k = 0; k < 4; k++) {
      var n = nb[k];

      if (n < 0 || n >= a.length || d[n] >= 0 || a[n] === OUT) continue;
      d[n] = d[p] + 1;
      far = Math.max(far, d[n]);
      q[tail++] = n;
    }
  }

  return far * 2;
}

//windows where the world is worth a close look: its highest point, the
//biggest stretch of land in the green ring, a coast there, land in the north
function autoWindows(a, px) {
  var cell = 65536 / px,
    best = [null, null, null, null],
    score = [-Infinity, -Infinity, -Infinity, -Infinity],
    R = 4;

  for (var y = R; y < px - R; y += 2)
    for (var x = R; x < px - R; x += 2) {
      var h = a[y * px + x],
        l = 0,
        n = 0;

      for (var j = -R; j <= R; j++)
        for (var i = -R; i <= R; i++, n++) if (a[(y + j) * px + x + i] > 0) l++;

      var tx = (x + 0.5) * cell,
        ty = 65536 - (y + 0.5) * cell,
        r = Math.hypot(tx - 32768, ty - 32768),
        green = r > 6000 && r < 17000,
        s = [
          h,
          green ? l / n + h / 1000 : -Infinity,
          green ? -Math.abs(l / n - 0.5) : -Infinity,
          r > 25000 && h > 0 ? l / n + h / 100 : -Infinity,
        ];

      for (var k = 0; k < 4; k++)
        if (s[k] > score[k]) {
          score[k] = s[k];
          best[k] = [Math.round(tx), Math.round(ty)];
        }
    }

  return best.filter(Boolean);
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
      var lo = Infinity,
        hi = -Infinity,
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

      if (h === OUT) col = [0, 0, 0];
      else {
        var zone = Climate.zoneAt(
          Math.floor(x0 + (c + 0.5) * step),
          Math.floor(y0 + (px - r - 0.5) * step),
        );

        col = colour(h, zone);

        if (h > 0) {
          //lit from the north-west: the ground's normal, a tile about 3.5
          //steps wide (the game's proportions), steeper the more it rises
          var e = (k, l) =>
              a[
                Math.min(px - 1, Math.max(0, r + l)) * px +
                  Math.min(px - 1, Math.max(0, c + k))
              ],
            //the whole world exaggerated, to show its relief
            //a tile a pixel: over 3 tiles each way, past the steps' edges
            k = step > 1 ? 1 : 3,
            run = (2 * k * 3.5 * step) / (step > 1 ? 12 : 1),
            gx = (Math.max(0, e(k, 0)) - Math.max(0, e(-k, 0))) / run,
            gy = (Math.max(0, e(0, k)) - Math.max(0, e(0, -k))) / run,
            lit = (gx + gy) / Math.sqrt(2),
            shade = Math.max(
              0.35,
              Math.min(1.3, 1 - (1.6 * lit) / Math.sqrt(1 + gx * gx + gy * gy)),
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
  [35, [128, 122, 118]],
  [55, [190, 190, 194]],
  [75, [245, 246, 250]],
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
    col = mix(col, [240, 244, 250], 0.35);
  else if (zone.id === "desert" || zone.id === "savannah")
    col = mix(col, [220, 190, 130], 0.5);

  return col;
}

//relief and steps over the whole world's land: random 32-tile cells,
//those at least half land (the same classes as a window's)
function sampleLand(height) {
  var seed = 12345,
    rand = () =>
      (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296,
    relief = { flat: 0, rolling: 0, hilly: 0, mountain: 0 },
    steps = [0, 0, 0, 0],
    cells = 0,
    C = 32;

  for (var t = 0; t < 20000 && cells < 1500; t++) {
    var x0 = Math.floor(rand() * (65536 - C)),
      y0 = Math.floor(rand() * (65536 - C)),
      a = new Int16Array((C + 1) * (C + 1)),
      l = 0;

    for (var j = 0; j <= C; j++)
      for (var i = 0; i <= C; i++) {
        a[j * (C + 1) + i] = height(x0 + i, y0 + j);
        if (a[j * (C + 1) + i] > 0) l++;
      }

    if (l < ((C + 1) * (C + 1)) / 2) continue;
    cells++;

    var lo = Infinity,
      hi = -Infinity;

    for (j = 0; j <= C; j++)
      for (i = 0; i <= C; i++) {
        var h = a[j * (C + 1) + i];

        lo = Math.min(lo, Math.max(0, h));
        hi = Math.max(hi, h);
        if (h <= 0) continue;
        if (i < C) steps[Math.min(3, Math.abs(h - a[j * (C + 1) + i + 1]))]++;
        if (j < C) steps[Math.min(3, Math.abs(h - a[(j + 1) * (C + 1) + i]))]++;
      }

    var d = hi - lo;

    relief[
      d <= 1 ? "flat" : d <= 3 ? "rolling" : d <= 7 ? "hilly" : "mountain"
    ]++;
  }

  var n = steps.reduce((p, q) => p + q, 0) || 1;

  for (var k in relief) relief[k] = cells ? relief[k] / cells : 0;

  return { relief, steps: steps.map((v) => v / n), reliefCells: cells };
}

//land by the climate's rings: the warm middle (desert to green's start,
//4,400 tiles), the green ring (to 18,400), and beyond
function rings(a, px) {
  var cell = 65536 / px,
    out = { warm: [0, 0], green: [0, 0], cold: [0, 0] };

  for (var y = 0; y < px; y++)
    for (var x = 0; x < px; x++) {
      var r = Math.hypot((x + 0.5) * cell - 32768, (y + 0.5) * cell - 32768),
        k = r < 4400 ? "warm" : r < 18400 ? "green" : "cold";

      out[k][1]++;
      if (a[y * px + x] > 0) out[k][0]++;
    }

  return {
    landWarm: out.warm[0] / out.warm[1],
    landGreen: out.green[0] / out.green[1],
    landCold: out.cold[0] / out.cold[1],
  };
}

function report(m) {
  var w = m.world,
    pct = (v) => (v * 100).toFixed(0) + "%";

  console.log("source: " + m.source);
  console.log(
    "world  land " +
      pct(w.land) +
      " (" +
      pct(w.land / (Math.PI / 4)) +
      " of the disc)" +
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
  console.log(
    "       belts (>= " +
      w.belts.threshold +
      " steps) over 1,000 tiles: " +
      w.belts.over1000 +
      ", longest " +
      w.belts.longest +
      " tiles (averaged over 320 tiles: " +
      w.beltsSmooth.over1000 +
      ", longest " +
      w.beltsSmooth.longest +
      "); widest open water " +
      w.widestOceanTiles +
      " tiles",
  );
  console.log(
    "       land relief flat/rolling/hilly/mountain " +
      Object.values(w.relief).map(pct).join("/") +
      ", steps 0/1/2/3+ " +
      w.steps.map((v) => (v * 100).toFixed(1) + "%").join("/") +
      "; land in the warm middle " +
      pct(w.landWarm) +
      ", green ring " +
      pct(w.landGreen) +
      ", beyond " +
      pct(w.landCold),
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

  Object.assign(m.world, sampleLand(height), rings(world, o.px));

  draw(
    world,
    o.px,
    32768,
    32768,
    65536,
    Climate,
    path.join(o.out, "world.png"),
  );

  if (o.source && !o.windowsGiven) o.windows = autoWindows(world, o.px);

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
