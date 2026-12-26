/**
 * Picking, the same for every view: the view hands the ray under a screen
 * point (View#ray), this casts it over the world's ground - each tile its
 * own four corners (core/terrain tileCorners), walls to the higher tile -
 * with shared/tileray. See isometrica/docs/view.md (Picking).
 */
import { cast as castTiles, X, Y } from "shared/tileray";
import Terrain from "../core/terrain";

// how many tiles a ray crosses at most: a camera's whole view and more
var REACH = 4096,
  // under the world's ground, for a tile off its edge
  NOWHERE = -1e6;

var RAY = new Float64Array(6),
  HIT = new Float64Array(4),
  CORNERS = [0, 0, 0, 0],
  // the ray from where the world is cut open
  UNDER = new Float64Array(6),
  // a step of the heights, tiles
  STEP = 0.25,
  terrain = null;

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

// the ground's top at x, y, steps
function topAt(x, y) {
  var i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j;

  corners(i, j, CORNERS);

  return (
    (CORNERS[0] * (1 - u) + CORNERS[1] * u) * (1 - v) +
    (CORNERS[2] * (1 - u) + CORNERS[3] * u) * v
  );
}

// the same, the world cut open at h steps: what is over it is not there, and
// rock cut through is met where it is cut
function castCut(ray, h, hit) {
  var t = (h - ray[2]) / ray[5];

  if (!(t > 0) || ray[5] >= 0) return castTiles(ray, corners, REACH, hit);
  UNDER.set(ray);
  for (var n = 0; n < 3; n++) UNDER[n] += t * ray[n + 3];
  if (topAt(UNDER[0], UNDER[1]) > h) {
    hit[X] = UNDER[0];
    hit[Y] = UNDER[1];
    hit[2] = t;

    return inWorld(UNDER[0], UNDER[1]);
  }
  if (!castTiles(UNDER, corners, REACH, hit)) return false;
  hit[2] += t;

  return true;
}

function inWorld(x, y) {
  return x >= 0 && y >= 0 && x < 0xffff && y < 0xffff;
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
    found;

  terrain = ground;
  try {
    found =
      cut === undefined || cut === null
        ? castTiles(ray, corners, REACH, hit)
        : castCut(ray, cut / STEP, hit);
  } finally {
    terrain = null;
  }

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
