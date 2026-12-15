/**
 * Terragen's Earth: the terrain program's world (rounds 01-05, the
 * owner's picks) as one function of a seed - continents, coasts, massifs,
 * mesas, fjords, the drainage and its rivers. makeEarth works the world's
 * broad shape out once (a few seconds); height(x, y) is then a point
 * function, the same everywhere it is asked. See the root skill `terrain`
 * and isometrica/terrain/ (CONCEPT.md, rounds/).
 */
import D from "shared/detmath";
import GridCache from "shared/gridcache";
import {
  makeWorld,
  heightOf,
  landforms,
  riverAt,
  routeHeight,
  valleyReach,
  reachOf,
  worldData,
} from "./world.js";
import {
  massif,
  massifCrest,
  troughRiver,
  troughAt,
  DEFAULTS,
} from "./massif.js";
import { smoothstep, fbm } from "./lib.js";
import { gullies } from "./gullies.js";
import { makeDrainage } from "./drainage.js";

/**
 * @param [data] {Object} - another Earth's data() (posted from another
 *        thread): its broad shape taken as it is, not worked out again
 */
export function makeEarth(data) {
  //gullies and walls that wander (round 04)
  var M = {
    ...DEFAULTS,
    gully: { ...DEFAULTS.gully, amp: 7 },
    meander: 25,
    wallFrom: 130,
    gullyFrom: 140,
  };

  //what a point's neighbours ask again (the hills' and the mountains'
  //slopes, a block's margin): kept by point (shared/gridcache), the same
  //numbers worked out once
  var keep = (fn) => GridCache(fn, { page: 64, pages: 16 }),
    swell = keep((u, v) => fbm(W.seed + 17, u / 600, v / 600, 4, 0.5)),
    crest = keep((x, y) => massifCrest(W.seed, x, y, M)),
    trough = keep((x, y) => troughAt(W.seed, x, y, M)),
    AT = {
      crest: (s, x, y) => crest.get(x, y),
      trough: (s, x, y) => trough.get(x, y),
    };

  //continents kept apart, of more even sizes (round 04)
  var W = makeWorld({
      apart: true,
      even: true,
      continents: 5,
      land: 0.24,
      grow: 0.2,
      gap: 14,
      smoothShore: true,
      cratonsWithin: 21000,
      cratonsApart: 8500,
      beltLift: 10,
      data: data && data.world,
    }),
    O = {
      shore: 4,
      coastWarp: 160,
      coves: true,
      shoreVary: true,
      cliffFrom: 0.02,
      bigWarp: 800,
      shoreSlope: 2,
      valleys: 5,
      rills: 3.5,
      knobs: 5,
      benches: 3,
      downs: 20,
      cliffMin: 12,
      cliffLow: 12,
      cliffTilt: 150,
      cliffVary: true,
      islands: 90,
      escarpFrom: 0.25,
      escarpVary: true,
      mesaWithin: 6000,
      mesa: 0, //round 02's discs off: mesas() below (gate 14)
      //hill country (round 04): a smooth swell at 600 tiles with gullies
      //running down it (the erosion filter): valleys that branch, no grain
      hills: (x, y, amp) => {
        var f = swell.get,
          s = f(x, y),
          k = (2.4 * amp) / 16 / 0.12, //slope, in 0.12-steps-a-tile units
          gx = (f(x + 8, y) - f(x - 8, y)) * k,
          gy = (f(x, y + 8) - f(x, y - 8)) * k;

        return (
          amp * (1 + 2.4 * s) +
          //wandering, so a broad flank's gullies don't run as a comb
          gullies(
            W.seed + 301,
            x + 35 * fbm(W.seed + 303, x / 110, y / 110, 2),
            y + 35 * fbm(W.seed + 304, x / 110, y / 110, 2),
            gx,
            gy,
            {
              size: 260,
              amp: amp * 0.6,
              octaves: 3,
              gain: 0.5,
              slope: 1,
              norm: 0.7,
              round: 0.5,
              fade: Math.max(-1, Math.min(1, s * 3)),
            },
          )
        );
      },
      massif: (x, y, m, wet) =>
        //ranges on the belts' cores only: chains, not plateaus
        massif(W.seed, x, y, smoothstep(0.15, 0.6, m), M, AT) * (1 - 0.4 * wet),
    };

  //water routed over the land's broad shape, once (round 04): valleys and
  //rivers that branch like trees and run to the sea; the channels meander
  //off the grid's straight segments
  var DR = makeDrainage({
    size: 65536,
    cell: 64,
    mouth: 0.85,
    data: data && data.drain,
    height: (x, y) => routeHeight(W, O, x, y),
    jitter: (x, y) =>
      2.5 * fbm(W.seed + 221, x / 260, y / 260, 2) +
      1.2 * fbm(W.seed + 222, x / 110, y / 110, 2),
  });

  //valleyReach with the log of a whole flow (a cell's) kept: once a flow,
  //not once a cell a point
  var RF = new Float64Array(4096).fill(-1),
    RL = new Float64Array(4096),
    reach = (d, f) => {
      if ((f | 0) !== f) return valleyReach(O, d, f);

      var k = f & 4095;

      if (RF[k] !== f) {
        RF[k] = f;
        RL[k] = D.log2(1 + f / (O.riverFlow ?? 40));
      }

      return reachOf(d, RL[k]);
    };

  //the last point's kept: a height asks it twice on a cliffed coast
  var drainX = NaN,
    drainY = NaN,
    drained = null;

  O.drain = (x, y) => {
    if (x === drainX && y === drainY) return drained;

    var wx = x + 34 * fbm(W.seed + 223, x / 120, y / 120, 2),
      wy = y + 34 * fbm(W.seed + 224, x / 120, y / 120, 2),
      //reach 5 cells (320 tiles): past the widest valley's profile, so no
      //seam where the search window moves on
      a = DR.query(wx, wy, 40, 5, reach),
      b = DR.query(wx, wy, 6, 2),
      c = DR.query(wx, wy, 2, 1);

    drainX = x;
    drainY = y;
    drained = { dm: a.d, fm: a.flow, ds: b.d, dc: c.d };

    return drained;
  };

  //the nearest channel of `min` cells' flow, warped as O.drain's: the
  //streams' courses, the same for every chunk (round 05)
  //with a finer meander (10 tiles at ~40) so a stream never runs straight
  var channel = (x, y, min) =>
    DR.query(
      x +
        34 * fbm(W.seed + 223, x / 120, y / 120, 2) +
        10 * fbm(W.seed + 225, x / 40, y / 40, 2),
      y +
        34 * fbm(W.seed + 224, x / 120, y / 120, 2) +
        10 * fbm(W.seed + 226, x / 40, y / 40, 2),
      min,
      1,
    );

  //the ground's detail (round 04, the owner's notes): no lumps - the
  //steps' edges dithered, so contours run ragged instead of as clean
  //terraces (heightOf's quant); rock texture on the massifs only
  //DITHER=amp,tiles,amp2,tiles2 for comparing scales (dither-scales.png)
  var DI = (globalThis.process?.env.DITHER || "0.45,12,0.15,3")
    .split(",")
    .map(Number);

  O.dither = (x, y) =>
    DI[0] * fbm(W.seed + 311, x / DI[1], y / DI[1], 2) +
    DI[2] * fbm(W.seed + 313, x / DI[3], y / DI[3], 1);

  function grain(x, y, h) {
    if (h < 1) return h;

    var m = Math.max(0, Math.min(1, W.macro.sample(W.belt, x, y))),
      g =
        1.4 * smoothstep(0.05, 0.4, m) * fbm(W.seed + 301, x / 24, y / 24, 2) +
        1.6 * smoothstep(0.1, 0.5, m) * fbm(W.seed + 303, x / 6, y / 6, 2);

    return g ? Math.max(1, Math.round(h + g)) : h;
  }

  //fjords (round 04): where a massif meets the sea, its troughs drowned -
  //the floor under the sea for up to ~1,500 tiles inland, rising to the
  //valley at its head; the wall is the mountain itself cut, never built up:
  //the drop from its side at the floor's edge down to the water (gate 14)
  function fjord(x, y, h) {
    var m = W.macro.sample(W.belt, x, y);

    //only under real mountains: their sides high at the floor's edge
    if (m < 0.3 || h <= 0) return h;

    var inland = W.macro.sample(W.coast, x, y),
      L =
        900 +
        600 * smoothstep(-0.3, 0.3, fbm(W.seed + 321, x / 2000, y / 2000, 2));

    if (inland > L) return h;

    var tn = trough.get(x, y),
      e = M.trough * 2;

    //beyond the floor's edge: the mountain as it is
    if (tn >= e || h <= -4) return h;

    //the water's level: deep at the mouth; toward the head the floor comes
    //up to the valley's own
    var head = smoothstep(0.55 * L, L, inland),
      T = -4 + (h + 4) * head;

    //the side's profile by how high it stands (gate 15): a mountain's
    //side over 60 steps a sheer wall; a lower or plateau side eased into a
    //steep slope over up to half the floor's width - no slab on a plate
    var hi = smoothstep(25, 60, h - T),
      s1 = e * (0.97 - 0.5 * (1 - hi));

    if (tn > s1) return Math.round(T + (h - T) * smoothstep(s1, e, tn));

    return Math.round(Math.min(h, T));
  }

  //mesas (gate 14): caprock, not discs - an outline from warped noise at
  //~400 tiles, notched by the side streams' canyons, buttes left standing
  //off it; the top flat, one wall of 10-18 steps over a talus slope, a
  //second tier on the biggest - in dry country deep inland, off the massifs
  function mesas(x, y, h) {
    if (h <= 1) return h;

    var s0 = W.seed,
      m = W.macro.sample(W.belt, x, y),
      inland = W.macro.sample(W.coast, x, y),
      wet = smoothstep(5, 11, W.macro.sample(W.wet, x, y)),
      mr =
        smoothstep(-0.15, 0.05, fbm(s0 + 75, x / 9000, y / 9000, 2)) *
        smoothstep(600, 3100, inland) *
        (1 - wet) *
        (1 - smoothstep(4000, 6000, D.hypot(x - 32768, y - 32768))) *
        (1 - smoothstep(0.05, 0.2, m));

    if (mr <= 0.05) return h;

    //the caprock's edge function at a point: warped noise, minus the
    //side streams' canyons (warped at ~150 tiles, notched) and the main
    //rivers' valleys, so no edge runs ruler-straight and no mesa sits on a
    //river
    var edge = (px, py) => {
        var wx = px + 120 * fbm(s0 + 331, px / 250, py / 250, 2),
          wy = py + 120 * fbm(s0 + 332, px / 250, py / 250, 2),
          q = O.drain(
            px + 45 * fbm(s0 + 336, px / 150, py / 150, 2),
            py + 45 * fbm(s0 + 337, px / 150, py / 150, 2),
          );

        return (
          fbm(s0 + 333, wx / 400, wy / 400, 3) +
          0.25 * fbm(s0 + 334, wx / 120, wy / 120, 2) -
          (0.55 - 0.2 * mr) -
          0.4 * (1 - smoothstep(4, 14, q.ds)) -
          0.6 * (1 - smoothstep(12, 40, q.dm)) -
          0.18 * Math.abs(fbm(s0 + 338, px / 45, py / 45, 2))
        );
      },
      sv = edge(x, y);

    if (sv < -0.04) return h;

    //the caprock 3 tiles round: a top needs it on all four sides (no
    //spire or fin under ~6 tiles wide); the talus needs it within 5
    var near = -1,
      narrow = Infinity;

    for (var d = 0; d < 4; d++) {
      var dx = [1, -1, 0, 0][d],
        dy = [0, 0, 1, -1][d];

      near = Math.max(near, edge(x + 5 * dx, y + 5 * dy));
      if (sv >= 0) narrow = Math.min(narrow, edge(x + 3 * dx, y + 3 * dy));
    }

    var base = routeHeight(W, O, x, y),
      P = 16 + 12 * smoothstep(-0.3, 0.3, fbm(s0 + 335, x / 1500, y / 1500, 2)),
      top = Math.round(base + P + (sv > 0.12 ? 6 : 0));

    //the top flat; below the wall, talus down to the plain
    if (sv >= 0 && narrow >= 0) return Math.max(h, top);

    return Math.max(
      h,
      Math.round(
        base +
          0.35 * P * smoothstep(-0.04, 0, sv) * smoothstep(-0.02, 0.02, near),
      ),
    );
  }

  return {
    name: "A - round 02's world, round 03's massifs",
    replicates:
      "plates + stream power; ridges, troughs, gullies (erosion filter)",
    built: W.built,
    //the broad shape as plain arrays, for another thread's makeEarth
    data: () => ({ world: worldData(W), drain: DR.data }),
    height: (x, y) =>
      fjord(x, y, mesas(x, y, grain(x, y, heightOf(W, O, x, y)))),
    //rivers on the low ground's valleys, and down the massifs' troughs
    //(not over a mesa's caprock, which stands above the valley's floor)
    water: (x, y) =>
      (riverAt(W, O, x, y) ||
        (W.macro.sample(W.belt, x, y) > 0.25 &&
          troughRiver(W.seed, x, y, M))) &&
      !onMesa(x, y),
    channel,
    //where no stream runs: a mesa's caprock, above the courses
    dry: onMesa,
    probe: (x, y) => landforms(W, x, y),
    //the ground unrounded (no step, no dither, no grain): what water runs
    //down, its gullies included
    raw: (x, y) => {
      O.raw = true;
      var v = fjord(x, y, mesas(x, y, heightOf(W, O, x, y)));

      O.raw = false;
      return v;
    },
  };

  function onMesa(x, y) {
    var h = heightOf(W, O, x, y);

    return mesas(x, y, h) > h + 2;
  }
}
