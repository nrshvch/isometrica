/**
 * Where the world's relief is (round 08): a map of relief classes - each
 * 512-tile cell of land classed by the height range in a 32-tile square at
 * its middle (17x17 points, the same classes as measure.mjs: flat <= 1
 * step, rolling <= 3, hilly <= 7, mountain more) - and the shares per
 * continent (the largest landmasses), with the share of high land (snow).
 *
 * Usage (from isometrica/):
 *   node terrain/tools/relief.mjs --source terrain/rounds/NN/a.mjs
 *        [--out dir] [--n 128] [--high 100]
 * Writes <out>/relief.png (plains green, rolling yellow, hills orange,
 * mountains brown, high land white; sea blue) and prints one table.
 */
import { createServer } from "vite";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

var require = createRequire(import.meta.url),
  PNG = require("pngjs").PNG,
  here = path.dirname(fileURLToPath(import.meta.url)),
  root = path.join(here, "../..");

globalThis.window = globalThis;

var o = { source: null, out: "terrain/out/relief", n: 128, high: 100 },
  argv = process.argv.slice(2);

for (var a = 0; a < argv.length; a++) {
  if (argv[a] === "--source") o.source = argv[++a];
  else if (argv[a] === "--out") o.out = argv[++a];
  else if (argv[a] === "--n") o.n = +argv[++a];
  else if (argv[a] === "--high") o.high = +argv[++a];
}

var server = await createServer({
  root: root,
  configFile: false,
  logLevel: "error",
  appType: "custom",
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});

try {
  var src = (await server.ssrLoadModule("/" + o.source)).default,
    n = o.n,
    C = 65536 / n,
    cls = new Int8Array(n * n).fill(-1),
    top = new Float32Array(n * n),
    i,
    j;

  //each cell: land at its middle? then the 32-tile square's range
  for (j = 0; j < n; j++)
    for (i = 0; i < n; i++) {
      var cx = Math.floor((i + 0.5) * C),
        cy = Math.floor((j + 0.5) * C);

      if (src.height(cx, cy) <= 0) continue;

      var lo = Infinity,
        hi = -Infinity;

      for (var v = -16; v <= 16; v += 2)
        for (var u = -16; u <= 16; u += 2) {
          var h = src.height(cx + u, cy + v);

          lo = Math.min(lo, Math.max(0, h));
          hi = Math.max(hi, h);
        }

      var d = hi - lo;

      cls[j * n + i] = d <= 1 ? 0 : d <= 3 ? 1 : d <= 7 ? 2 : 3;
      top[j * n + i] = hi;
    }

  //landmasses on the cells (4-neighbours), largest first
  var lab = new Int32Array(n * n).fill(-1),
    sizes = [];

  for (var s = 0; s < n * n; s++) {
    if (cls[s] < 0 || lab[s] >= 0) continue;

    var q = [s],
      L = sizes.length;

    lab[s] = L;
    for (var k = 0; k < q.length; k++) {
      var c = q[k],
        x = c % n;

      for (var nb of [c - 1, c + 1, c - n, c + n]) {
        if (nb < 0 || nb >= n * n || Math.abs((nb % n) - x) > 1) continue;
        if (cls[nb] >= 0 && lab[nb] < 0) {
          lab[nb] = L;
          q.push(nb);
        }
      }
    }
    sizes.push(q.length);
  }

  var order = sizes.map((_, k) => k).sort((p, q2) => sizes[q2] - sizes[p]),
    rank = new Int32Array(sizes.length);

  order.forEach((k, r) => (rank[k] = r));

  var rows = {},
    add = (key, c, hi) => {
      var r = (rows[key] ??= { n: 0, c: [0, 0, 0, 0], high: 0 });

      r.n++;
      r.c[c]++;
      if (hi >= o.high) r.high++;
    };

  for (s = 0; s < n * n; s++) {
    if (cls[s] < 0) continue;
    add("all", cls[s], top[s]);
    var r = rank[lab[s]];

    if (r < 7 && sizes[lab[s]] >= 40) add("land " + (r + 1), cls[s], top[s]);
  }

  var pct = (v, t) => Math.round((100 * v) / t) + "%";

  console.log(
    "source " +
      o.source +
      " (" +
      (src.name || "") +
      ")\n" +
      "| landmass | cells | flat | rolling | hilly | mountain | plains (f+r) | high >= " +
      o.high +
      " |",
  );
  var out = {};

  for (var key of Object.keys(rows).sort()) {
    var R = rows[key];

    out[key] = {
      cells: R.n,
      flat: R.c[0] / R.n,
      rolling: R.c[1] / R.n,
      hilly: R.c[2] / R.n,
      mountain: R.c[3] / R.n,
      high: R.high / R.n,
    };
    console.log(
      "| " +
        key +
        " | " +
        R.n +
        " | " +
        R.c.map((v) => pct(v, R.n)).join(" | ") +
        " | " +
        pct(R.c[0] + R.c[1], R.n) +
        " | " +
        pct(R.high, R.n) +
        " |",
    );
  }

  //the map: a cell a pixel, scaled up 4
  var Z = 4,
    png = new PNG({ width: n * Z, height: n * Z }),
    col = [
      [120, 170, 90],
      [215, 200, 110],
      [215, 140, 70],
      [130, 85, 60],
    ];

  for (j = 0; j < n * Z; j++)
    for (i = 0; i < n * Z; i++) {
      //north (higher y) at the top, as measure.mjs
      var cs = (n - 1 - Math.floor(j / Z)) * n + Math.floor(i / Z),
        p = (j * n * Z + i) * 4,
        cc =
          cls[cs] < 0
            ? [70, 110, 160]
            : top[cs] >= o.high
              ? [245, 245, 245]
              : col[cls[cs]];

      png.data[p] = cc[0];
      png.data[p + 1] = cc[1];
      png.data[p + 2] = cc[2];
      png.data[p + 3] = 255;
    }

  fs.mkdirSync(o.out, { recursive: true });
  fs.writeFileSync(path.join(o.out, "relief.png"), PNG.sync.write(png));
  fs.writeFileSync(
    path.join(o.out, "relief.json"),
    JSON.stringify({ source: o.source, n, rows: out, cls: [...cls] }),
  );
} finally {
  await server.close();
}
