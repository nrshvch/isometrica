/**
 * A road tile on 3D, as 2D laid it (go3d step 09c): the generator's own
 * piece for the tile (shared/gen/roads boxesOf - plain or paved asphalt,
 * gravel, cobbles, dug, bed; joined to the neighbours it meets level, core
 * roadrules; a ramp running straight up its slope) laid on the road's own
 * surface (core/surface: flat or a ramp, so level across its width),
 * concrete under it where it stands over the ground. A piece's boxes are
 * flat layers: put on a grid of the tile's 32 units (shared/layers), the
 * rectangles that show, the kerbs' faces, and the paint a hair over them.
 * Textured by isobox's materials (detail.js).
 */
import { addQuad } from "shared/mesh";
import { grid, clear, lay, rects, walls } from "shared/layers";
import { boxesOf } from "isometrica/shared/gen/roads";
import Surface from "isometrica/core/surface";
import { cellOf } from "./models";
import { STEP } from "./ground";
import { linear as toLinear } from "./sky";

// units a tile, and a step of the ground (shared/gen/roads)
var TILE = 32,
  UP = 8,
  // how far over its surface a road lies, and paint over the road, tiles
  LIFT = 0.02,
  PAINT = 0.006,
  // a box this small and no higher than a skin is paint (a dash, a zebra's
  // stripe, an arrow's part), square units
  PAINT_AREA = 24,
  SKIN = 0.2;

function linear(v) {
  return Math.round(toLinear(v / 255) * 255);
}

// the concrete a road stands on (shared/gen/blocks CONCRETE)
var CONCRETE = [168, 166, 160].map(linear),
  SLAB = cellOf("concrete", 0),
  // the markings' paint (shared/gen/blocks STRIPE)
  STRIPE = [232, 232, 226].map(linear);

// a piece's layers by its sprite's name: tops (u0, v0, u1, v1 in tiles, up
// in tiles, r, g, b, cell - 9 each), paint (the same) and walls (u0, v0,
// u1, v1, low, high, r, g, b, side - 10 each)
var PIECES = new Map(),
  GRID = grid(TILE),
  RECTS = new Int16Array(5 * 512),
  WALLS = new Float32Array(8 * 512);

// the asphalt's edges across the tile (shared/gen/roads A0, A1)
var A0 = 6,
  A1 = 26;

function narrowed(b) {
  var x = b.x0 === A0 - 2 && b.x1 === A1 + 2,
    y = b.y0 === A0 - 2 && b.y1 === A1 + 2;

  if (!x && !y) return b;
  return Object.assign({}, b, {
    x0: b.x0 + (x ? 1 : 0),
    x1: b.x1 - (x ? 1 : 0),
    y0: b.y0 + (y ? 1 : 0),
    y1: b.y1 - (y ? 1 : 0),
  });
}

function pieceOf(name) {
  var made = PIECES.get(name);

  if (made !== undefined) return made;

  var boxes = boxesOf(name),
    ramp = /ramp/.test(name),
    styles = [],
    keys = new Map(),
    paint = [],
    tops = [],
    sides = [];

  clear(GRID);
  boxes.forEach(function (b) {
    // on a ramp a box is cut by the slope's plane, its top half a step over
    // the height it lies at (gen/roads patch)
    var z = b.z1 - (ramp ? UP / 2 : 0),
      rgb = [linear(b.color[0]), linear(b.color[1]), linear(b.color[2])],
      cell = b.finish && b.finish.material ? cellOf(b.finish.material, 0) : 0,
      area = (b.x1 - b.x0) * (b.y1 - b.y0);

    // a ramp's edge strip is two units wide in the generator (a pixel's
    // matter in 2D's pictures), one on the flat: one here, so they meet
    if (ramp) b = narrowed(b);
    if (z <= SKIN && area <= PAINT_AREA) {
      paint.push(
        b.x0 / TILE,
        b.y0 / TILE,
        b.x1 / TILE,
        b.y1 / TILE,
        PAINT,
        rgb[0],
        rgb[1],
        rgb[2],
        cell,
      );
      return;
    }
    var key = rgb.join() + "/" + cell,
      id = keys.get(key);

    if (id === undefined) {
      id = styles.length;
      keys.set(key, id);
      styles.push({ rgb: rgb, cell: cell });
    }
    // a skin lies on the road; a pavement stands a kerb over it
    lay(GRID, b.x0, b.y0, b.x1, b.y1, z <= SKIN ? 0 : z, id);
  });

  // the dashes up an asphalt ramp, as on the flat (2D stamped them on the
  // ramp's picture: gen/roads stamps)
  var up = /\/(plain|paved)\/ramp([1-4])$/.exec(name);

  if (up !== null)
    for (var d = 2; d < TILE; d += 8) {
      var alongY = up[2] === "1" || up[2] === "3";

      paint.push(
        (alongY ? 15 : d) / TILE,
        (alongY ? d : 15) / TILE,
        (alongY ? 16 : d + 4) / TILE,
        (alongY ? d + 4 : 16) / TILE,
        PAINT,
        STRIPE[0],
        STRIPE[1],
        STRIPE[2],
        0,
      );
    }

  // the tile's edges split by their own cells: neighbours' tops share
  // every vertex along a joined edge (no T-junctions)
  var n = rects(GRID, RECTS, true),
    i,
    s;

  for (i = 0; i < n; i++) {
    var o = i * 5,
      k = (RECTS[o + 1] * TILE + RECTS[o]) | 0;

    s = styles[RECTS[o + 4]];
    tops.push(
      RECTS[o] / TILE,
      RECTS[o + 1] / TILE,
      RECTS[o + 2] / TILE,
      RECTS[o + 3] / TILE,
      GRID.heights[k] / TILE,
      s.rgb[0],
      s.rgb[1],
      s.rgb[2],
      s.cell,
    );
  }
  n = walls(GRID, 0, WALLS);
  for (i = 0; i < n; i++) {
    var q = i * 8;

    s = styles[WALLS[q + 6]];
    sides.push(
      WALLS[q] / TILE,
      WALLS[q + 1] / TILE,
      WALLS[q + 2] / TILE,
      WALLS[q + 3] / TILE,
      WALLS[q + 4] / TILE,
      WALLS[q + 5] / TILE,
      s.rgb[0],
      s.rgb[1],
      s.rgb[2],
      WALLS[q + 7],
    );
  }
  made = {
    tops: Float32Array.from(tops),
    paint: Float32Array.from(paint),
    walls: Float32Array.from(sides),
  };
  PIECES.set(name, made);
  return made;
}

/**
 * What a road tile is drawn as, as 2D's Road.profile and kindOf said:
 * {name, open}. name: the generator's sprite, "gen/roads/<kind>/<joins>"
 * (joins: a 1 for each of -x, -y, +x, +y it meets) or ".../ramp<n>"; open:
 * a bit a side (1 << side) where the piece's pavement ends at the tile's
 * edge - no paved road met there; flush: a bit a side where the road
 * there stands as high along the shared edge or higher - no concrete wall
 * between them.
 *
 * @param surface {number[]} the road's (core/surface)
 * @param around {function(number): {surface, kind}|null} the road at side
 *        0..3 (-x, -y, +x, +y), its surface and kind, or null
 * @param kind {string} "plain", "paved", "gravel", "cobble",
 *        "cobble-paved", "dug" or "bed"
 * @param way {number} a one-way road's way, 0..3, or -1
 */
export function profile(surface, around, kind, way) {
  var ramp = Surface.shapeOf(surface),
    paved = kind === "paved" || kind === "cobble-paved",
    joins = "",
    open = 0,
    flush = 0,
    name = "gen/roads/" + kind + "/";

  for (var side = 0; side < 4; side++) {
    var next = around(side),
      meets = next !== null && Surface.meets(surface, side, next.surface);

    joins += ramp > 0 ? "" : meets ? "1" : "0";
    if (!(meets && (next.kind === "paved" || next.kind === "cobble-paved")))
      open |= 1 << side;
    if (
      next !== null &&
      next.surface[FACING[side][2]] >= surface[FACING[side][0]] &&
      next.surface[FACING[side][3]] >= surface[FACING[side][1]]
    )
      flush |= 1 << side;
  }
  if (ramp > 0) {
    // no arrow up a ramp: asphalt alone has a piece without dashes
    name +=
      (way >= 0 && (kind === "plain" || kind === "paved") ? "oneway/" : "") +
      "ramp" +
      ramp;
  } else {
    var alongX = joins[0] === "1" || joins[2] === "1",
      alongY = joins[1] === "1" || joins[3] === "1";

    // an arrow on a straight piece only, and none on one still being laid
    if (
      way >= 0 &&
      alongX !== alongY &&
      (way % 2 === 0) === alongX &&
      kind !== "dug" &&
      kind !== "bed"
    )
      name += "oneway" + way + "/";
    name += joins;
  }
  return { name: name, open: paved ? open : 0, flush: flush };
}

// a side's two corners of the tile, then the same two of the tile beyond
var FACING = [
  [0, 2, 1, 3],
  [0, 1, 2, 3],
  [1, 3, 0, 2],
  [2, 3, 0, 1],
];

// the surface's height at (u, v), tiles: flat or a ramp, so one plane
function heightAt(s, u, v) {
  return (
    (s[0] * (1 - u) * (1 - v) +
      s[1] * u * (1 - v) +
      s[2] * (1 - u) * v +
      s[3] * u * v) *
    STEP
  );
}

// a flat rectangle of the tile at x, y on surface s, `up` over it
function top(w, s, x, y, u0, v0, u1, v1, up, r, g, b, cell) {
  var v = w.v;

  // counter-clockwise seen from above (y up, v along +z)
  addQuad(
    w,
    x + u0,
    heightAt(s, u0, v0) + up,
    y + v0,
    x + u0,
    heightAt(s, u0, v1) + up,
    y + v1,
    x + u1,
    heightAt(s, u1, v1) + up,
    y + v1,
    x + u1,
    heightAt(s, u1, v0) + up,
    y + v0,
    r,
    g,
    b,
  );
  if (cell <= 0) return;

  // the texture repeats a tile: 16 tiles keep it in an Int16
  var tx = x % 16,
    ty = y % 16,
    d = w.details;

  d[v * 4] = d[v * 4 + 4] = Math.round((tx + u0) * 256);
  d[v * 4 + 8] = d[v * 4 + 12] = Math.round((tx + u1) * 256);
  d[v * 4 + 1] = d[v * 4 + 13] = Math.round((ty + v0) * 256);
  d[v * 4 + 5] = d[v * 4 + 9] = Math.round((ty + v1) * 256);
  for (var e = 0; e < 4; e++) {
    d[(v + e) * 4 + 2] = cell;
    d[(v + e) * 4 + 3] = 32;
  }
  w.detailed = true;
}

// the concrete under a road where it stands over the ground: a wall down
// each edge to the ground (a, b, c, d corners as core/surface), but where
// the road beyond stands as high (flush): a wall there would lie inside the
// concrete, edge to edge with the outer walls
var EDGES = [
  // corner indexes along the edge, and its side
  [0, 1, 1],
  [1, 3, 2],
  [3, 2, 3],
  [2, 0, 0],
];
var AT = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
];

function skirt(w, g, s, x, y, flush) {
  var e;

  for (e = 0; e < 4; e++) if (s[e] > g[e]) break;
  if (e === 4) return;
  // its top, the whole tile's, under the road on it (2D's foundation)
  top(
    w,
    s,
    x,
    y,
    0,
    0,
    1,
    1,
    LIFT / 2,
    CONCRETE[0],
    CONCRETE[1],
    CONCRETE[2],
    SLAB,
  );
  for (e = 0; e < 4; e++) {
    var i = EDGES[e][0],
      j = EDGES[e][1];

    if (s[i] <= g[i] && s[j] <= g[j]) continue;
    if (flush & (1 << EDGES[e][2])) continue;
    // from i to j, counter-clockwise seen from outside
    addQuad(
      w,
      x + AT[j][0],
      g[j] * STEP,
      y + AT[j][1],
      x + AT[i][0],
      g[i] * STEP,
      y + AT[i][1],
      x + AT[i][0],
      s[i] * STEP + LIFT / 2,
      y + AT[i][1],
      x + AT[j][0],
      s[j] * STEP + LIFT / 2,
      y + AT[j][1],
      CONCRETE[0],
      CONCRETE[1],
      CONCRETE[2],
    );
  }
}

/**
 * Road tile at x, y (its chunk's) into writer w at level k (0: all of it;
 * 1 and 2: no paint, no kerbs' faces): piece p (profile) on surface over
 * the ground's corners. How many triangles it took.
 */
export function road(w, k, ground, surface, x, y, p) {
  var piece = pieceOf(p.name),
    t0 = w.t,
    a = piece.tops,
    i;

  skirt(w, ground, surface, x, y, p.flush | 0);
  for (i = 0; i < a.length; i += 9)
    top(
      w,
      surface,
      x,
      y,
      a[i],
      a[i + 1],
      a[i + 2],
      a[i + 3],
      LIFT + a[i + 4],
      a[i + 5],
      a[i + 6],
      a[i + 7],
      a[i + 8],
    );
  if (k > 0) return (w.t - t0) / 3;

  a = piece.paint;
  for (i = 0; i < a.length; i += 9)
    top(
      w,
      surface,
      x,
      y,
      a[i],
      a[i + 1],
      a[i + 2],
      a[i + 3],
      LIFT + a[i + 4],
      a[i + 5],
      a[i + 6],
      a[i + 7],
      0,
    );
  a = piece.walls;
  for (i = 0; i < a.length; i += 10) {
    var side = a[i + 9];

    // at the tile's edge a pavement goes on into the next paved road's
    if (side >= 0 && !(p.open & (1 << side))) continue;

    var u0 = a[i],
      v0 = a[i + 1],
      u1 = a[i + 2],
      v1 = a[i + 3],
      h0 = heightAt(surface, u0, v0) + LIFT,
      h1 = heightAt(surface, u1, v1) + LIFT;

    // seen from the lower side (shared/layers walls: the higher cells at
    // (dv, -du) of the way from 0 to 1)
    addQuad(
      w,
      x + u0,
      h0 + a[i + 4],
      y + v0,
      x + u1,
      h1 + a[i + 4],
      y + v1,
      x + u1,
      h1 + a[i + 5],
      y + v1,
      x + u0,
      h0 + a[i + 5],
      y + v0,
      a[i + 6],
      a[i + 7],
      a[i + 8],
    );
  }
  return (w.t - t0) / 3;
}

/** A piece's layers, for tests: {tops, paint, walls} (see pieceOf). */
export { pieceOf };
