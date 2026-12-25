import Terrain from "isometrica/core/terrain";
import { river } from "isometrica/view/water";

/**
 * The trial of digging: what a tap or a drag on the world does while one of
 * its tools is in hand (world/Underground.jsx), along strokes, by the
 * ground's own rules (isometrica core/terrain dig). dig: a pit where it
 * is tapped, a ditch where it is drawn, deeper each time over; heap: earth
 * put there instead; tunnel: from one tap to the next, straight through
 * whatever is between; river: a spring where it is tapped, and its bed dug
 * down to the sea.
 */
export var digging = { tool: null, r: 1.5, from: null };

// how far the next ball of a drawn stroke is from the last, of its radius
var APART = 0.6;

var last = null,
  // the ground as it was when the drawing began: what is drawn over is not
  // dug twice
  before = null;

// what is under the pixel, with the ball's middle a little into it (dig),
// or a little over the ground (a tunnel's floor lies on it)
function at(view, sx, sy, up) {
  var p = view.hit(sx, sy);

  if (p !== null) p[2] += up * digging.r;

  return p;
}

/** A tap: whether it was the tool's. */
export function tap(client, sx, sy) {
  var d = digging,
    terrain = client.core.terrain;

  if (d.tool === null) return false;

  var p = at(client.view, sx, sy, d.tool === "tunnel" ? 1 : 0);

  if (p === null) return true;
  if (d.tool === "river") river(terrain, p[0], p[1]);
  else if (d.tool !== "tunnel") terrain.dig(p, p, d.r, d.tool === "heap");
  else if (d.from === null) d.from = p;
  else {
    terrain.dig(d.from, p, d.r);
    d.from = null;
  }

  return true;
}

export function drawStart(client, sx, sy) {
  if (digging.tool !== "dig" && digging.tool !== "heap") return false;
  last = at(client.view, sx, sy, 0);
  before = Object.create(client.core.terrain);
  before.gridPoints = Object.assign({}, before.gridPoints);

  return true;
}

export function draw(client, sx, sy) {
  var d = digging,
    p;

  if (d.tool !== "dig" && d.tool !== "heap") return false;
  p = at(client.view, sx, sy, 0);
  if (p === null) return true;
  p[2] = asWas(client.core.terrain, p);
  if (last === null) last = p;
  if (Math.hypot(p[0] - last[0], p[1] - last[1]) < d.r * APART) return true;
  client.core.terrain.dig(last, p, d.r, d.tool === "heap");
  last = p;

  return true;
}

// how high the ground drawn over was at p, tiles; what is under it, or an
// old stroke's, as it is
function asWas(terrain, p) {
  var tile = Terrain.convertToIndex(Math.floor(p[0]), Math.floor(p[1])),
    now = mean(terrain.mapCorners(tile)),
    was = before === null ? now : mean(before.mapCorners(tile));

  return Math.abs(now - p[2]) < 1 ? p[2] + was - now : p[2];
}

function mean(c) {
  return (c[0] + c[1] + c[2] + c[3]) / 16;
}
