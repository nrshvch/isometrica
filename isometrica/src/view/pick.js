/**
 * Picking, the same for every view: the view hands the ray under a screen
 * point (View#ray), this casts it over the world's ground - each tile its
 * own four corners (core/terrain tileCorners), walls to the higher tile -
 * with shared/tileray. See isometrica/docs/view.md (Picking).
 */
import { cast as castTiles, X, Y } from "shared/tileray";
import Terrain from "../core/terrain";
import { solidAt } from "../terragen/solid.js";

// how many tiles a ray crosses at most: a camera's whole view and more
var REACH = 4096,
  // under the world's ground, for a tile off its edge
  NOWHERE = -1e6;

var RAY = new Float64Array(6),
  HIT = new Float64Array(4),
  CORNERS = [0, 0, 0, 0],
  // a step of the heights, tiles
  STEP = 0.25,
  terrain = null;

function corners(x, y, out) {
  if (x < 0 || y < 0 || x > 0xffff || y > 0xffff) {
    out[0] = out[1] = out[2] = out[3] = NOWHERE;
    return;
  }

  terrain.mapCorners(Terrain.convertToIndex(x, y), CORNERS);
  out[0] = CORNERS[0];
  out[1] = CORNERS[1];
  out[2] = CORNERS[2];
  out[3] = CORNERS[3];
}

// how high the ground was met last, steps (castRay): in what was dug, one
// tile has more than one ground (view/level)
var met = 0,
  // how finely a ray is followed past what was dug, and how far, tiles
  FINE = 0.08,
  FAR = 400;

export function heightMet() {
  return met;
}

// the ground's top at x, y, tiles
function topAt(x, y) {
  var c = terrain.mapCorners(
      Terrain.convertToIndex(Math.floor(x), Math.floor(y)),
      CORNERS,
    ),
    u = x - Math.floor(x),
    v = y - Math.floor(y);

  return (
    ((c[0] * (1 - u) + c[1] * u) * (1 - v) + (c[2] * (1 - u) + c[3] * u) * v) *
    STEP
  );
}

// the ray followed through what was dug near it, from where it comes to it
// or, the world cut open at `cut` (tiles), to that: the tile it meets the
// ground on, its place into hit, or -1 where it comes near none
function castDug(ray, cut, t0, hit) {
  var dz = ray[5] * STEP,
    long = Math.sqrt(ray[3] * ray[3] + ray[4] * ray[4] + dz * dz),
    from = Infinity,
    till = 0,
    under = cut === null ? 0 : (cut - ray[2] * STEP) / dz;

  var strokes = terrain.dug.strokes.filter(function (s) {
    // the ball round the whole stroke, met by the ray
    var x = (s.ax + s.bx) / 2 - ray[0],
      y = (s.ay + s.by) / 2 - ray[1],
      z = (s.az + s.bz) / 2 - ray[2] * STEP,
      r = Math.hypot(s.bx - s.ax, s.by - s.ay, s.bz - s.az) / 2 + s.r + 1,
      m = (x * ray[3] + y * ray[4] + z * dz) / (long * long),
      off =
        Math.pow(x - m * ray[3], 2) +
        Math.pow(y - m * ray[4], 2) +
        Math.pow(z - m * dz, 2);

    if (off > r * r) return false;
    from = Math.min(from, m - Math.sqrt(r * r - off) / long);
    till = Math.max(till, m + Math.sqrt(r * r - off) / long);

    return true;
  });

  if (strokes.length === 0) {
    if (cut === null) return -1;
    from = under;
  }
  from = Math.max(from, under, 0);
  // the map's own ground is met before any of it
  if (cut === null && t0 < from) return -1;
  till = Math.min(Math.max(till, t0) + 2 / long, from + FAR / long);
  for (var t = from; t <= till; t += FINE / long) {
    var x = ray[0] + ray[3] * t,
      y = ray[1] + ray[4] * t,
      z = ray[2] * STEP + dz * t;

    if (x < 0 || y < 0 || x >= 0xffff || y >= 0xffff) continue;
    if (solidAt(strokes, topAt(x, y), x, y, z) <= 0) continue;
    hit[X] = x;
    hit[Y] = y;
    hit[2] = t;
    met = z / STEP;

    return Terrain.convertToIndex(Math.floor(x), Math.floor(y));
  }

  return -1;
}

/**
 * The tile a ray (ox, oy, oh, dx, dy, dh in the contract's units) meets
 * first over ground (core.terrain), or -1.
 *
 * @param [out] {Float64Array} x, y, t, face of the hit (shared/tileray)
 * @param [cut] {number|null} the world cut open at this height, tiles
 *        (View#cutAt)
 * @returns {number} a core/terrain tile index
 */
export function castRay(ray, ground, out, cut) {
  var hit = out || HIT,
    found,
    dug = -1;

  if (cut === undefined) cut = null;

  terrain = ground;
  try {
    found = castTiles(ray, corners, REACH, hit);
    if (found) met = ray[2] + ray[5] * hit[2];
    if (terrain.dug.strokes.length > 0 || cut !== null)
      dug = castDug(ray, cut, found ? hit[2] : 0, hit);
  } finally {
    terrain = null;
  }

  if (dug !== -1) return dug;

  return found ? Terrain.convertToIndex(hit[X], hit[Y]) : -1;
}

/**
 * The tile under screen point sx, sy of view (CSS pixels), or -1.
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
