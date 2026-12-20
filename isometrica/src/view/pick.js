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

/**
 * The tile a ray (ox, oy, oh, dx, dy, dh in the contract's units) meets
 * first over ground (core.terrain), or -1.
 *
 * @param [out] {Float64Array} x, y, t, face of the hit (shared/tileray)
 * @returns {number} a core/terrain tile index
 */
export function castRay(ray, ground, out) {
  var hit = out || HIT,
    found;

  terrain = ground;
  try {
    found = castTiles(ray, corners, REACH, hit);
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
  return castRay(view.ray(sx, sy, RAY), ground, out);
}
