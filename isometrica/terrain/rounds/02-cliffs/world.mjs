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
} from "../01-world-shape/lib.mjs";

export function makeWorld(o = {}) {
  var seed = o.seed ?? SEED,
    //Earth's 29% of the world's disc (inside ~29,000 tiles), 18% of the square
    land = o.land ?? 0.18,
    count = o.plates ?? 30,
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

  //continents: a few landmasses grouped round the middle as Earth's map
  //groups the Americas, Africa and Eurasia - each a warped ellipse of its
  //own (its coast its own shape, not the plates' outlines); one large near
  //the middle, the rest in a loose ring, oceans between
  var K = o.continents ?? 5,
    turn = rand() * Math.PI * 2,
    C = [];

  for (k = 0; k < K; k++) {
    var ang =
        turn + (k / Math.max(1, K - 1)) * Math.PI * 2 + (rand() - 0.5) * 0.9,
      rad = k === 0 ? rand() * 2000 : 16500 + rand() * 4500,
      big = k === 0 ? 1 : 0.45 + 0.4 * rand();

    C.push({
      x: 32768 + Math.cos(ang) * rad,
      y: 32768 + Math.sin(ang) * rad,
      a: 8500 * big,
      b: (3800 + 2400 * rand()) * big,
      t: rand() * Math.PI,
    });
  }

  function landAt(x, y) {
    //warped, so no ellipse stays an ellipse
    var wx = x + 3500 * fbm(seed + 3, x / 12000, y / 12000, 4),
      wy = y + 3500 * fbm(seed + 4, x / 12000, y / 12000, 4),
      f = -1;

    for (var c of C) {
      var dx = wx - c.x,
        dy = wy - c.y,
        u = (dx * Math.cos(c.t) + dy * Math.sin(c.t)) / c.a,
        v = (-dx * Math.sin(c.t) + dy * Math.cos(c.t)) / c.b;

      f = Math.max(f, 1 - Math.hypot(u, v));
    }

    return f;
  }

  for (k = 0; k < count; k++) cont[k] = landAt(P.px[k], P.py[k]) > 0 ? 1 : 0;

  for (k = 0; k < count; k++) {
    var a = rand() * Math.PI * 2;

    vx.push(Math.cos(a));
    vy.push(Math.sin(a));
  }

  for (i = 0; i < N; i++) {
    var p = P.first[i],
      q = P.second[i],
      d = P.edge[i],
      nx = P.px[q] - P.px[p],
      ny = P.py[q] - P.py[p],
      nl = Math.hypot(nx, ny) || 1,
      conv = ((vx[p] - vx[q]) * nx + (vy[p] - vy[q]) * ny) / nl,
      [x, y] = macro.at(i),
      u = 0;

    var f = landAt(x, y);

    //low, wide interiors (most land is low on Earth), shelves round them
    base[i] =
      f > 0 ? 8 + 6 * smoothstep(0, 0.3, f) : -24 + 30 * Math.max(-0.5, f);

    if (conv > 0.15) {
      var s = Math.min(1, conv);

      if (cont[p] && cont[q]) u = s * smoothstep(1700, 0, d);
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

    var th = 2 * (Math.atan2(ny, nx) + Math.PI / 2);

    axc[i] = Math.cos(th);
    axs[i] = Math.sin(th);
  }

  blur(macro, base, 6);

  for (i = 0; i < N; i++) {
    [x, y] = macro.at(i);

    var r = Math.hypot(x - 32768, y - 32768);

    //coasts: the plates' outlines broken - peninsulas, bays, inland seas
    base[i] +=
      arc[i] +
      22 * fbm(seed + 41, x / 11000, y / 11000, 7, 0.6) +
      8 * fbm(seed + 43, x / 2500, y / 2500, 4);
    //the world's edge is sea: nothing reaches past ~29,000 tiles out
    base[i] -= 70 * smoothstep(25000, 30500, r);
  }

  var sea = quantile(base, 1 - land);

  for (i = 0; i < N; i++) {
    base[i] -= sea;
    if (base[i] > 0) base[i] = 1 + base[i] * 0.6;
    else belt[i] *= 0.3;
  }

  var foot = Float32Array.from(belt);

  blur(macro, foot, 8);
  for (i = 0; i < N; i++) hills[i] = Math.min(1, hills[i] + 2.5 * foot[i]);
  blur(macro, axc, 2);
  blur(macro, axs, 2);

  //erosion over the land and its belts: valleys that branch and drain
  var h = new Float32Array(N),
    up = new Float32Array(N);

  for (i = 0; i < N; i++) {
    h[i] = base[i] + (base[i] > 0 ? belt[i] * 30 : 0);
    up[i] = base[i] > 0 ? belt[i] * 0.8 + 0.05 : 0;
  }

  var wet = erode(macro, h, up, o.erosion ?? 25, 0.03);

  return {
    macro,
    h,
    belt,
    hills,
    axc,
    axs,
    wet,
    seed,
    built: Date.now() - t0,
  };
}

export function heightOf(W, o, x, y) {
  var { macro, seed } = W,
    b = macro.sample(W.h, x, y),
    m = Math.max(0, Math.min(1, macro.sample(W.belt, x, y))),
    hl = Math.max(0, Math.min(1, macro.sample(W.hills, x, y))),
    wet = smoothstep(5, 11, macro.sample(W.wet, x, y)),
    peak = o.peak ?? 190,
    h = b + fbm(seed + 11, x / 700, y / 700, 4) * 1.5;

  if (b > 0) {
    var amp = 0.5 + 15 * Math.pow(hl * (1 - 0.6 * wet), 1.6);

    h += amp * (1 + 2.4 * fbm(seed + 17, x / 220, y / 220, 5, 0.55));
  }

  //massifs: distinct peaks (mapgen4's way: distances to scattered
  //points), each its own height, valleys and passes where two meet, the
  //cells warped so no line runs straight; crags where the faces are steep
  //enough for the height model to break them into walls
  if (m > 0.01) {
    var S = o.peakSpacing ?? 150,
      wx = x + 0.45 * S * fbm(seed + 51, x / 400, y / 400, 3),
      wy = y + 0.45 * S * fbm(seed + 52, x / 400, y / 400, 3),
      cx = Math.floor(wx / S),
      cy = Math.floor(wy / S),
      f1 = Infinity,
      f2 = Infinity,
      top = 0;

    for (var j = -1; j <= 1; j++)
      for (var i = -1; i <= 1; i++) {
        var hsh = hash(seed + 57, cx + i, cy + j),
          px = (cx + i + 0.15 + 0.7 * ((hsh & 0xffff) / 65536)) * S,
          py = (cy + j + 0.15 + 0.7 * ((hsh >>> 16) / 65536)) * S,
          dd = Math.hypot(wx - px, wy - py);

        if (dd < f1) {
          f2 = f1;
          f1 = dd;
          top = 0.45 + 0.55 * (hash(seed + 59, cx + i, cy + j) / 4294967296);
        } else if (dd < f2) f2 = dd;
      }

    var cone = Math.pow(Math.min(1, (f2 - f1) / (0.55 * S)), o.sharp ?? 1.8),
      crag = 0.8 + 0.4 * ridged(seed + 13, x / 70, y / 70, 3, 0.5);

    h += m * 10 + Math.pow(m, 0.6) * peak * top * cone * crag * (1 - 0.5 * wet);
  }

  if (b <= 0) return Math.round(h);

  //cliffs as features, away from the massifs (their own faces break into
  //crags by themselves): each a few tall walls, not stairs everywhere
  var away = 1 - smoothstep(0.05, 0.2, m),
    lift = 0;

  //escarpments (Drakensberg): a plateau's edge, a wall along a wandering
  //line, the plateau P steps up
  var es = fbm(seed + 71, x / 5000, y / 5000, 4),
    P = o.escarp ?? 30;

  lift +=
    P * smoothstep(0.24, 0.245, es) * (1 - 0.3 * smoothstep(0.245, 0.5, es));

  //mesas and buttes (Monument Valley): flat-topped, sheer, in some regions
  var mr = smoothstep(0.1, 0.3, fbm(seed + 75, x / 9000, y / 9000, 2)),
    mesa = fbm(seed + 77, x / 260, y / 260, 4);

  if (mr > 0) lift += mr * (o.mesa ?? 24) * smoothstep(0.22, 0.235, mesa);

  //sea cliffs (Dover, Moher): some coasts lift the land behind them, a few
  //coves left low for a harbour
  var cl = smoothstep(
    o.cliffFrom ?? 0.2,
    0.3,
    fbm(seed + 61, x / 4000, y / 4000, 3),
  );

  if (cl > 0) {
    var cove = smoothstep(-0.05, 0.1, fbm(seed + 63, x / 350, y / 350, 2));

    lift +=
      cl *
      cove *
      (10 + 20 * smoothstep(-0.3, 0.3, fbm(seed + 65, x / 1500, y / 1500, 2)));
  }

  return Math.round(h + (h > 0 ? lift * away : 0));
}

//which landforms act at x, y (for finding them: concept sheets, review)
export function landforms(W, x, y) {
  var s = W.seed;

  return {
    massif: Math.max(0, W.macro.sample(W.belt, x, y)),
    escarp: fbm(s + 71, x / 5000, y / 5000, 4),
    mesa: fbm(s + 75, x / 9000, y / 9000, 2),
    cliff: fbm(s + 61, x / 4000, y / 4000, 3),
  };
}
