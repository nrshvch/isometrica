/**
 * What makes a cliff more than a flat wall, by the one rule of the ground in
 * quarters (docs/view.md): two points of a surface side by side are four
 * steps apart at most, whichever way it faces.
 *
 * - lean: at the top of a steep step the ground comes down, and at its foot
 *   up, a step or two (14, 26.6 degrees), in places: a low one is a slope
 *   then, a high one still a wall. In the map's heights (terragen/ground).
 * - carved: a wall's points go into the rock, in places, and a cliff's
 *   corners are cut from foot to brow (view3d/solidmesh): out of noise, none
 *   of it in the map's heights.
 */
import { noise3 } from "shared/voxel";

//in patches: nothing in a third of them, one step, two
function patch(seed, x, y) {
  var v = noise3(seed, x / 4.3, 0.5, y / 4.3);

  return v < -0.12 ? 0 : v < 0.14 ? 1 : 2;
}

/**
 * The patch at a grid point where a high wall has its brow, or its foot: how
 * much the ground comes down or up there, steps - for a wall made by hand
 * (core/scree). raw: the noise it is of, to tell two alike apart.
 */
export function patchAt(brow, x, y, raw) {
  var seed = brow ? BROW : FOOT;

  return raw ? noise3(seed, x / 4.3, 0.5, y / 4.3) : patch(seed, x, y);
}

var FOOT = 907,
  BROW = 911,
  BOTH = 919,
  //a step no higher is a slope once leaned
  LOW = 6,
  //a step of the ground this high has a top and a foot, steps
  EDGE = 3,
  //what a point is: of level ground, a step's top, its foot (both: a steep
  //side's)
  LEVEL = 0,
  TOP = 1,
  UNDER = 2;

function kindOf(g, w, k) {
  var kind = LEVEL;

  for (var q = 0; q < 4; q++) {
    var d = g[k] - g[k + (q === 0 ? -1 : q === 1 ? 1 : q === 2 ? -w : w)];

    if (d >= EDGE) kind |= TOP;
    else if (d <= -EDGE) kind |= UNDER;
  }

  return kind;
}

/**
 * How far the ground goes up (or, under 0, down) for the step it is the foot
 * (or the top) of, at grid point k of g (w a row, two more points all round);
 * x, y in the world. Two steps at most, none beside it steeper for it than
 * two, and only with level ground straight behind: a ledge or a ridge a tile
 * wide stays as high as it was.
 */
export function leanAt(g, w, k, x, y) {
  var kind = kindOf(g, w, k);

  if (kind !== TOP && kind !== UNDER) return 0;

  //the foot seen as a top, upside down
  var way = kind === TOP ? 1 : -1,
    //the sea is as high as its level
    h = kind === TOP ? g[k] : -g[k],
    gap = Infinity,
    up = 0,
    behind = 0,
    q;

  if (kind === UNDER && g[k] <= 0) return 0;
  for (q = 0; q < 4; q++) {
    var to = q === 0 ? -1 : q === 1 ? 1 : q === 2 ? -w : w,
      d = h - way * g[k + to];

    if (d >= EDGE) {
      gap = Math.min(gap, kind === TOP ? h - Math.max(0, g[k + to]) : d);
      behind -= to;
    } else {
      up = Math.max(up, -d);
      if (kindOf(g, w, k + to) === (kind === TOP ? UNDER : TOP)) return 0;
    }
  }
  if (behind === 0 || kindOf(g, w, k + behind) !== LEVEL) return 0;

  //the way down as even as it goes: 3 steps are 2 and 1, 4 are 2 and 2, 5
  //are 2, 2 and 1, 6 are 2, 2 and 2
  var most = kind === TOP ? Math.min(2, gap - 2) : Math.min(2, gap - 4),
    some = patch(gap <= LOW ? BOTH : kind === TOP ? BROW : FOOT, x, y);

  //a low step's both ends together and all the way, or not at all: even
  if (gap <= LOW && some > 0) some = 2;

  return -way * Math.max(0, Math.min(2 - up, most, some));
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
