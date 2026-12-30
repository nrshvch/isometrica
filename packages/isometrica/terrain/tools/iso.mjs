/**
 * Draws a stretch of a world's ground in the game's view - isometric, a
 * tile twice as wide as tall, the game's step height - as a concept sheet
 * (skill `terrain` §2): not the game's sprites, its proportions.
 *
 * Usage (from isometrica/):
 *   node terrain/tools/iso.mjs --source <module> --at x,y [--tiles 128]
 *        [--tw 12] [--png out.png] [--snow 150] [--zone green]
 *        [--band 16 --keep 1.6] [--max 3] [--minwall 5] [--water 1]
 *
 * --at the centre in tiles; --tiles how many a side; --tw a tile's width in
 * pixels (the game's 64; a step is tw * 9.238 / 64). Lit from the
 * north-west; grass, rock where steep, snow above --snow steps (falling
 * toward the climate's cold), sand by the sea, water at 0; --zone sets the
 * climate (a real place laid at the warm middle: green). --water 1: inland
 * water (round 05, tools/water.mjs) - lakes and rivers as water at their
 * levels, streams as strips, falls as wall faces of water.
 */
import { createServer } from "vite";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { shapeGrid, breakSlopes, relaxSmall, clampNeedles } from "./shape.mjs";
import { waterOf } from "./water.mjs";

var require = createRequire(import.meta.url),
  PNG = require("pngjs").PNG,
  here = path.dirname(fileURLToPath(import.meta.url));

globalThis.window = globalThis;

//round 03's height model: slopes up to 3 a tile; round 04: walls under 5
//steps relaxed into slopes (--max 2 --minwall 0 for the old look)
var o = {
  source: null,
  at: null,
  tiles: 128,
  tw: 12,
  png: null,
  snow: 150,
  max: 3,
  minwall: 5,
};

for (var i = 2; i < process.argv.length; i++) {
  var a = process.argv[i],
    v = process.argv[++i];

  if (a === "--at") o.at = v.split(",").map(Number);
  else if (a === "--source") o.source = v;
  else if (a === "--png") o.png = v;
  else if (a === "--zone") o.zone = v;
  else if (a === "--streams") o.streams = v === "1";
  else if (a === "--carve") o.carve = v === "1";
  else o[a.slice(2)] = +v;
}

if (!o.at) throw new Error("--at x,y");

var server = await createServer({
  root: path.join(here, "../.."),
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
      t = new Terrain(null);

    height = (x, y) => t.getGridPointHeight(x, y);
  }

  draw(height, Climate, src);
} finally {
  await server.close();
}

function draw(height, Climate, src) {
  var river = src && src.water;

  var n = o.tiles,
    x0 = Math.round(o.at[0] - n / 2),
    y0 = Math.round(o.at[1] - n / 2),
    hw = o.tw / 2,
    hh = o.tw / 4,
    step = (o.tw * 9.238) / 64,
    g = new Float32Array((n + 1) * (n + 1)),
    lo = Infinity,
    hi = -Infinity;

  for (var j = 0; j <= n; j++)
    for (var i = 0; i <= n; i++) {
      var h = height(x0 + i, y0 + j);

      g[j * (n + 1) + i] = h;
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }

  var q,
    eh = [0, 0, 0, 0]; //edges rising 0/1/2/3+ steps, raw (as measure.mjs)

  for (var j2 = 0; j2 <= n; j2++)
    for (var i2 = 0; i2 < n; i2++) {
      var d1 = Math.abs(g[j2 * (n + 1) + i2 + 1] - g[j2 * (n + 1) + i2]);

      eh[Math.min(3, Math.round(d1))]++;
    }

  //--carve 1 (round 07, with CARVE=1 for water.mjs): the streams' tiles
  //cut down so a course never rises - each tile no higher than any tile
  //upstream of it, its corners at that bed: the stream makes its crease
  if (o.carve && o.water && o.streams) {
    var dz = { desert: 6, savannah: 3, steppe: 2 }[
        (o.zone ? { id: o.zone } : Climate.zoneAt(o.at[0], o.at[1])).id
      ],
      W0 = waterOf(src, x0, y0, n, {
        minAcc: 600 * (dz || 1),
        streams: true,
        G: Float32Array.from({ length: n * n }, (_, q) => {
          var i = q % n,
            j = (q - i) / n;

          return (
            (g[j * (n + 1) + i] +
              g[j * (n + 1) + i + 1] +
              g[(j + 1) * (n + 1) + i] +
              g[(j + 1) * (n + 1) + i + 1]) /
            4
          );
        }),
      }),
      N1 = n + 1,
      ids = [],
      bed = new Float32Array(n * n),
      cut = 0;

    for (q = 0; q < n * n; q++)
      if (W0.kind[q] === 1) {
        var qi = q % n,
          qj = (q - qi) / n;

        ids.push(q);
        bed[q] = Math.floor(
          (g[qj * N1 + qi] +
            g[qj * N1 + qi + 1] +
            g[(qj + 1) * N1 + qi] +
            g[(qj + 1) * N1 + qi + 1]) /
            4,
        );
      }
    ids.sort((a, b) => W0.acc[a] - W0.acc[b]);
    for (var c0 of ids) {
      var r0 = W0.to[c0];

      if (r0 >= 0 && W0.kind[r0] === 1) bed[r0] = Math.min(bed[r0], bed[c0]);
    }
    for (c0 of ids) {
      var ci0 = c0 % n,
        cj0 = (c0 - ci0) / n;

      for (var [a0, b0] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ]) {
        var pc = (cj0 + b0) * N1 + ci0 + a0,
          v0 = g[pc] > 0 ? Math.max(1, bed[c0]) : bed[c0];

        if (g[pc] > v0) {
          cut += g[pc] - v0;
          g[pc] = v0;
        }
      }
    }
    console.log(
      "carved " + ids.length + " stream tiles, " + Math.round(cut) + " steps",
    );
  }

  //--band: a steep slope's excess gathered into walls every band steps
  if (o.band) {
    breakSlopes(
      g,
      n,
      o.band,
      o.keep || 1.6,
      (i, j) =>
        o.band *
        (0.5 +
          0.25 * Math.sin((x0 + i) / 53) +
          0.25 * Math.sin((y0 + j) / 71 + 1.3)),
      o.usemax,
    );
    for (q = 0; q < g.length; q++) g[q] = Math.round(g[q]);
  }

  //--minwall: no walls shorter than this many steps
  if (o.minwall) {
    var land = g.map((h) => (h > 0 ? 1 : 0));

    relaxSmall(
      g,
      n,
      o.max - (o.relaxGap ?? 0.8),
      o.minwall,
      o.relaxIters ?? 24,
    );
    //the sea's edge stays where it was
    for (q = 0; q < g.length; q++)
      g[q] = Math.round(land[q] ? Math.max(1, g[q]) : Math.min(0, g[q]));
  }

  //the rule: no needle or pit deeper than 3 steps
  clampNeedles(g, n, 3);

  //the height model: each tile its own corners, walls where they disagree
  var T = shapeGrid(g, n, o.max),
    //dry country gathers a stream from a wider catchment
    dry = { desert: 6, savannah: 3, steppe: 2 }[
      (o.zone ? { id: o.zone } : Climate.zoneAt(o.at[0], o.at[1])).id
    ],
    MINF = dry || 1,
    Wt = o.water
      ? waterOf(src, x0, y0, n, {
          minAcc: 600 * MINF,
          streams: !!o.streams,
          G: Float32Array.from(
            { length: n * n },
            (_, q) =>
              Math.max(
                0,
                T[q * 4] + T[q * 4 + 1] + T[q * 4 + 2] + T[q * 4 + 3],
              ) / 4,
          ),
          minCorner: (i, j) =>
            Math.min(...T.slice((j * n + i) * 4, (j * n + i) * 4 + 4)),
        })
      : null,
    TF = Float32Array.from(T),
    //the streams' pieces by the tile their middle lies on
    segAt = new Map();

  if (Wt)
    for (var sg of Wt.segs) {
      var mi = Math.floor((sg[0] + sg[2]) / 2),
        mj = Math.floor((sg[1] + sg[3]) / 2);

      if (mi < 0 || mj < 0 || mi >= n || mj >= n) continue;
      var sk = mj * n + mi;

      if (!segAt.has(sk)) segAt.set(sk, []);
      segAt.get(sk).push(sg);
    }

  //lakes and rivers: the tile's corners at the water's level, a corner the
  //mean of the water tiles round it - the surface slopes, never steps
  if (Wt) {
    var cs = new Float32Array((n + 1) * (n + 1)),
      cn = new Float32Array((n + 1) * (n + 1));

    for (var wj = 0; wj < n; wj++)
      for (var wi = 0; wi < n; wi++) {
        var wq = wj * n + wi;

        if (Wt.kind[wq] !== 2) continue;
        for (var wk = 0; wk < 4; wk++) {
          var ci = (wj + (wk >> 1)) * (n + 1) + wi + (wk & 1);

          cs[ci] += Wt.level[wq];
          cn[ci]++;
        }
      }
    //every tile's corner at the water's level where water touches it: the
    //banks slope into the water, no rim of walls
    for (wj = 0; wj < n; wj++)
      for (wi = 0; wi < n; wi++) {
        wq = wj * n + wi;
        for (wk = 0; wk < 4; wk++) {
          ci = (wj + (wk >> 1)) * (n + 1) + wi + (wk & 1);
          if (cn[ci] && Wt.kind[wq] !== 3) TF[wq * 4 + wk] = cs[ci] / cn[ci];
        }
      }

    //a lake's bed: every corner under its level (on the unrounded ground)
    //set half a step below it, on all the tiles sharing the corner - no
    //step's wall shows through the water, and none is left at the shore
    var bedLv = new Float32Array((n + 1) * (n + 1)).fill(NaN);

    for (wj = 0; wj < n; wj++)
      for (wi = 0; wi < n; wi++) {
        wq = wj * n + wi;
        if (Wt.kind[wq] !== 3) continue;
        for (wk = 0; wk < 4; wk++)
          bedLv[(wj + (wk >> 1)) * (n + 1) + wi + (wk & 1)] = Wt.level[wq];
      }
    for (wj = 0; wj < n; wj++)
      for (wi = 0; wi < n; wi++)
        for (wk = 0; wk < 4; wk++) {
          var cj = wj + (wk >> 1),
            cx = wi + (wk & 1),
            L = bedLv[cj * (n + 1) + cx];

          if (L === L && Wt.raw(x0 + cx, y0 + cj) < L)
            TF[(wj * n + wi) * 4 + wk] = Math.min(
              TF[(wj * n + wi) * 4 + wk],
              L - 0.5,
            );
        }
  }

  var corner = (i, j, k) => Math.max(0, TF[(j * n + i) * 4 + k]),
    //a wall is a fall where a stream or river steps down it
    isFall = (a, b) =>
      Wt && (Wt.falls.has(a + ">" + b) || Wt.falls.has(b + ">" + a)),
    WATERFALL = [200, 225, 245],
    walls = 0,
    falls = 0,
    hist = [0, 0, 0]; //walls 1-2, 3-5, 6+ steps high

  //screen: x right-down, y left-down (the game's default side), z up
  var W = Math.ceil(n * o.tw) + 4,
    top = Math.max(0, hi) * step + 4,
    H = Math.ceil(n * 2 * hh + top + 8),
    img = new Uint8Array(W * H * 4),
    sx = (i, j) => W / 2 + (i - j) * hw,
    sy = (i, j, z) => top + (i + j) * hh - z * step;

  for (var p = 0; p < W * H; p++) {
    img[p * 4] = 24;
    img[p * 4 + 1] = 26;
    img[p * 4 + 2] = 32;
    img[p * 4 + 3] = 255;
  }

  var zone = o.zone ? { id: o.zone } : Climate.zoneAt(o.at[0], o.at[1]),
    cold = Climate.northAt ? Climate.northAt(o.at[0], o.at[1]) : 0,
    snowLine = o.snow * (1 - 0.8 * cold),
    ROCK = [128, 120, 112];

  //a wall's face from the tile's front edge (p0, p1 at z0, z1) down to the
  //neighbour's (z2, z3): rock, a darker line every 2 steps (strata)
  function wall(p0, p1, z0, z1, z2, z3, lit, fall) {
    if (z0 <= z2 && z1 <= z3) return;
    if (fall) {
      //a waterfall: the face drawn as falling water, streaks of foam
      var fA = [sx(...p0), sy(...p0, z0)],
        fB = [sx(...p1), sy(...p1, z1)],
        fC = [sx(...p1), sy(...p1, Math.min(z1, z3))],
        fD = [sx(...p0), sy(...p0, Math.min(z0, z2))];

      tri(img, W, H, fA, fB, fC, WATERFALL, 1);
      tri(img, W, H, fA, fC, fD, WATERFALL, 1);
      falls++;
      return;
    }
    walls++;
    var wh = Math.max(z0 - z2, z1 - z3);
    hist[wh <= 2 ? 0 : wh <= 5 ? 1 : 2]++;

    var A = [sx(...p0), sy(...p0, z0)],
      B = [sx(...p1), sy(...p1, z1)],
      C = [sx(...p1), sy(...p1, Math.min(z1, z3))],
      D = [sx(...p0), sy(...p0, Math.min(z0, z2))];

    tri(img, W, H, A, B, C, ROCK, lit);
    tri(img, W, H, A, C, D, ROCK, lit);

    for (
      var z = Math.ceil(Math.min(z2, z3) / 2) * 2;
      z < Math.max(z0, z1);
      z += 2
    )
      if (z > Math.min(z2, z3) + 0.5) {
        var y0 = sy(...p0, Math.min(z0, Math.max(z, z2))),
          y1 = sy(...p1, Math.min(z1, Math.max(z, z3)));

        tri(
          img,
          W,
          H,
          [A[0], y0],
          [B[0], y1],
          [B[0], y1 + 0.6],
          ROCK,
          lit * 0.7,
        );
      }
  }

  //colours from the ground's shape smoothed over a few tiles (not tile by
  //tile, which speckles): its height and steepness, raw
  var RS = new Float32Array(n * n),
    RH = new Float32Array(n * n),
    w1 = n + 1;

  for (j = 0; j < n; j++)
    for (i = 0; i < n; i++) {
      var ss = 0,
        sh = 0,
        cnt = 0;

      for (var dj = -2; dj <= 2; dj++)
        for (var di = -2; di <= 2; di++) {
          var ii = Math.min(n - 1, Math.max(0, i + di)),
            jj = Math.min(n - 1, Math.max(0, j + dj)),
            p00 = g[jj * w1 + ii],
            p10 = g[jj * w1 + ii + 1],
            p01 = g[(jj + 1) * w1 + ii],
            p11 = g[(jj + 1) * w1 + ii + 1];

          ss += Math.hypot(
            (p10 + p11 - p00 - p01) / 2,
            (p01 + p11 - p00 - p10) / 2,
          );
          sh += (p00 + p10 + p01 + p11) / 4;
          cnt++;
        }

      RS[j * n + i] = ss / cnt;
      RH[j * n + i] = sh / cnt;
    }

  //tiles from the sea (round 04): sand only on a shore, never a whole
  //flat at step 1 inland
  var seaD = new Float32Array(n * n).fill(1e9),
    bq = [];

  for (q = 0; q < n * n; q++)
    if (Math.max(T[q * 4], T[q * 4 + 1], T[q * 4 + 2], T[q * 4 + 3]) <= 0) {
      seaD[q] = 0;
      bq.push(q);
    }
  for (var bh = 0; bh < bq.length; bh++) {
    var bc = bq[bh],
      bi = bc % n,
      bj = (bc - bi) / n;

    for (var bd = 0; bd < 4; bd++) {
      var ni = bi + [1, -1, 0, 0][bd],
        nj = bj + [0, 0, 1, -1][bd];

      if (ni < 0 || nj < 0 || ni >= n || nj >= n) continue;

      var nq = nj * n + ni;

      if (seaD[nq] > seaD[bc] + 1) {
        seaD[nq] = seaD[bc] + 1;
        bq.push(nq);
      }
    }
  }

  var snowT,
    smoothstepT = (t) => {
      t = Math.max(0, Math.min(1, t));
      return t * t * (3 - 2 * t);
    },
    rockAt = o.max >= 3 ? 2.2 : 1.6,
    rh = (i, j) =>
      RH[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))],
    //the snow line as snow lies: lower on the shaded side (light from the
    //north-west) and in hollows and gullies, higher on ridges (round 04)
    snowShift = (i, j) => {
      var gx = (rh(i + 3, j) - rh(i - 3, j)) / 6,
        gy = (rh(i, j + 3) - rh(i, j - 3)) / 6,
        lap =
          (rh(i + 4, j) + rh(i - 4, j) + rh(i, j + 4) + rh(i, j - 4)) / 4 -
          rh(i, j);

      return (
        -0.07 * Math.max(-1, Math.min(1, (gx + gy) / 3)) -
        0.05 * Math.max(-1, Math.min(1, lap / 3))
      );
    };

  //back to front: rows of i + j; a tile, then its two front walls
  for (var s = 0; s <= 2 * (n - 1); s++)
    for (j = Math.max(0, s - n + 1); j <= Math.min(n - 1, s); j++) {
      i = s - j;

      var a = corner(i, j, 0),
        b = corner(i, j, 1),
        c = corner(i, j, 2),
        d = corner(i, j, 3),
        k = (j * n + i) * 4,
        sea = Math.max(T[k], T[k + 1], T[k + 2], T[k + 3]) <= 0,
        //a river's water on a valley floor, at its height (round 04)
        wk2 = Wt ? Wt.kind[j * n + i] : 0,
        wet =
          sea ||
          wk2 === 2 ||
          (river ? river(x0 + i + 0.5, y0 + j + 0.5) : false),
        gx = (b + d - a - c) / 2,
        gy = (c + d - a - b) / 2,
        nz = 3.5 / Math.hypot(gx, gy, 3.5),
        //--corner f: a tile with one or three corners raised lit f as
        //strongly as a whole slope (a renderer option to judge; the game
        //lights them fully)
        odd =
          o.corner !== undefined &&
          [a, b, c, d].filter((z) => z > Math.min(a, b, c, d)).length % 2,
        lit = Math.max(
          0.25,
          Math.min(1.25, 0.95 + (gx + gy) * -0.18 * nz * (odd ? o.corner : 1)),
        ),
        col;

      if (wet)
        col =
          wk2 === 3
            ? [50, 105, 165]
            : !sea || Math.min(T[k], T[k + 3]) >= -1
              ? [60, 120, 180]
              : [40, 90, 160];
      else if (
        (snowT = Math.min(
          //by height: under the line, a dusting; over it, snow
          (RH[j * n + i] -
            snowLine *
              (1 +
                snowShift(i, j) +
                0.06 * (vnoise(x0 + i, y0 + j, 9) - 0.5))) /
            (snowLine * 0.05),
          //by slope: it slides off the steep rock
          (rockAt + 0.5 - RS[j * n + i]) / 0.3,
        )) > -1
      )
        //snow, and a dusting over rock at its edges: no stair edge
        col =
          snowT >= 1
            ? [240, 242, 248]
            : ROCK.map(
                (v, q) =>
                  v +
                  ([240, 242, 248][q] - v) *
                    smoothstepT(
                      (snowT + 1) / 2 +
                        0.25 * (vnoise(x0 + i, y0 + j, 2) - 0.5),
                    ),
              );
      else if (RH[j * n + i] > snowLine * 0.9) col = ROCK;
      else if (
        Math.min(T[k], T[k + 1], T[k + 2], T[k + 3]) <= 1 &&
        seaD[j * n + i] <= 3 + 4 * vnoise(x0 + i, y0 + j, 7)
      )
        col = [214, 200, 150];
      else {
        col =
          zone.id === "desert" || zone.id === "savannah"
            ? [200, 170, 110]
            : zone.id === "arctic" || zone.id === "polar"
              ? [226, 232, 238]
              : [96, 150, 70];

        //rock where steep, eased in over a band of slope: no stair edge
        var rk = smoothstepT(
          (RS[j * n + i] - rockAt) / 0.5 +
            0.5 +
            0.5 * (vnoise(x0 + i, y0 + j, 3) - 0.5),
        );

        if (rk > 0) col = col.map((v, q) => v + (ROCK[q] - v) * rk);
      }

      if (wet) lit = 1;

      var pts = [
        [sx(i, j), sy(i, j, a)],
        [sx(i + 1, j), sy(i + 1, j, b)],
        [sx(i + 1, j + 1), sy(i + 1, j + 1, d)],
        [sx(i, j + 1), sy(i, j + 1, c)],
      ];

      tri(img, W, H, pts[0], pts[1], pts[2], col, lit);
      tri(img, W, H, pts[0], pts[2], pts[3], col, lit);

      //a stream: its curve's pieces lying on this tile, on the ground
      var mine = Wt && wk2 !== 2 && wk2 !== 3 && !sea && segAt.get(j * n + i);

      if (mine) {
        var zAt = (u, v) => {
            u = Math.min(1, Math.max(0, u));
            v = Math.min(1, Math.max(0, v));
            return (
              a * (1 - u) * (1 - v) +
              b * u * (1 - v) +
              c * (1 - u) * v +
              d * u * v +
              0.05
            );
          },
          scol = [70, 135, 195],
          P = (u, v) => [sx(i + u, j + v), sy(i + u, j + v, zAt(u, v))];

        for (var [ax1, ay1, ax2, ay2, sw] of mine) {
          var L2 = Math.hypot(ax2 - ax1, ay2 - ay1) || 1,
            nx = (-(ay2 - ay1) / L2) * sw,
            ny = ((ax2 - ax1) / L2) * sw,
            u1 = ax1 - i,
            v1 = ay1 - j,
            u2 = ax2 - i,
            v2 = ay2 - j,
            q1 = P(u1 + nx, v1 + ny),
            q2 = P(u1 - nx, v1 - ny),
            q3 = P(u2 - nx, v2 - ny),
            q4 = P(u2 + nx, v2 + ny);

          tri(img, W, H, q1, q2, q3, scol, 1);
          tri(img, W, H, q1, q3, q4, scol, 1);
        }
      }

      //the wall facing +i (lit) and the one facing +j (in shade)
      if (i < n - 1)
        wall(
          [i + 1, j],
          [i + 1, j + 1],
          b,
          d,
          corner(i + 1, j, 0),
          corner(i + 1, j, 2),
          1.05,
          isFall(j * n + i, j * n + i + 1),
        );
      if (j < n - 1)
        wall(
          [i, j + 1],
          [i + 1, j + 1],
          c,
          d,
          corner(i, j + 1, 0),
          corner(i, j + 1, 1),
          0.7,
          isFall(j * n + i, (j + 1) * n + i),
        );

      //a lake: its water at its level over the ground under it, the shore
      //along the contour (each of the tile's two triangles clipped)
      if (wk2 === 3) {
        var lv = Wt.level[j * n + i];

        //the shore along the unrounded ground's contour, not the steps'
        var ra = Wt.raw(x0 + i, y0 + j),
          rb = Wt.raw(x0 + i + 1, y0 + j),
          rc = Wt.raw(x0 + i, y0 + j + 1),
          rd = Wt.raw(x0 + i + 1, y0 + j + 1);

        for (var tr of [
          [
            [0, 0, ra],
            [1, 0, rb],
            [1, 1, rd],
          ],
          [
            [0, 0, ra],
            [1, 1, rd],
            [0, 1, rc],
          ],
        ]) {
          var poly = [];

          for (var e = 0; e < 3; e++) {
            var p0 = tr[e],
              p1 = tr[(e + 1) % 3];

            if (p0[2] < lv) poly.push(p0);
            if (p0[2] < lv !== p1[2] < lv) {
              var f = (lv - p0[2]) / (p1[2] - p0[2]);

              poly.push([
                p0[0] + f * (p1[0] - p0[0]),
                p0[1] + f * (p1[1] - p0[1]),
              ]);
            }
          }
          var pp = poly.map(([u, v]) => [
            sx(i + u, j + v),
            sy(i + u, j + v, lv),
          ]);

          for (e = 1; e + 1 < pp.length; e++)
            tri(img, W, H, pp[0], pp[e], pp[e + 1], [50, 105, 165], 1);
        }
      }
    }

  var png = new PNG({ width: W, height: H });

  png.data = Buffer.from(img);
  fs.writeFileSync(o.png || "iso.png", PNG.sync.write(png));
  console.log(
    "wrote " +
      W +
      " x " +
      H +
      ", heights " +
      lo +
      ".." +
      hi +
      ", " +
      walls +
      " wall faces, " +
      (Wt
        ? falls +
          " fall faces, " +
          Wt.lakes +
          " lakes, " +
          Wt.kind.filter((v) => v === 1).length +
          " stream / " +
          Wt.kind.filter((v) => v === 2).length +
          " river tiles, " +
          "courses " +
          Wt.courses.links +
          " links, " +
          Wt.courses.rises +
          " rising, " +
          Wt.courses.filled +
          " through filled ground (" +
          Wt.courses.filled1 +
          " over a step), " +
          Wt.courses.offFall.toFixed(0) +
          " deg off the land's fall line (" +
          Wt.courses.sloped +
          "), in its crease " +
          Math.round(Wt.courses.inCrease * 100) +
          "%, "
        : "") +
      "steps 0/1/2/3+ " +
      eh.map((v) => Math.round((v / ((n + 1) * n)) * 100) + "%").join("/") +
      " (1-2/3-5/6+: " +
      hist.join("/") +
      "), " +
      zone.id,
  );
}

function tri(img, W, H, p, q, r, col, lit) {
  var minY = Math.max(0, Math.floor(Math.min(p[1], q[1], r[1]))),
    maxY = Math.min(H - 1, Math.ceil(Math.max(p[1], q[1], r[1])));

  for (var y = minY; y <= maxY; y++) {
    var xs = [],
      e = [
        [p, q],
        [q, r],
        [r, p],
      ];

    for (var [u, v] of e)
      if (
        (u[1] <= y + 0.5 && v[1] > y + 0.5) ||
        (v[1] <= y + 0.5 && u[1] > y + 0.5)
      )
        xs.push(u[0] + ((y + 0.5 - u[1]) / (v[1] - u[1])) * (v[0] - u[0]));

    if (xs.length < 2) continue;

    var x0 = Math.max(0, Math.round(Math.min(...xs))),
      x1 = Math.min(W - 1, Math.round(Math.max(...xs)));

    for (var x = x0; x <= x1; x++) {
      var k = (y * W + x) * 4;

      img[k] = Math.min(255, col[0] * lit);
      img[k + 1] = Math.min(255, col[1] * lit);
      img[k + 2] = Math.min(255, col[2] * lit);
    }
  }
}

//value noise in 0..1 over a lattice `size` tiles apart, smooth between
function vnoise(x, y, size) {
  var u = x / size,
    v = y / size,
    i = Math.floor(u),
    j = Math.floor(v),
    fu = u - i,
    fv = v - j,
    r = (a, b) => {
      var h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263);

      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };

  fu = fu * fu * (3 - 2 * fu);
  fv = fv * fv * (3 - 2 * fv);
  return (
    (r(i, j) * (1 - fu) + r(i + 1, j) * fu) * (1 - fv) +
    (r(i, j + 1) * (1 - fu) + r(i + 1, j + 1) * fu) * fv
  );
}
