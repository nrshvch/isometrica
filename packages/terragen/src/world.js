/**
 * Round 02's world, from round 01's B and C after the owner's verdict:
 * continents grouped round the middle, whole inside the map, the edge
 * always sea; plates and erosion (C looked the more real up close); and
 * cliffs - the height model breaks any rise of more than 2 steps a tile
 * into a wall (tools/shape.mjs), so the ground may rise tens of steps in a
 * few tiles where the land would:
 *
 * - sea cliffs (Dover, Moher): some coasts lift the land behind them;
 * - escarpments and mesas (Drakensberg, Monument Valley): in some regions
 *   the land in strata - flat shelves, walls between;
 * - crags: massifs' peaks steep and close, the walls where they are steep.
 *
 * Options a, b, c (a.mjs...) are this world with different knobs.
 */
import D from "shared/detmath";
import {
  SEED,
  Macro,
  rng,
  fbm,
  ridged,
  quantile,
  blur,
  smoothstep,
  plates,
  erode,
  hash,
} from "./lib.js";

/**
 * Array#sort as V8 has done it since 2018 (TimSort): a run counted, then
 * binary insertion; merged runs past 64 - here, the arrays are shorter.
 * Ours, so a comparator drawing random numbers (the clusters' fronts) is
 * asked the same questions in the same order in every engine: the world
 * the sheets were made from, in every browser.
 */
function timSort(a, cmp) {
  var n = a.length;

  if (n < 2) return a;
  if (n >= 64) throw new Error("timSort: only short arrays");

  //the run at the start, ascending or strictly descending (reversed)
  var run = 2,
    desc = cmp(a[1], a[0]) < 0,
    prev = a[1];

  for (var i = 2; i < n; i++) {
    var order = cmp(a[i], prev);

    if (desc ? order >= 0 : order < 0) break;
    prev = a[i];
    run++;
  }
  if (desc)
    for (var lo = 0, hi = run - 1; lo < hi; lo++, hi--) {
      var t = a[lo];

      a[lo] = a[hi];
      a[hi] = t;
    }

  for (var start = run; start < n; start++) {
    var left = 0,
      right = start,
      pivot = a[start];

    while (left < right) {
      var mid = left + ((right - left) >> 1);

      if (cmp(pivot, a[mid]) < 0) right = mid;
      else left = mid + 1;
    }
    for (var q = start; q > left; q--) a[q] = a[q - 1];
    a[left] = pivot;
  }

  return a;
}

export function makeWorld(o = {}) {
  var seed = o.seed ?? SEED,
    //Earth's 29% of the world's disc (inside ~29,000 tiles), 18% of the square
    land = o.land ?? 0.18,
    count = o.plates ?? 64,
    macro = new Macro(512),
    N = macro.n * macro.n,
    P = plates(macro, seed, count, 4000),
    rand = rng(seed + 99),
    cont = new Uint8Array(count),
    vx = [],
    vy = [],
    area = new Float64Array(count),
    base = macro.channel(),
    belt = macro.channel(),
    hills = macro.channel(),
    arc = macro.channel(),
    axc = macro.channel(),
    axs = macro.channel(),
    t0 = Date.now(),
    i,
    k;

  for (i = 0; i < N; i++) area[P.first[i]]++;

  //continents: plates grown into clusters from a few cratons near the
  //middle, of unequal sizes - two or three may touch (Afro-Eurasia), one
  //stands apart; their coasts are the plates' warped outlines, broken
  //further below. The edge mask keeps them inside the map.
  var adj = Array.from({ length: count }, () => new Set());

  for (i = 0; i < N; i++)
    if (P.edge[i] < 300) {
      adj[P.first[i]].add(P.second[i]);
      adj[P.second[i]].add(P.first[i]);
    }

  var dist = (k) => D.hypot(P.px[k] - 32768, P.py[k] - 32768),
    near = [...Array(count).keys()].filter(
      (k) => dist(k) < (o.cratonsWithin ?? 15000),
    ),
    K = o.continents ?? 3 + Math.floor(rand() * 2),
    shares = Array.from({ length: K }, (_, c) =>
      o.even ? 0.7 + 0.6 * rand() : c === 0 ? 1.6 : 0.4 + rand(),
    ),
    sum = shares.reduce((p, q) => p + q, 0),
    //o.grow: the clusters' share, apart from the sea level's (round 04)
    budget = (o.grow ?? land) * N * 1.15,
    owner = new Int8Array(count).fill(-1);

  for (var c = 0; c < K && near.length; c++) {
    //cratons apart from each other
    var seedPlate = near.splice(Math.floor(rand() * near.length), 1)[0];

    if (
      owner[seedPlate] >= 0 ||
      [...Array(count).keys()].some(
        (k) =>
          owner[k] >= 0 &&
          D.hypot(P.px[k] - P.px[seedPlate], P.py[k] - P.py[seedPlate]) <
            (o.cratonsApart ?? 11000),
      )
    ) {
      c--;
      continue;
    }
    owner[seedPlate] = c;

    var size = area[seedPlate],
      want = (budget * shares[c]) / sum,
      front = [...adj[seedPlate]];

    while (size < want && front.length) {
      //the next plate: one on the front, nearer the middle more likely
      timSort(
        front,
        (p, q) => dist(p) * (0.6 + rand()) - dist(q) * (0.6 + rand()),
      );

      var nxt = front.shift();

      //an ocean plate kept between clusters - only the first two may touch
      if (
        owner[nxt] >= 0 ||
        dist(nxt) > 24000 ||
        [...adj[nxt]].some(
          (n) =>
            owner[n] >= 0 && owner[n] !== c && (o.apart || c + owner[n] > 1),
        )
      )
        continue;
      owner[nxt] = c;
      size += area[nxt];
      for (var nb of adj[nxt]) if (owner[nb] < 0) front.push(nb);
    }
  }

  for (k = 0; k < count; k++) cont[k] = owner[k] >= 0 ? 1 : 0;

  for (k = 0; k < count; k++) {
    var a = rand() * Math.PI * 2;

    vx.push(D.cos(a));
    vy.push(D.sin(a));
  }

  for (i = 0; i < N; i++) {
    var p = P.first[i],
      q = P.second[i],
      d = P.edge[i],
      nx = P.px[q] - P.px[p],
      ny = P.py[q] - P.py[p],
      nl = D.hypot(nx, ny) || 1,
      conv = ((vx[p] - vx[q]) * nx + (vy[p] - vy[q]) * ny) / nl,
      [x, y] = macro.at(i),
      u = 0;

    base[i] = cont[p] ? 6 : -24;

    if (conv > 0.15) {
      var s = Math.min(1, conv);

      if (cont[p] && cont[q] && conv > 0.5) u = s * smoothstep(1700, 0, d);
      else if (cont[p] && !cont[q])
        u = 0.55 * s * smoothstep(1100, 0, Math.abs(d - 450));
      else if (!cont[p] && cont[q]) base[i] -= 14 * s * smoothstep(500, 0, d);
      else if (p < q)
        arc[i] =
          60 *
          s *
          smoothstep(500, 0, Math.abs(d - 700)) *
          smoothstep(-0.25, 0.2, fbm(seed + 31, x / 1200, y / 1200, 3));
    } else if (conv < -0.3) {
      if (cont[p] && cont[q]) base[i] -= 10 * smoothstep(400, 0, d);
      else if (!cont[p] && !cont[q]) base[i] += 8 * smoothstep(900, 0, d);
    }

    belt[i] = u;
    hills[i] = smoothstep(-0.25, 0.3, fbm(seed + 21, x / 7000, y / 7000, 4));

    var th = 2 * (D.atan2(ny, nx) + Math.PI / 2);

    axc[i] = D.cos(th);
    axs[i] = D.sin(th);
  }

  //continents apart for real (round 04): a continent's ground within
  //o.gap macro cells of another's sinks, so no land bridge survives the
  //coasts' warp
  if (o.apart) {
    var cl = new Int8Array(N),
      G = o.gap ?? 6,
      n2 = 512;

    for (i = 0; i < N; i++) cl[i] = owner[P.first[i]];
    for (i = 0; i < N; i++) {
      if (cl[i] < 0) continue;

      var ci = i % n2,
        cj = (i / n2) | 0,
        near2 = false;

      for (var dj = -G; dj <= G && !near2; dj++)
        for (var di = -G; di <= G; di++) {
          var qi = ci + di,
            qj = cj + dj;

          if (qi < 0 || qj < 0 || qi >= n2 || qj >= n2) continue;

          var c2 = cl[qj * n2 + qi];

          if (c2 >= 0 && c2 !== cl[i] && di * di + dj * dj <= G * G) {
            near2 = true;
            break;
          }
        }

      if (near2) base[i] = -24;
    }
  }

  blur(macro, base, 6);

  for (i = 0; i < N; i++) {
    [x, y] = macro.at(i);

    var r = D.hypot(x - 32768, y - 32768);

    //coasts: the plates' outlines broken - peninsulas, bays, inland seas
    base[i] +=
      arc[i] +
      16 * fbm(seed + 41, x / 11000, y / 11000, 4, 0.6) +
      12 * fbm(seed + 43, x / 3500, y / 3500, 4) +
      5 * fbm(seed + 45, x / 1200, y / 1200, 3);
    //the world's edge is sea: nothing reaches past ~29,000 tiles out
    base[i] -= 70 * smoothstep(25000, 30500, r);
  }

  var sea = quantile(base, 1 - land);

  for (i = 0; i < N; i++) {
    base[i] -= sea;
    //low land: most of it a few steps up, as Earth's (hypsometry)
    //o.smoothShore (round 04): the step up to 1 eased in, so the shore's
    //ease (o.shore) starts at the water, not two thirds done
    if (base[i] > 0)
      base[i] = (o.smoothShore ? Math.min(1, base[i]) : 1) + base[i] * 0.25;
    else belt[i] *= 0.3;
  }

  //how far inland, in tiles (escarpments stand back from the coast)
  var coast = macro.channel().fill(1e9),
    queue = [];

  for (i = 0; i < N; i++)
    if (base[i] <= 0) {
      coast[i] = 0;
      queue.push(i);
    }
  for (var qh = 0; qh < queue.length; qh++) {
    var cc = queue[qh],
      ccx = cc % macro.n;

    for (var nb2 of [cc - 1, cc + 1, cc - macro.n, cc + macro.n]) {
      if (nb2 < 0 || nb2 >= N || Math.abs((nb2 % macro.n) - ccx) > 1) continue;
      if (coast[nb2] > coast[cc] + macro.cell) {
        coast[nb2] = coast[cc] + macro.cell;
        queue.push(nb2);
      }
    }
  }
  blur(macro, coast, 1);

  var foot = Float32Array.from(belt);

  blur(macro, foot, 8);
  for (i = 0; i < N; i++) hills[i] = Math.min(1, hills[i] + 2.5 * foot[i]);
  blur(macro, axc, 2);
  blur(macro, axs, 2);

  //erosion over the land and its belts: valleys that branch and drain
  var h = new Float32Array(N),
    up = new Float32Array(N);

  for (i = 0; i < N; i++) {
    h[i] = base[i] + (base[i] > 0 ? belt[i] * (o.beltLift ?? 30) : 0);
    up[i] = base[i] > 0 ? belt[i] * 0.8 + 0.05 : 0;
  }

  var wet = erode(macro, h, up, o.erosion ?? 25, 0.03);

  return {
    macro,
    h,
    belt,
    owner,
    area,
    hills,
    axc,
    axs,
    wet,
    coast,
    seed,
    built: Date.now() - t0,
  };
}

// @hot every height asked of the world
export function heightOf(W, o, x, y) {
  //coves and headlands: the land's base read a little off (warpB)
  warpB(W, o, x, y);

  var macro = W.macro,
    seed = W.seed,
    bx = WARPED[0],
    by = WARPED[1],
    b = macro.sample(W.h, bx, by),
    m = Math.max(0, Math.min(1, macro.sample(W.belt, x, y))),
    hl = Math.max(0, Math.min(1, macro.sample(W.hills, x, y))),
    wet = smoothstep(5, 11, macro.sample(W.wet, x, y)),
    peak = o.peak ?? 190,
    h = b + fbm(seed + 11, x / 700, y / 700, 4) * 1.5,
    //hills and mountains ease down to the shore, so no seawall where they
    //meet it (round 04: o.shore, how high the land base is where they are
    //whole; 0 = off)
    //o.shoreVary (round 04): the ease steeper or broader along the coast -
    //narrow beaches under bluffs, wide ones on flats
    sf = o.shore
      ? smoothstep(
          0,
          o.shore *
            (o.shoreVary
              ? 0.35 +
                1.3 * smoothstep(-0.3, 0.3, fbm(seed + 99, x / 500, y / 500, 2))
              : 1),
          b,
        )
      : 1;

  if (b > 0) {
    var amp = 0.5 + 15 * D.pow(hl * (1 - 0.6 * wet), 1.6);

    //o.valleys (round 04): the low country shaped by its drainage - the
    //isotropic swell kept for hill country only
    var hillK = o.valleys ? smoothstep(0.25, 0.6, hl) : 1;

    //o.hills (round 04): another generator's hill country, as o.massif
    h +=
      sf *
      hillK *
      (o.hills
        ? o.hills(x, y, amp)
        : amp * (1 + 2.4 * fbm(seed + 17, x / 220, y / 220, 5, 0.55)));

    //river valleys and the ground between them (round 04, o.valleys steps
    //deep): two winding networks (valleyField); flat floors, the land
    //rising away from them to divides, a few steps on plains, up to
    //o.downs on rolling downs; never under a massif nor below the sea
    if (o.valleys) {
      var VD = valleyDist(W, o, x, y, wet),
        d1 = VD.d1,
        d2 = VD.d2,
        dep =
          o.valleys *
          //the channel's own size only near it: at the divide, where the
          //nearest channel changes, every valley's the same - no seam
          (o.drain
            ? 0.5 +
              0.5 *
                Math.min(
                  1,
                  (VD.L * D.pow(1 - d1, 3) + 1 - D.pow(1 - d1, 3)) / 3,
                )
            : 0.6 + 0.4 * wet) *
          (1 - smoothstep(0.05, 0.3, m)),
        downs = smoothstep(-0.15, 0.35, fbm(seed + 211, x / 5000, y / 5000, 3)),
        R = dep + (o.downs ?? 0) * downs,
        rise =
          R *
          (1 - hillK) *
          D.pow(d1, 0.8) *
          (0.55 + 0.45 * d2) *
          (1 + 0.15 * fbm(seed + 213, x / 60, y / 60, 1));

      //o.rills (round 04): the smallest routed channels cut as V's, 1-3
      //steps, deeper in hills and downs - contours crenellate, no ovals
      var rill = 0;

      if (o.rills && VD.dc !== undefined)
        rill =
          o.rills *
          (0.35 + 0.65 * Math.max(hillK, downs)) *
          (1 - smoothstep(0.05, 0.3, m)) *
          D.pow(1 - Math.min(1, VD.dc / 28), 1.5);

      //o.knobs (round 04): spurs between the rills, hollows along them -
      //highs follow the drainage, so contours wander without ringing
      var knob =
        o.knobs && VD.dc !== undefined
          ? o.knobs *
            (0.3 + 0.7 * Math.max(hillK, downs)) *
            (1 - smoothstep(0.05, 0.3, m)) *
            (2 * smoothstep(3, 30, VD.dc) - 1) *
            (0.6 + 0.4 * fbm(seed + 215, x / 150, y / 150, 1))
          : 0;

      h = Math.max(Math.min(h, 1), h - sf * (dep + rill) + sf * (rise + knob));
    }
  }

  //o.benches (round 04): in some hill country (patches ~400 tiles, a
  //third of it), the slope gathered into drops of 2-5 steps with flatter
  //treads between; where the drops fall wanders, the rills cut through
  //them, none on the downs - a landform, not a rule
  if (o.benches && b > 0 && h > 2) {
    var bw =
      smoothstep(0.1, 0.4, fbm(seed + 233, x / 400, y / 400, 2)) *
      (1 - (o.valleys ? downs : 0)) *
      (o.drain && VD ? Math.min(1, VD.dc / 40) : 1) *
      (1 - smoothstep(0.05, 0.3, m));

    if (bw > 0) {
      var P =
          o.benches *
          (0.65 +
            0.7 * smoothstep(-0.3, 0.3, fbm(seed + 235, x / 900, y / 900, 2))),
        bph = 1.5 * fbm(seed + 231, x / 140, y / 140, 3),
        bt = h / P + bph,
        fl = Math.floor(bt),
        bk = (fl + smoothstep(0.3, 0.7, bt - fl) - bph) * P;

      h += (bk - h) * (o.benchK ?? 0.7) * bw * smoothstep(2, 2 + P, h);
    }
  }

  //massifs: distinct peaks (mapgen4's way: distances to scattered
  //points) in cells drawn out along the belt's axis, so peaks line up in
  //ridges with valleys between; each its own height, passes where two
  //meet. Their upper flanks break in rock bands: walls of 15-30 steps
  //(the height model draws them), the lower slopes eased.
  //round 03: another generator's mountains (rounds/03-massifs)
  if (o.massif && m > 0.01) {
    var ms = sf * o.massif(x, y, m, wet);

    //o.shoreSlope (round 04): no steeper than this many steps a tile from
    //the sea, the shore's distance read off the base's slope (b / |grad b|)
    if (o.shoreSlope && b > 0) {
      var gb =
          D.hypot(
            macro.sample(W.h, bx + 32, by) - macro.sample(W.h, bx - 32, by),
            macro.sample(W.h, bx, by + 32) - macro.sample(W.h, bx, by - 32),
          ) / 64,
        cap = (o.shoreSlope * b) / Math.max(gb, 1e-3);

      //a soft min: the cap bends the mountain down, not a flat top
      if (ms > 0) ms = (ms * cap) / D.pow(D.pow(ms, 4) + D.pow(cap, 4), 0.25);
    }
    h += ms;
  } else if (m > 0.01) {
    var th = D.atan2(macro.sample(W.axs, x, y), macro.sample(W.axc, x, y)) / 2,
      tx = D.cos(th),
      ty = D.sin(th),
      S = o.peakSpacing ?? 150,
      u0 = (x * tx + y * ty) / 1.8,
      v0 = -x * ty + y * tx,
      wx = u0 + 0.4 * S * fbm(seed + 51, x / 400, y / 400, 3),
      wy = v0 + 0.4 * S * fbm(seed + 52, x / 400, y / 400, 3),
      cx = Math.floor(wx / S),
      cy = Math.floor(wy / S),
      f1 = Infinity,
      f2 = Infinity,
      top = 0,
      band = 20;

    for (var j = -1; j <= 1; j++)
      for (var i = -1; i <= 1; i++) {
        var hsh = hash(seed + 57, cx + i, cy + j),
          px = (cx + i + 0.15 + 0.7 * ((hsh & 0xffff) / 65536)) * S,
          py = (cy + j + 0.15 + 0.7 * ((hsh >>> 16) / 65536)) * S,
          dd = D.hypot(wx - px, wy - py);

        if (dd < f1) {
          f2 = f1;
          f1 = dd;
          var h2 = hash(seed + 59, cx + i, cy + j);

          top = 0.45 + 0.55 * ((h2 & 0xffff) / 65536);
          band = 15 + 15 * ((h2 >>> 16) / 65536);
        } else if (dd < f2) f2 = dd;
      }

    var cone = D.pow(Math.min(1, (f2 - f1) / (0.55 * S)), o.sharp ?? 1.6),
      crag = 0.85 + 0.3 * ridged(seed + 13, x / 70, y / 70, 3, 0.5),
      mh = D.pow(m, 0.6) * peak * top * cone * crag * (1 - 0.5 * wet);

    //rock bands on the upper flanks: shelves `band` steps apart, sheer
    //risers, their edges wandering
    var up = smoothstep(0.25, 0.5, cone);

    if (up > 0 && mh > band) {
      var ph = 0.4 * fbm(seed + 55, x / 90, y / 90, 3),
        t = mh / band + ph,
        f = t - Math.floor(t),
        banded = (Math.floor(t) + smoothstep(0.75, 1, f) - ph) * band;

      mh += (banded - mh) * up;
    }

    h += m * 10 + mh;
  }

  //archipelagos (round 04, o.islands): in some stretches of shallow sea,
  //islands of many sizes - a hilly one, a low cay
  if (b <= 0 && o.islands && b > -18) {
    var arch =
      smoothstep(0.22, 0.4, fbm(seed + 101, x / 6000, y / 6000, 2)) *
      smoothstep(-18, -8, b);

    if (arch > 0) {
      var isl =
        fbm(seed + 103, x / 900, y / 900, 4) +
        0.3 * fbm(seed + 105, x / 160, y / 160, 2) -
        0.4 +
        0.15 * arch;

      if (isl > 0) {
        var ih = 1 + isl * o.islands * arch;

        return quant(o, x, y, Math.max(h, ih));
      }
    }
  }

  if (b <= 0) return Math.round(h);

  //cliffs where the geology puts them, away from the massifs
  var away = 1 - smoothstep(0.05, 0.2, m),
    lift = 0,
    inland = macro.sample(W.coast, x, y);

  //escarpments (the Drakensberg): in some regions a plateau's edge stands
  //back from the coast and runs along it, the plateau P steps up
  //o.escarpFrom makes them rarer (round 04), o.escarpVary their height
  //uneven and their edge scalloped
  lift += escarpLift(W, o, x, y, inland);

  //mesas and buttes (Monument Valley): a field of flat tops of many sizes,
  //sheer all round
  //only in dry country - deep inland, off the rivers (round 04: none on
  //green plains) - sparse, of three sizes: buttes, mesas, tablelands
  var mr =
    smoothstep(
      o.mesaFrom ?? 0.1,
      (o.mesaFrom ?? 0.1) + 0.2,
      fbm(seed + 75, x / 9000, y / 9000, 2),
    ) *
    smoothstep(o.mesaInland ?? 1500, (o.mesaInland ?? 1500) + 2500, inland) *
    (1 - wet) *
    //o.mesaWithin (round 04): none in the cold beyond this radius, where
    //dry means frozen, not desert
    (o.mesaWithin
      ? 1 -
        smoothstep(
          o.mesaWithin - 2000,
          o.mesaWithin,
          D.hypot(x - 32768, y - 32768),
        )
      : 1);

  if (mr > 0) {
    var best = 0;

    for (var sc = 0; sc < 3; sc++) {
      var B = MESA_ACROSS[sc],
        keep = MESA_KEPT[sc],
        mbx = Math.floor(x / B),
        mby = Math.floor(y / B);

      for (j = -1; j <= 1; j++)
        for (i = -1; i <= 1; i++) {
          var hb = hash(seed + 79 + sc * 13, mbx + i, mby + j);

          if ((hb & 0xff) / 256 > keep) continue;

          var cxp = (mbx + i + 0.2 + 0.6 * (((hb >>> 8) & 0xff) / 256)) * B,
            cyp = (mby + j + 0.2 + 0.6 * (((hb >>> 16) & 0xff) / 256)) * B,
            rad = B * (0.1 + 0.28 * ((hb >>> 24) / 256)),
            //outlines warped at the mesa's own scale: lobes, not discs
            dr =
              D.hypot(x - cxp, y - cyp) *
              (1 +
                0.35 * fbm(seed + 81 + sc, x / (B * 0.35), y / (B * 0.35), 3)),
            hgt =
              (o.mesa ?? 26) *
              MESA_HIGH[sc] *
              (0.6 + 0.6 * (((hb >>> 4) & 0xf) / 16));

          best = Math.max(best, hgt * smoothstep(rad + 1.5, rad - 0.5, dr));
        }
    }

    lift += mr * best;
  }

  //sea cliffs (Dover, Moher): on stretches of some coasts, broken by coves
  //at sea level - a harbour is never far
  var cl = smoothstep(
    o.cliffFrom ?? 0.25,
    0.35,
    fbm(seed + 61, x / 4000, y / 4000, 3),
  );

  //escarpments' and mesas' lift: on all the base's land, so a gully that
  //dips under the sea there is a valley on the plateau, not a drowned
  //inlet with a bluff round it (round 04)
  var inner = lift;

  if (cl > 0 && inland < 2000) {
    var sea0 = lift;

    //o.cliffVary (round 04): coves more often, the bluff's height
    //changing every hundred tiles or so, not one even wall
    var cv = o.cliffVary ? 0.08 : 0,
      cove = smoothstep(
        (o.cliffTilt ? -0.1 : 0.02) + cv,
        (o.cliffTilt ? 0.25 : 0.12) + cv,
        fbm(seed + 63, x / 300, y / 300, 2),
      );

    //its height wanders along the coast, and drops to nothing for
    //stretches - beaches, harbour mouths (round 04)
    lift +=
      cl *
      cove *
      smoothstep(
        o.cliffTilt ? -0.3 : -0.05,
        o.cliffTilt ? 0.35 : 0.2,
        fbm(seed + 67, x / 600, y / 600, 2),
      ) *
      ((o.cliffLow ?? 6) +
        24 * smoothstep(-0.3, 0.3, fbm(seed + 65, x / 250, y / 250, 2))) *
      (o.cliffMin ? 1 - smoothstep(1200, 2000, inland) : 1) *
      (o.cliffVary
        ? //the bluff's own height, at the shore only: inland it would
          //raise knolls behind the cliff
          (1 -
            0.55 *
              (1 - smoothstep(0, 40, inland)) *
              (1 -
                smoothstep(-0.25, 0.25, fbm(seed + 69, x / 45, y / 45, 2)))) *
          //down to a beach where a river reaches the sea
          (o.drain ? smoothstep(8, 50, o.drain(x, y).dm) : 1)
        : 1);
    //o.cliffMin (round 04): a bluff of that many steps or none, never a
    //row of 1-2 step walls along the shore
    //- eased over the lift's own size, so where it fades inland it fades,
    //not a wall round its edge
    if (o.cliffMin)
      lift =
        sea0 +
        (lift - sea0) *
          smoothstep(
            //at the shore only: inland, where the gates fade, the lift
            //fades with them instead of snapping to a wall
            o.cliffMin *
              (o.cliffVary ? 0.8 : 0.6) *
              (1 - smoothstep(10, 60, inland)),
            o.cliffMin,
            lift - sea0,
          );

    //o.cliffTilt (round 04): full at the cliff, the land behind easing
    //down inland over this many tiles - a scarp on the sea side only;
    //after cliffMin, which is the bluff's height, so no ring inland
    if (o.cliffTilt)
      lift =
        sea0 + (lift - sea0) * (1 - 0.9 * smoothstep(0, o.cliffTilt, inland));
  }

  if (b > 0 && inner > 0) {
    var hi = h + inner * away;

    return quant(o, x, y, hi + (hi > 0 ? (lift - inner) * away : 0));
  }

  return quant(o, x, y, h + (h > 0 ? lift * away : 0));
}

//heightOf's mesas of three sizes: how far apart, how many kept, how high
var MESA_ACROSS = [70, 170, 420],
  MESA_KEPT = [0.3, 0.22, 0.15],
  MESA_HIGH = [0.5, 1, 1.4];

//which landforms act at x, y (for finding them: concept sheets, review)
export function landforms(W, x, y) {
  var s = W.seed;

  return {
    massif: Math.max(0, W.macro.sample(W.belt, x, y)),
    escarp: fbm(s + 71, x / 9000, y / 9000, 2),
    mesa: fbm(s + 75, x / 9000, y / 9000, 2),
    cliff: fbm(s + 61, x / 4000, y / 4000, 3),
  };
}

//the low country's drainage (round 04): two winding networks, the zero
//lines of warped noise at ~1,100 and ~440 tiles; wide/w2 how wide a floor
//is in its noise, wider where the macro drainage is wetter
function valleyField(W, x, y, wet) {
  var seed = W.seed,
    vs = 1100,
    wide = 0.018 + 0.02 * wet;

  return {
    vn:
      fbm(
        seed + 201,
        (x + 180 * fbm(seed + 203, x / 400, y / 400, 2)) / vs,
        (y + 180 * fbm(seed + 204, x / 400, y / 400, 2)) / vs,
        3,
      ) +
      0.12 * fbm(seed + 205, x / 140, y / 140, 2),
    vn2:
      fbm(
        seed + 207,
        (x + 90 * fbm(seed + 208, x / 200, y / 200, 2)) / (vs * 0.4),
        (y + 90 * fbm(seed + 209, x / 200, y / 200, 2)) / (vs * 0.4),
        3,
      ) +
      0.1 * fbm(seed + 210, x / 80, y / 80, 2),
    wide,
    w2: wide * 0.7,
  };
}

//how far across a routed river's valley a point d tiles from it is: 0 at
//its floor's edge, 1 where it has risen to the land round it - bigger
//rivers, wider floors and valleys (round 04); o.drain's rank, so where two
//valleys meet the one reaching furthest counts, and they agree
// @hot every height on the land
export function valleyReach(o, d, flow) {
  var L = D.log2(1 + flow / (o.riverFlow ?? 40)),
    floor = 4 + 7 * L;

  return (d - floor) / (Math.min(280, floor + 45 + 35 * L) - floor);
}

//how far from the valleys (round 04): d1 from a main valley's floor, d2
//from a side valley's, 0 on the floor .. 1 out of it; L how big the main
//river is (log2 of its flow over o.riverFlow); from o.drain (routed water,
//rounds/03-massifs/drainage.mjs) when given, else the noise networks
// @hot every height on the land
function valleyDist(W, o, x, y, wet) {
  if (o.drain) {
    var q = o.drain(x, y),
      L = D.log2(1 + q.fm / (o.riverFlow ?? 40)),
      out = ROUTED;

    out.d1 = smoothstep(0, 1, valleyReach(o, q.dm, q.fm));
    out.d2 = smoothstep(3, 45, q.ds);
    out.L = L;
    out.dm = q.dm;
    out.dc = q.dc;

    return out;
  }

  // cold: with no routed water only (the terrain program's earlier rounds)
  var V = valleyField(W, x, y, wet);

  // alloc: with no routed water only (the terrain program's earlier rounds)
  return {
    d1: smoothstep(V.wide, V.wide * 9, Math.abs(V.vn)),
    d2: smoothstep(V.w2, V.w2 * 9, Math.abs(V.vn2)),
    L: 0,
    vn: V.vn,
    wide: V.wide,
  };
}

//valleyDist's answer by routed water: the same object every time, read
//before it is asked again
var ROUTED = { d1: 0.5, d2: 0.5, L: 0.5, dm: 0.5, dc: 0.5 };

//the land's broad shape, for routing water over it (round 04): the base
//as heightOf reads it, the slow swell, the hills' and the mountains' bulk
//an escarpment's lift at x, y (heightOf's, and routeHeight's so the water
//knows the plateau); inland the tiles to the coast
//a height to its step (round 04): o.dither(x, y), under a step, moves
//where each step's edge falls - contours ragged, the ground no lumpier;
//not at the shore, which stays where the sea puts it
// @hot every height asked of the world
function quant(o, x, y, v) {
  //o.raw: the height unrounded, for routing water over (round 05)
  if (o.raw) return v;
  if (o.dither && v > 1.5) v += o.dither(x, y) * smoothstep(1.5, 3, v);

  return Math.round(v);
}

// @hot every height on the land
function escarpLift(W, o, x, y, inland) {
  var seed = W.seed;

  var e0 = o.escarpFrom ?? 0.05,
    er = smoothstep(e0, e0 + 0.2, fbm(seed + 71, x / 9000, y / 9000, 2));

  if (er > 0) {
    var D =
        (o.escarpBack ?? 1600) + 700 * fbm(seed + 72, x / 3000, y / 3000, 3),
      at =
        inland +
        35 * fbm(seed + 73, x / 260, y / 260, 2) +
        (o.escarpVary ? 300 * fbm(seed + 76, x / 2200, y / 2200, 2) : 0),
      vary = o.escarpVary
        ? (0.45 +
            0.55 *
              smoothstep(-0.3, 0.3, fbm(seed + 74, x / 2500, y / 2500, 3))) *
          (0.7 + 0.3 * smoothstep(D, D + 1500, at))
        : 1;

    return er * (o.escarp ?? 30) * vary * smoothstep(D - 2, D + 2, at);
  }

  return 0;
}

export function routeHeight(W, o, x, y) {
  warpB(W, o, x, y);

  var macro = W.macro,
    seed = W.seed,
    bx = WARPED[0],
    by = WARPED[1],
    b = macro.sample(W.h, bx, by),
    m = Math.max(0, Math.min(1, macro.sample(W.belt, x, y))),
    hl = Math.max(0, Math.min(1, macro.sample(W.hills, x, y)));

  if (b <= 0) return b;

  //the sea where heightOf has it (round 04): the base and its noise, the
  //hills eased in from the shore - else rivers run across inlets
  var h0 = b + fbm(seed + 11, x / 700, y / 700, 4) * 1.5;

  if (h0 <= 0) return h0;

  var sf = o.shore ? smoothstep(0, o.shore, b) : 1,
    swell =
      15 * D.pow(hl, 1.6) * (1 + 2.4 * fbm(seed + 17, x / 600, y / 600, 3));

  //hill country as heightOf has it (o.hills): its gullies drown into
  //inlets, and the water must know
  if (o.hills) {
    var wet = smoothstep(5, 11, macro.sample(W.wet, x, y)),
      amp = 0.5 + 15 * D.pow(hl * (1 - 0.6 * wet), 1.6),
      hillK = o.valleys ? smoothstep(0.25, 0.6, hl) : 1,
      hh = h0 + sf * hillK * o.hills(x, y, amp);

    //a gully under the sea on an escarpment's plateau is a valley on it
    if (hh <= 0) {
      var el = escarpLift(W, o, x, y, macro.sample(W.coast, x, y));

      if (hh + el <= 0) return hh;
      hh += el;
    }

    return hh + sf * ((1 - hillK) * swell + 120 * m);
  }

  return h0 + sf * (swell + 120 * m);
}

//where heightOf reads the land's base: o.coastWarp tiles at 350 and 110
//tiles' scale, o.coves at 45, o.bigWarp at 2,500 so no continent's side
//runs straight for thousands (round 04): x and y into WARPED, read at once
var WARPED = new Float64Array(2);

// @hot every height asked of the world
function warpB(W, o, x, y) {
  var seed = W.seed,
    cw = o.coastWarp || 0,
    gw = o.bigWarp || 0;

  WARPED[0] =
    x +
    gw * fbm(seed + 95, x / 2500, y / 2500, 3) +
    cw * fbm(seed + 91, x / 350, y / 350, 3) +
    0.35 * cw * fbm(seed + 93, x / 110, y / 110, 2) +
    (o.coves ? 0.22 * cw * fbm(seed + 97, x / 45, y / 45, 2) : 0);
  WARPED[1] =
    y +
    gw * fbm(seed + 96, x / 2500, y / 2500, 3) +
    cw * fbm(seed + 92, x / 350, y / 350, 3) +
    0.35 * cw * fbm(seed + 94, x / 110, y / 110, 2) +
    (o.coves ? 0.22 * cw * fbm(seed + 98, x / 45, y / 45, 2) : 0);
}

//a river's water on a main valley's floor (round 04): drawn as water at
//the floor's height; none in the mountains, none at sea
export function riverAt(W, o, x, y) {
  if (!o.valleys) return false;

  var m = W.macro.sample(W.belt, x, y),
    wet = smoothstep(5, 11, W.macro.sample(W.wet, x, y));

  //into the foothills as far as the valleys are cut (round 04)
  if (m > (o.drain ? 0.3 : 0.1)) return false;

  var D = valleyDist(W, o, x, y, wet);

  if (o.drain) return D.L >= 1 && D.dm < 1 + 1.6 * D.L;

  return Math.abs(D.vn) < D.wide * (0.25 + 0.25 * wet);
}
