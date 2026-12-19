/**
 * Round 08 - helpers that reshape the macro map after makeWorld (opt.post):
 * the mountain belts and the hill country as new fields, the land's height
 * (W.h) kept consistent with the belts' lift (beltLift 10 in the game).
 */
import { blur, fbm, smoothstep } from "../../../src/terragen/lib.js";

//the belts replaced by `belt` (a Float32Array per macro cell): the land's
//base lowered or raised by the lift that changed, and the hill country
//made again - its own fbm (or `hills`), times hillK, plus the belts' feet
export function reshape(W, belt, o = {}) {
  var { macro } = W,
    N = macro.n * macro.n,
    lift = o.lift ?? 10,
    i;

  for (i = 0; i < N; i++) {
    if (W.h[i] > 0)
      W.h[i] = Math.max(0.5, W.h[i] + (belt[i] - W.belt[i]) * lift);
    W.belt[i] = belt[i];
  }

  var foot = Float32Array.from(belt);

  blur(macro, foot, 8);
  for (i = 0; i < N; i++) {
    var [x, y] = macro.at(i),
      raw = o.hills
        ? o.hills(x, y, i)
        : smoothstep(-0.25, 0.3, fbm(W.seed + 21, x / 7000, y / 7000, 4));

    W.hills[i] = Math.min(1, raw * (o.hillK ?? 1) + (o.foot ?? 2.5) * foot[i]);
  }
}

//the plains' own detail, for every option: rolling downs a third as high
//(6 steps, the game's 20), knobs at 2 (5) - the low country stays plains;
//rivers reach 12 (the game's 40; 3-5 drew 20-tile slabs over 5-7% of land)
export var PLAINS = { downs: 6, knobs: 2, riverFlow: 12 };

//a belt worn down (gate 1): kept at this share, so its massif stands as
//low old ridges along the belt's axis (27-67 steps; the Urals), not a plain
export var WORN = 0.32;

//connected parts of a macro field over `min` (4-neighbours): a label per
//cell (-1 none) and each part's size and peak, largest first by `score`
export function parts(W, f, min) {
  var n = W.macro.n,
    N = n * n,
    lab = new Int32Array(N).fill(-1),
    out = [];

  for (var s = 0; s < N; s++) {
    if (f[s] <= min || lab[s] >= 0) continue;

    var q = [s],
      L = out.length,
      sum = 0;

    lab[s] = L;
    for (var k = 0; k < q.length; k++) {
      var c = q[k],
        x = c % n;

      sum += f[c];
      for (var nb of [c - 1, c + 1, c - n, c + n]) {
        if (nb < 0 || nb >= N || Math.abs((nb % n) - x) > 1) continue;
        if (f[nb] > min && lab[nb] < 0) {
          lab[nb] = L;
          q.push(nb);
        }
      }
    }
    out.push({ id: L, size: q.length, sum });
  }

  return { lab, parts: out };
}
