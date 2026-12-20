/**
 * A road tile on 3D (go3d step 09, the one kind converted: asphalt): the
 * carriageway on the tile's own ground (its corners, split as shared/mesh
 * ground splits them, so ramps follow slopes), a kerbed pavement along each
 * side with no road beyond it and on the inner corners of junctions, and
 * the markings - a dashed centre line along a straight, to the middle on a
 * bend or a dead end, none in a junction. Textured by isobox's asphalt and
 * slabs (detail.js). Cobble and gravel keep a plain strip for now.
 */
import { addQuad, addTriangle } from "shared/mesh";
import { cellOf } from "./models";
import { STEP } from "./ground";

// how far over the ground the surface lies, how high a kerb stands, the
// markings over the surface - tiles; a pavement's width
var LIFT = 0.02,
  KERB = 0.035,
  PAINT = 0.008,
  WALK = 0.16,
  LINE = 0.035,
  DASH = 0.22;

function linear(c) {
  return c.map(function (v) {
    return Math.round(Math.pow(v / 255, 2.2) * 255);
  });
}

var ASPHALT = linear([84, 86, 92]),
  PAVEMENT = linear([182, 178, 168]),
  KERBSTONE = linear([150, 146, 138]),
  CONCRETE = linear([158, 154, 146]),
  MARK = linear([236, 232, 214]),
  OTHER = {
    cobble: linear([138, 128, 116]),
    gravel: linear([166, 154, 128]),
  },
  TAR = cellOf("asphalt", 0),
  SLABS = cellOf("slabs", 0);

// neighbours: bits of a road on -y, +x, +y, -x, then the corners -x-y,
// +x-y, +x+y, -x+y
export var N = 1,
  E = 2,
  S = 4,
  W = 8,
  NW = 16,
  NE = 32,
  SE = 64,
  SW = 128;

// the ground's height at (u, v) of a tile with corners c (a (0,0), b
// (1,0), c (0,1), d (1,1)), steps: split as shared/mesh ground splits it
function heightAt(c, u, v) {
  var a = c[0],
    b = c[1],
    cc = c[2],
    d = c[3];

  if (Math.abs(a - d) <= Math.abs(b - cc))
    return u >= v
      ? a + (b - a) * u + (d - b) * v
      : a + (cc - a) * v + (d - cc) * u;
  return u + v <= 1
    ? a + (b - a) * u + (cc - a) * v
    : d + (cc - d) * (1 - u) + (b - d) * (1 - v);
}

// polygon (u, v pairs) kept where a u + b v <= d
function cut(poly, a, b, d) {
  var out = [],
    m = poly.length / 2;

  for (var i = 0; i < m; i++) {
    var j = (i + 1) % m,
      pu = poly[i * 2],
      pv = poly[i * 2 + 1],
      qu = poly[j * 2],
      qv = poly[j * 2 + 1],
      dp = a * pu + b * pv - d,
      dq = a * qu + b * qv - d;

    if (dp <= 0) out.push(pu, pv);
    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
      var t = dp / (dp - dq);

      out.push(pu + (qu - pu) * t, pv + (qv - pv) * t);
    }
  }
  return out.length >= 6 ? out : [];
}

// a convex polygon of the tile (u, v pairs, counter-clockwise from above)
// as a fan on the ground's own plane there, `up` over it
function fan(w, c, x, y, poly, up, rgb, cell) {
  var m = poly.length / 2,
    tx = x % 16,
    ty = y % 16;

  for (var k = 1; k < m - 1; k++) {
    var v = w.v,
      ids = [0, k, k + 1];

    addTriangle(
      w,
      x + poly[0],
      heightAt(c, poly[0], poly[1]) * STEP + up,
      y + poly[1],
      x + poly[k * 2],
      heightAt(c, poly[k * 2], poly[k * 2 + 1]) * STEP + up,
      y + poly[k * 2 + 1],
      x + poly[k * 2 + 2],
      heightAt(c, poly[k * 2 + 2], poly[k * 2 + 3]) * STEP + up,
      y + poly[k * 2 + 3],
      rgb[0],
      rgb[1],
      rgb[2],
    );
    if (cell > 0) {
      // the texture repeats a tile: 16 tiles keep it in an Int16
      for (var e = 0; e < 3; e++) {
        var q = (v + e) * 4,
          n = ids[e] * 2;

        w.details[q] = Math.round((tx + poly[n]) * 256);
        w.details[q + 1] = Math.round((ty + poly[n + 1]) * 256);
        w.details[q + 2] = cell;
        w.details[q + 3] = 32;
      }
      w.detailed = true;
    }
  }
}

// a flat rect u0..u1, v0..v1 of the tile at x, y, `up` over its ground,
// coloured rgb, with detail cell (0 none): cut where the ground folds, so
// each piece lies on its own plane
function rect(w, c, x, y, u0, v0, u1, v1, up, rgb, cell) {
  // counter-clockwise seen from above (y up, v along +z)
  var poly = [u0, v0, u0, v1, u1, v1, u1, v0];

  if (c[0] + c[3] === c[1] + c[2]) fan(w, c, x, y, poly, up, rgb, cell);
  else if (Math.abs(c[0] - c[3]) <= Math.abs(c[1] - c[2])) {
    fan(w, c, x, y, cut(poly, -1, 1, 0), up, rgb, cell);
    fan(w, c, x, y, cut(poly, 1, -1, 0), up, rgb, cell);
  } else {
    fan(w, c, x, y, cut(poly, 1, 1, 1), up, rgb, cell);
    fan(w, c, x, y, cut(poly, -1, -1, -1), up, rgb, cell);
  }
}

// the concrete under a road's surface where it stands over the ground: a
// wall down each edge to the ground (a, b, c, d corners as core/surface)
var EDGES = [
  // corner indexes along the edge, its outward direction (x, z)
  [0, 1, 0, -1],
  [1, 3, 1, 0],
  [3, 2, 0, 1],
  [2, 0, -1, 0],
];
var AT = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
];

function skirt(w, g, s, x, y) {
  for (var e = 0; e < 4; e++) {
    var i = EDGES[e][0],
      j = EDGES[e][1];

    if (s[i] <= g[i] && s[j] <= g[j]) continue;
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
      s[i] * STEP + LIFT,
      y + AT[i][1],
      x + AT[j][0],
      s[j] * STEP + LIFT,
      y + AT[j][1],
      CONCRETE[0],
      CONCRETE[1],
      CONCRETE[2],
    );
  }
}

// a kerb's face along one edge of a pavement, from the road up to its top:
// the edge from (u0, v0) to (u1, v1), the road on its left looking down
function kerb(w, c, x, y, u0, v0, u1, v1) {
  var a0 = heightAt(c, u0, v0) * STEP,
    a1 = heightAt(c, u1, v1) * STEP;

  addQuad(
    w,
    x + u0,
    a0 + LIFT,
    y + v0,
    x + u1,
    a1 + LIFT,
    y + v1,
    x + u1,
    a1 + LIFT + KERB,
    y + v1,
    x + u0,
    a0 + LIFT + KERB,
    y + v0,
    KERBSTONE[0],
    KERBSTONE[1],
    KERBSTONE[2],
  );
}

/**
 * Road tile at x, y (its chunk's) on its own surface (core/surface: a
 * flat or a ramp on concrete; null: the ground's corners), its neighbours
 * (the bits above), laid in `material` (core roadrules), into writer w.
 */
export function road(w, ground, surface, x, y, near, material) {
  var c = surface || ground;

  if (surface) skirt(w, ground, surface, x, y);
  if (material !== "asphalt") {
    var rgb = OTHER[material] || OTHER.gravel;

    rect(w, c, x, y, 0, 0, 1, 1, LIFT, rgb, 0);
    return;
  }
  var n = near & N ? 0 : WALK,
    s = near & S ? 1 : 1 - WALK,
    e = near & E ? 1 : 1 - WALK,
    wv = near & W ? 0 : WALK;

  // the carriageway
  rect(w, c, x, y, wv, n, e, s, LIFT, ASPHALT, TAR);

  // pavements, kerbs facing the road
  var top = LIFT + KERB;

  if (!(near & N)) {
    rect(w, c, x, y, 0, 0, 1, WALK, top, PAVEMENT, SLABS);
    kerb(w, c, x, y, wv, WALK, e, WALK);
  }
  if (!(near & S)) {
    rect(w, c, x, y, 0, 1 - WALK, 1, 1, top, PAVEMENT, SLABS);
    kerb(w, c, x, y, e, 1 - WALK, wv, 1 - WALK);
  }
  if (!(near & W)) {
    rect(w, c, x, y, 0, n, WALK, s, top, PAVEMENT, SLABS);
    kerb(w, c, x, y, WALK, s, WALK, n);
  }
  if (!(near & E)) {
    rect(w, c, x, y, 1 - WALK, n, 1, s, top, PAVEMENT, SLABS);
    kerb(w, c, x, y, 1 - WALK, n, 1 - WALK, s);
  }
  // the inner corners of a junction or a bend
  if (near & N && near & W && !(near & NW))
    rect(w, c, x, y, 0, 0, WALK, WALK, top, PAVEMENT, SLABS);
  if (near & N && near & E && !(near & NE))
    rect(w, c, x, y, 1 - WALK, 0, 1, WALK, top, PAVEMENT, SLABS);
  if (near & S && near & E && !(near & SE))
    rect(w, c, x, y, 1 - WALK, 1 - WALK, 1, 1, top, PAVEMENT, SLABS);
  if (near & S && near & W && !(near & SW))
    rect(w, c, x, y, 0, 1 - WALK, WALK, 1, top, PAVEMENT, SLABS);

  // the markings: none where three or four ways meet
  var ways =
      (near & N ? 1 : 0) +
      (near & S ? 1 : 0) +
      (near & E ? 1 : 0) +
      (near & W ? 1 : 0),
    up = LIFT + PAINT,
    h = LINE / 2;

  if (ways >= 3) return;
  if (ways === 2 && near & N && near & S) {
    for (var k = 0; k < 2; k++)
      rect(
        w,
        c,
        x,
        y,
        0.5 - h,
        k * 0.5 + 0.14,
        0.5 + h,
        k * 0.5 + 0.14 + DASH,
        up,
        MARK,
        0,
      );
    return;
  }
  if (ways === 2 && near & E && near & W) {
    for (k = 0; k < 2; k++)
      rect(
        w,
        c,
        x,
        y,
        k * 0.5 + 0.14,
        0.5 - h,
        k * 0.5 + 0.14 + DASH,
        0.5 + h,
        up,
        MARK,
        0,
      );
    return;
  }
  // a bend or a dead end: from each way in to the middle
  if (near & N) rect(w, c, x, y, 0.5 - h, 0.1, 0.5 + h, 0.5 - h, up, MARK, 0);
  if (near & S) rect(w, c, x, y, 0.5 - h, 0.5 + h, 0.5 + h, 0.9, up, MARK, 0);
  if (near & W) rect(w, c, x, y, 0.1, 0.5 - h, 0.5 - h, 0.5 + h, up, MARK, 0);
  if (near & E) rect(w, c, x, y, 0.5 + h, 0.5 - h, 0.9, 0.5 + h, up, MARK, 0);
  if (ways === 2)
    rect(w, c, x, y, 0.5 - h, 0.5 - h, 0.5 + h, 0.5 + h, up, MARK, 0);
}
