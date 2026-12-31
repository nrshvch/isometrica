/**
 * Picking, the same for every view: the view hands the ray under a screen
 * point (View#ray), this casts it over the world's ground - each tile its
 * own four corners (core/terrain tileCorners), walls to the higher tile, the
 * hollows under it - with shared/tileray. See packages/isometrica-view/docs/view.md
 * (Picking).
 */
import { cast, castFloors, X, Y, FACE, AIR, WALL } from "shared/tileray";
import Terrain from "isometrica/core/terrain";

// how many tiles a ray crosses at most: a camera's whole view and more
var REACH = 4096,
  // under the world's ground, for a tile off its edge
  NOWHERE = -1e6,
  // rock cut through, as the air over it
  ROCK = -1;

/** What castRay leaves in out[FACE] beside shared/tileray's: rock where the
 * world is cut open (View#cutAt), and nothing at all. */
export var CUT = 3,
  NOTHING = -1;

var RAY = new Float64Array(6),
  HIT = new Float64Array(7),
  CORNERS = [0, 0, 0, 0],
  terrain = null,
  cut = null;

function corners(x, y, out) {
  if (x < 0 || y < 0 || x > 0xffff || y > 0xffff) {
    out[0] = out[1] = out[2] = out[3] = NOWHERE;
    return;
  }

  terrain.tileCorners(Terrain.convertToIndex(x, y), CORNERS);
  out[0] = CORNERS[0];
  out[1] = CORNERS[1];
  out[2] = CORNERS[2];
  out[3] = CORNERS[3];
}

/**
 * Whether the rock over height cut.h at tile x, y is cut away, its corners
 * given: the one rule for what is drawn and what is picked (view3d/cutaway).
 */
export function isCutAway(cut, x, y, c) {
  return isRound(cut, x, y) && Math.min(c[0], c[1], c[2], c[3]) > cut.h;
}

// whether tile x, y is as near as the cut goes
function isRound(cut, x, y) {
  var dx = x + 0.5 - cut.x,
    dy = y + 0.5 - cut.y;

  return dx * dx + dy * dy < cut.r * cut.r;
}

// the air over a tile: over the ground, in each hollow - or, cut open, over
// the rock at the cut and in the hollow it goes through, open to the sky
function columns(x, y, out) {
  corners(x, y, CORNERS);

  var inWorld = CORNERS[0] !== NOWHERE,
    tile = inWorld ? Terrain.convertToIndex(x, y) : -1,
    list = inWorld ? terrain.hollows.under(tile) : [],
    away = cut !== null && inWorld && isCutAway(cut, x, y, CORNERS),
    opened = false;

  for (var i = 0; i < list.length; i++) {
    var o = list[i],
      high = Math.max(o.ceiling[0], o.ceiling[1], o.ceiling[2], o.ceiling[3]),
      low = Math.min(o.floor[0], o.floor[1], o.floor[2], o.floor[3]);

    if (away && low >= cut.h) continue;
    if (away && high > cut.h) opened = true;
    out.add(o.cell, o.floor, away && high > cut.h ? null : o.ceiling);
  }
  if (opened) return;
  // a slope through the cut is flat from there up
  if (cut !== null && inWorld && isRound(cut, x, y))
    for (i = 0; i < 4; i++) CORNERS[i] = Math.min(CORNERS[i], cut.h);
  out.add(away ? ROCK : tile, CORNERS, null);
}

/**
 * The cell (core/terrain) a ray (ox, oy, oh, dx, dy, dh in the contract's
 * units) meets first over ground (core.terrain), or -1: a wall of the open
 * ground is the higher tile's; one in a hollow, and a ceiling, the cell's it
 * is seen from; rock where the world is cut open is no cell's.
 *
 * @param [out] {Float64Array} x, y, t, face of the hit (shared/tileray; CUT,
 *        NOTHING); 7 long: side, height, and the cell before a wall as well
 * @param [open] {{x, y, r, h}|null} where the world is cut open (View#cutAt)
 */
export function castRay(ray, ground, out, open) {
  var hit = out || HIT,
    hollows = ground.hollows,
    many =
      hit.length > 4 || !!open || (hollows !== undefined && hollows.size() > 0),
    found;

  terrain = ground;
  cut = open || null;
  try {
    found = many
      ? castFloors(ray, columns, REACH, LONG)
      : cast(ray, corners, REACH, hit);
  } finally {
    terrain = cut = null;
  }
  if (many && found) for (var i = 0; i < hit.length; i++) hit[i] = LONG[i];
  if (!found) {
    hit[FACE] = NOTHING;
    return -1;
  }
  if (!many) return Terrain.convertToIndex(hit[X], hit[Y]);

  var air = LONG[AIR];

  if (LONG[FACE] === WALL)
    return air === ROCK || !Terrain.isUnder(air)
      ? Terrain.convertToIndex(LONG[X], LONG[Y])
      : air;
  if (air === ROCK) {
    hit[FACE] = CUT;
    return -1;
  }

  return air;
}

var LONG = new Float64Array(7);

/**
 * The cell under screen point sx, sy of view (CSS pixels), or -1.
 *
 * @param view {import("./contract").View}
 */
export function pick(view, ground, sx, sy, out) {
  return castRay(
    view.ray(sx, sy, RAY),
    ground,
    out,
    view.cutAt ? view.cutAt() : null,
  );
}
