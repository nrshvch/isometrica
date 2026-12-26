/**
 * What makes a cliff more than a flat wall, by the one rule of the ground in
 * quarters (docs/view.md): two points of a surface side by side are four
 * steps apart at most, whichever way it faces.
 *
 * - lean: the ground goes up to a cliff at its foot and down from its brow,
 *   so many steps at most, in places (2: 26.6 degrees). A point asks its four
 *   neighbours, no more. From 3 a cliff low enough is gone, the way down it
 *   two tiles' even slope; over 4 the ground may be steeper than 45 degrees
 *   without breaking (core/terrain steepest).
 * - carved: a wall's points go into the rock, in places, and a cliff's
 *   corners are cut from foot to brow (view3d/solidmesh): out of noise, none
 *   of it in the map's heights.
 *
 * Both can be changed, to compare (view3d setCliffs).
 */
import { noise3 } from "shared/voxel";

export var cliffs = { lean: 2, carved: true };

//as one number, for the view's worker
export function cliffsCode() {
  return cliffs.lean * 2 + (cliffs.carved ? 1 : 0);
}

export function setCliffs(code) {
  cliffs.lean = code >> 1;
  cliffs.carved = (code & 1) > 0;
}

//in patches: nothing in a third of them, one step, two; leaning more, the
//most of it in most
function patch(seed, x, y) {
  var v = noise3(seed, x / 4.3, 0.5, y / 4.3),
    n = cliffs.lean;

  if (n > 2) return Math.round(n * Math.min(1, Math.max(0, (v + 0.3) / 0.45)));

  return Math.min(n, v < -0.12 ? 0 : v < 0.14 ? 1 : 2);
}

var FOOT = 907,
  BROW = 911,
  NONE = [0, 0, 0, 0];

/**
 * How far tile x, y's corners would come up a cliff from its foot, steps
 * (shape.js shapeTile); low its lowest: none by the sea.
 */
export function footOf(x, y, low) {
  if (cliffs.lean === 0 || low <= 0) return NONE;

  return [
    patch(FOOT, x, y),
    patch(FOOT, x + 1, y),
    patch(FOOT, x, y + 1),
    patch(FOOT, x + 1, y + 1),
  ];
}

/**
 * How far down the brow comes at grid point k of g (w a row), x, y in the
 * world: the ground beside it no steeper for it than it leans, and the
 * cliff, an edge of over `max` steps, still one - or, leaning over two, none
 * where that is enough: half of it, the tile under it the other half.
 */
export function browDrop(g, w, k, x, y, max) {
  var h = g[k],
    gap = Infinity,
    up = 0;

  for (var q = 0; q < 4; q++) {
    var n = g[k + (q === 0 ? -1 : q === 1 ? 1 : q === 2 ? -w : w)],
      d = h - n;

    if (d < -max || (d > max && n <= 0)) return 0;
    if (d > max) gap = Math.min(gap, d);
    else up = Math.max(up, -d);
  }
  if (gap === Infinity) return 0;

  var lean = cliffs.lean,
    most = Math.max(max, lean);

  if (lean > 2 && gap <= most + lean)
    return Math.max(0, Math.min(lean - up, Math.max(gap >> 1, gap - most)));

  return Math.max(0, Math.min(lean - up, gap - most - 1, patch(BROW, x, y)));
}

/**
 * How far into the rock a wall is carved at x, y, z, tiles: whole steps, 0 to
 * 3 - a quarter of a tile is left of a ridge a tile wide.
 */
export function carvedAt(seed, x, y, z) {
  var v = noise3(seed + 521, x / 2.7, z / 1.9, y / 2.7) * 1.7;

  return Math.round(Math.min(1, Math.max(0, v)) * 3);
}

/** How much is off a cliff's corner at grid point x, y, all its way up,
 * steps: two are the tile's half, the corner cut straight across. */
export function cornerAt(seed, x, y) {
  var v = noise3(seed + 523, x / 2.1, 0.5, y / 2.1);

  return v < -0.15 ? 0 : v < 0.05 ? 1 : 2;
}
