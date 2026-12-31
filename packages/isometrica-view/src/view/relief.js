/**
 * Marks lying on the ground's relief, as numbers, the same for every view:
 * a tile's top as the ground is drawn (two triangles, split as
 * shared/mesh splits it), a flat shape draped over it - a tile's tint, the
 * band along one of its sides, a handle's arrow or square (2D's
 * components/tilehiliterenderer) - and the sides of a road's planned
 * surface standing over the ground. A view makes its meshes of them
 * (view3d/marks.js). See packages/isometrica-view/docs/view.md (Marks).
 */

/** A whole tile, as a shape: u, v pairs (0..1 across the tile), convex. */
export var TILE = [0, 0, 1, 0, 1, 1, 0, 1];

// a handle's arrow: how far out from the tile's middle its tip reaches, how
// far back its base sits, how wide the base is either side, tiles; and a
// square's half width - 2D's (components/tilehiliterenderer)
var ARROW_TIP = 0.11,
  ARROW_BASE = 0.11,
  ARROW_HALF = 0.22,
  SQUARE_HALF = 0.11,
  // a corner's dot: its radius, and into how many sides it is cut
  DOT = 0.13,
  BALL_RINGS = 10,
  DOT_SIDES = 20;

/** The radius of the ball a selection is pulled by, tiles. */
export var BALL = 0.2;

// whether corners (a, b, c, d: x, y; x+1, y; x, y+1; x+1, y+1) split on
// the diagonal b-c (shared/mesh shares): one plane, or a and d further apart
function splitBC(c) {
  return (
    c[0] + c[3] === c[1] + c[2] || Math.abs(c[0] - c[3]) > Math.abs(c[1] - c[2])
  );
}

/** The tile's top at u, v (0..1 from its corner x, y), in corners' unit. */
export function heightAt(c, u, v) {
  if (splitBC(c))
    return u + v <= 1
      ? c[0] + (c[1] - c[0]) * u + (c[2] - c[0]) * v
      : c[3] + (c[2] - c[3]) * (1 - u) + (c[1] - c[3]) * (1 - v);

  return u >= v
    ? c[0] + (c[1] - c[0]) * u + (c[3] - c[1]) * v
    : c[0] + (c[2] - c[0]) * v + (c[3] - c[2]) * u;
}

var SIDE_A = [],
  SIDE_B = [];

// the part of convex shape (u, v pairs) where s(u, v) >= 0 (keep 1) or
// <= 0 (keep -1), s the split's line, into out
function clip(shape, bc, keep, out) {
  var n = shape.length / 2;

  out.length = 0;
  for (var i = 0; i < n; i++) {
    var u0 = shape[i * 2],
      v0 = shape[i * 2 + 1],
      u1 = shape[((i + 1) % n) * 2],
      v1 = shape[((i + 1) % n) * 2 + 1],
      s0 = (bc ? 1 - u0 - v0 : u0 - v0) * keep,
      s1 = (bc ? 1 - u1 - v1 : u1 - v1) * keep;

    if (s0 >= 0) out.push(u0, v0);
    if ((s0 > 0 && s1 < 0) || (s0 < 0 && s1 > 0)) {
      var t = s0 / (s0 - s1);

      out.push(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t);
    }
  }

  return out;
}

/**
 * shape (u, v pairs, convex, within the tile) draped over the tile's top:
 * cut along the top's split, each part triangles whose every corner lies
 * on the ground - pushed into out as x, h, y (x, y the tile's corner added;
 * h in corners' unit, lift added). How many triangles.
 */
export function drape(c, shape, x, y, lift, out) {
  var bc = splitBC(c),
    count = 0;

  for (var side = 1; side >= -1; side -= 2) {
    var part = clip(shape, bc, side, side > 0 ? SIDE_A : SIDE_B),
      n = part.length / 2;

    for (var k = 1; k < n - 1; k++) {
      var ids = [0, k, k + 1],
        area =
          (part[k * 2] - part[0]) * (part[k * 2 + 3] - part[1]) -
          (part[k * 2 + 2] - part[0]) * (part[k * 2 + 1] - part[1]);

      if (Math.abs(area) < 1e-9) continue;
      for (var m = 0; m < 3; m++) {
        var u = part[ids[m] * 2],
          v = part[ids[m] * 2 + 1];

        out.push(x + u, heightAt(c, u, v) + lift, y + v);
      }
      count++;
    }
  }

  return count;
}

/**
 * The band `width` of a tile wide along the tile's side (0: v = 0, towards
 * -y; 1: u = 1, +x; 2: v = 1, +y; 3: u = 0, -x), inside it, as a shape.
 */
export function band(side, width) {
  var w = width;

  return side === 0
    ? [0, 0, 1, 0, 1, w, 0, w]
    : side === 1
      ? [1 - w, 0, 1, 0, 1, 1, 1 - w, 1]
      : side === 2
        ? [0, 1 - w, 1, 1 - w, 1, 1, 0, 1]
        : [0, 0, w, 0, w, 1, 0, 1];
}

/** A corner's handle at x, y, h: a flat dot, triangles (x, h, y) onto out. */
export function dot(x, y, h, out) {
  for (var k = 0; k < DOT_SIDES; k++) {
    var a = (k / DOT_SIDES) * Math.PI * 2,
      b = ((k + 1) / DOT_SIDES) * Math.PI * 2;

    out.push(x, h, y);
    out.push(x + Math.cos(b) * DOT, h, y + Math.sin(b) * DOT);
    out.push(x + Math.cos(a) * DOT, h, y + Math.sin(a) * DOT);
  }
}

/**
 * A ball at x, y, h (h in steps, `step` tiles each), BALL wide: triangles
 * (x, h, y) onto out.
 */
export function ball(x, y, h, step, out) {
  function at(i, j) {
    var a = (i / DOT_SIDES) * Math.PI * 2,
      b = (j / BALL_RINGS) * Math.PI;

    out.push(
      x + Math.cos(a) * Math.sin(b) * BALL,
      h + (Math.cos(b) * BALL) / step,
      y + Math.sin(a) * Math.sin(b) * BALL,
    );
  }

  for (var j = 0; j < BALL_RINGS; j++)
    for (var i = 0; i < DOT_SIDES; i++) {
      at(i, j);
      at(i + 1, j);
      at(i + 1, j + 1);
      at(i, j);
      at(i + 1, j + 1);
      at(i, j + 1);
    }
}

/** A handle's arrow in the tile's middle pointing dx, dy, as a shape. */
export function arrow(dx, dy) {
  var l = Math.sqrt(dx * dx + dy * dy) || 1;

  dx /= l;
  dy /= l;

  return [
    0.5 + dx * ARROW_TIP,
    0.5 + dy * ARROW_TIP,
    0.5 - dx * ARROW_BASE - dy * ARROW_HALF,
    0.5 - dy * ARROW_BASE + dx * ARROW_HALF,
    0.5 - dx * ARROW_BASE + dy * ARROW_HALF,
    0.5 - dy * ARROW_BASE - dx * ARROW_HALF,
  ];
}

/** A handle's square in the tile's middle (it pulls more than one way). */
export function square() {
  var h = SQUARE_HALF;

  return [
    0.5 - h,
    0.5 - h,
    0.5 + h,
    0.5 - h,
    0.5 + h,
    0.5 + h,
    0.5 - h,
    0.5 + h,
  ];
}

// a tile's sides as its corners' indexes and where they are (u, v)
var SIDES = [
  [0, 1],
  [1, 3],
  [3, 2],
  [2, 0],
];
var AT = [0, 0, 1, 0, 0, 1, 1, 1];

/**
 * The sides of a surface (a road's planned one: corners' heights) where
 * it stands over the ground (the tile's corners): a wall down each side
 * from the surface's edge to the ground's, triangles pushed into out as
 * x, h, y. How many triangles; none where the surface lies on the ground.
 */
export function walls(ground, surface, x, y, lift, out) {
  var count = 0;

  for (var s = 0; s < 4; s++) {
    var i = SIDES[s][0],
      j = SIDES[s][1],
      ti = surface[i],
      tj = surface[j],
      gi = Math.min(ground[i], ti),
      gj = Math.min(ground[j], tj);

    if (ti - gi <= 0 && tj - gj <= 0) continue;

    var xi = x + AT[i * 2],
      yi = y + AT[i * 2 + 1],
      xj = x + AT[j * 2],
      yj = y + AT[j * 2 + 1];

    out.push(xi, ti + lift, yi, xj, tj + lift, yj, xi, gi + lift, yi);
    out.push(xj, tj + lift, yj, xj, gj + lift, yj, xi, gi + lift, yi);
    count += 2;
  }

  return count;
}
