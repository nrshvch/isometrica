/**
 * A set of tiles' outline lying on the ground's relief, as numbers, the
 * same for every view (2D's client/tileoutline): rings along the tiles'
 * edges (shared/outline), a little inside their own area - so two areas
 * side by side show two lines - each stretch on the top of the tile it
 * runs along, down a cliff where two tiles' edges stand apart, and flat
 * on the water's surface (SEA) unless asked under it. A view makes its lines of them
 * (view3d/marks.js). See packages/isometrica/docs/view.md (Marks).
 */
import Terrain from "../core/terrain";
import { trace, inward } from "shared/outline";
import { heightAt } from "./relief";

var C = [0, 0, 0, 0],
  IN = [0, 0],
  EPS = 1e-6;

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** How high the view draws the sea over height 0, steps (view3d
 * chunkmesh SHORE_WATER): what lies on the water lies this high. */
export var SEA = 0.3;

/** The corners of tile as marks lie on them: the water's surface over the
 * sea's bed and the shore under it, unless underwater; with lots (a
 * function of a tile: how high the lot of what stands there is, steps, or
 * null), a lot's own top, level - the ground under a building levelled up
 * on its concrete is buried. Into out. */
export function cornersOf(terrain, tile, underwater, out, lots) {
  var lot = lots ? lots(tile) : null;

  if (lot !== null && lot !== undefined) {
    out[0] = out[1] = out[2] = out[3] = lot;
    return out;
  }
  // rock yet to be dug: where its floor would be (view/level)
  if (Terrain.isUnder(tile) && !terrain.hasCell(tile)) {
    out[0] = out[1] = out[2] = out[3] = Terrain.floorOf(tile) - 16;
    return out;
  }
  terrain.tileCorners(tile, out);
  if (!underwater) for (var i = 0; i < 4; i++) if (out[i] < SEA) out[i] = SEA;

  return out;
}

/** A tile's top's slope from its corners, steps a tile along x and y, into out. */
export function slopeOf(c, out) {
  out[0] = (c[1] - c[0] + c[3] - c[2]) / 2;
  out[1] = (c[2] - c[0] + c[3] - c[1]) / 2;

  return out;
}

/**
 * The rings round tiles (core/terrain indexes), `inset` tiles inside
 * their edges: [{points, slopes, n}] - points x, h, y (tiles, steps,
 * tiles) n of them, closed; slopes the ground's at each (steps a tile
 * along x and along y), for a line to lie on it.
 */
export function rings(terrain, tiles, inset, underwater, lots) {
  var n = tiles.length,
    xs = new Int32Array(n),
    ys = new Int32Array(n),
    out = [],
    S = [0, 0],
    // the cells among them, by their tiles
    under = new Map();

  for (var i = 0; i < n; i++) {
    if (Terrain.isUnder(tiles[i]))
      under.set(Terrain.tileOf(tiles[i]), tiles[i]);
    xs[i] = Terrain.extractX(tiles[i]);
    ys[i] = Terrain.extractY(tiles[i]);
  }

  var o = trace(xs, ys, n);

  for (var r = 0; r < o.rings; r++) {
    var a = o.start[r],
      b = o.start[r + 1],
      count = b - a,
      points = new Float32Array(count * 6),
      slopes = new Float32Array(count * 4),
      m = 0;

    for (var k = a; k < b; k++) {
      var prev = k === a ? b - 1 : k - 1,
        next = k + 1 === b ? a : k + 1,
        tx = o.tx[k],
        ty = o.ty[k];

      var tile = Terrain.convertToIndex(tx, ty);

      if (under.size > 0 && under.has(tile)) tile = under.get(tile);
      cornersOf(terrain, tile, underwater, C, lots);
      slopeOf(C, S);
      // the edge's two ends, each pulled in between its edges
      for (var e = 0; e < 2; e++) {
        var at = e === 0 ? k : next;

        if (e === 0) inward(o.way[prev], o.way[k], IN);
        else inward(o.way[k], o.way[next], IN);

        var px = o.x[at] + IN[0] * inset,
          py = o.y[at] + IN[1] * inset,
          h = heightAt(C, clamp01(px - tx), clamp01(py - ty));

        // a point the line is at already (the last edge's end) once
        if (
          m > 0 &&
          Math.abs(points[m * 3 - 3] - px) < EPS &&
          Math.abs(points[m * 3 - 2] - h) < EPS &&
          Math.abs(points[m * 3 - 1] - py) < EPS
        )
          continue;
        points[m * 3] = px;
        points[m * 3 + 1] = h;
        points[m * 3 + 2] = py;
        slopes[m * 2] = S[0];
        slopes[m * 2 + 1] = S[1];
        m++;
      }
    }
    // closed: the last point is not the first again
    if (
      m > 1 &&
      Math.abs(points[m * 3 - 3] - points[0]) < EPS &&
      Math.abs(points[m * 3 - 2] - points[1]) < EPS &&
      Math.abs(points[m * 3 - 1] - points[2]) < EPS
    )
      m--;
    out.push({
      points: points.subarray(0, m * 3),
      slopes: slopes.subarray(0, m * 2),
      n: m,
    });
  }

  return out;
}
