/**
 * The relief's shadow as numbers (go3d 10c; docs/view.md, The relief's
 * shadow): over a rectangle of the world's tiles and a light, how high
 * the shadow thrown by the ground towards the light stands over each
 * tile's middle (shared/sunshade), written into the bytes of a texture a
 * texel a tile that comes round every SIZE tiles - so a place in the
 * world finds its texel with no origin, and a field is good for wherever
 * it was worked out. No three, no DOM: the worker fills it
 * (world.worker.js), the page shows it (shade.js), the shaders read it
 * (sky.js skyRelieved).
 */
import { sweep } from "shared/sunshade";

// texels a side (a tile each, its middle the texel's); a height's unit in
// the bytes, a tile over UNIT; how far under 0 a height can be
export var SIZE = 1024,
  UNIT = 256,
  BASE = 64,
  // how far towards the light the ground is looked at for what shades the
  // view, tiles: a shadow longer than that is cut (the sun as low as that
  // has little light left: 22 tiles of mountain throw 128 at 0.17 up)
  LONG = 128,
  // the least the light stands up for it (level, a shadow has no end)
  LOW = 0.03,
  // the shader's edges, tiles: in shade from this far under the shadow's
  // top to that - the ground, and what stands on it (its foot stands
  // where the ground's corners put it, not where the field read between
  // tiles does: a little more room)
  ON_GROUND = [0.02, 0.4],
  ON_THINGS = [0.1, 0.6],
  // a tile whose top stands higher over a place than ground can rise that
  // far (SLOPE tiles a tile along x and along y: core/terrain MAX_SLOPE
  // steps; and ROOM more) is a cliff's top over it: its texel says how
  // the plateau is shaded, not the air the place is in, and is left out
  // of what the place reads - softly, over SOFT tiles more
  SLOPE = 1,
  ROOM = 0.35,
  SOFT = 0.5,
  // a cliff's wall is carved into its tile (packages/ground carve), to its middle
  // and past it: there every top round a place may be a cliff over it. The
  // place is read further on along its own light then, AWAY tiles at a time,
  // OUT times at the most: in shade there, in shade here
  AWAY = 0.5,
  OUT = 4,
  // beside a cliff the field is too coarse (a tile's one ray, from its
  // middle): there a point looks towards the light itself, STEPS steps
  // of STRIDE tiles over the tiles' tops, for a cliff in the light's way
  // - a fold of the cliff shading the wall beside it to the tile's part.
  // Only a point with a tile's top CLIFF or more over it close by
  STEPS = 8,
  STRIDE = 0.3,
  CLIFF = 1.5,
  // (from this far off the point along x and z, on the light's side: a
  // wall stands on the line between two tiles)
  OFF = 0.02,
  // a top this much over the one a step before is a wall crossed (more
  // than ground rises from a tile to the next, cornerwise); from then on
  // a top over the light's ray by NEAR[0] to NEAR[1] is in its way
  JUMP = 1.25,
  NEAR = [0.02, 0.15];

var shadow = new Float32Array(0),
  thrown = new Float32Array(0);

/**
 * The field of light dir ([x, up, z], the way to it) over tops (tiles
 * high, w * h of them row by row: how high each tile's top stands at its
 * middle, tiles x0.., z0.., the sea's bed as the sea's level), into bytes
 * (SIZE * SIZE * 4, all of it written: nothing outside the rectangle).
 * A texel: how high the shadow thrown at the tile's middle by the tiles
 * towards the light stands (red and green, high byte first, UNIT a tile,
 * BASE tiles added) - not the tile's own top: lit, it stands under it -
 * and the tile's top itself (blue and alpha, the same). So the shadow is
 * a sheet through the air, the same to a cliff's top, its wall and its
 * foot; where it breaks - over a plateau just under its top, in the air
 * before the cliff low - the reader leaves out the tiles whose top is a
 * cliff over the place (fieldOver; reading straight across drew wedges
 * on walls and teeth on the water).
 */
export function fieldInto(bytes, tops, x0, z0, w, h, dir) {
  var flat = Math.hypot(dir[0], dir[2]),
    n = w * h;

  bytes.fill(0);
  if (flat < 1e-6 || w > SIZE || h > SIZE) return bytes;
  if (shadow.length < n) {
    shadow = new Float32Array(n);
    thrown = new Float32Array(n);
  }
  // (tiles further apart in height than ground slopes: a cliff between
  // them, a step - a slope there would throw a share of the cliff's
  // height at the ground beside it)
  sweep(
    tops,
    w,
    h,
    dir[0],
    dir[2],
    Math.max(dir[1], LOW) / flat,
    shadow,
    thrown,
    SLOPE + ROOM,
  );
  for (var j = 0; j < h; j++) {
    var row = ((z0 + j) & (SIZE - 1)) * SIZE;

    for (var i = 0; i < w; i++) {
      var o = (row + ((x0 + i) & (SIZE - 1))) * 4,
        t = Math.max(
          0,
          Math.min(65535, Math.round((thrown[j * w + i] + BASE) * UNIT)),
        );

      bytes[o] = t >> 8;
      bytes[o + 1] = t & 255;
      t = Math.max(
        0,
        Math.min(65535, Math.round((tops[j * w + i] + BASE) * UNIT)),
      );
      bytes[o + 2] = t >> 8;
      bytes[o + 3] = t & 255;
    }
  }

  return bytes;
}

/** How high the shadow stands over tile x, z's middle in a field, tiles. */
export function fieldAt(bytes, x, z) {
  var o = ((z & (SIZE - 1)) * SIZE + (x & (SIZE - 1))) * 4;

  return (bytes[o] * 256 + bytes[o + 1]) / UNIT - BASE;
}

/**
 * A field read as the shaders read it (sky.js skyRelieved, the same sum):
 * how high the shadow stands over the place x, z (tiles, any) for a point
 * y high there - between the four tiles' middles round it, but for those
 * whose top is a cliff over the point. With all four so (a wall carved into
 * its tile) and a light (dir: [x, up, z]): from the first place further on
 * along it that has one which is not.
 */
export function fieldOver(bytes, x, y, z, dir) {
  var s = sheet(bytes, x, y, z),
    flat = dir ? Math.hypot(dir[0], dir[2]) : 0;

  if (s[1] > 0.001) return s[0] / s[1];
  if (flat < 1e-6) return s[2];

  var rise = Math.max(dir[1], LOW) / flat;

  for (var k = 1; k <= OUT; k++) {
    var d = k * AWAY,
      on = sheet(
        bytes,
        x + (dir[0] / flat) * d,
        y + rise * d,
        z + (dir[2] / flat) * d,
      );

    if (on[1] > 0.001) return on[0] / on[1] - rise * d;
  }

  return s[2];
}

// the four tiles round a place: the shares' sum times the shadow's height,
// their sum, and the height as it is without leaving any out
function sheet(bytes, x, y, z) {
  var fx = x - 0.5,
    fz = z - 0.5,
    ix = Math.floor(fx),
    iz = Math.floor(fz),
    sum = 0,
    all = 0,
    plain = 0;

  fx -= ix;
  fz -= iz;
  for (var k = 0; k < 4; k++) {
    var dx = k & 1 ? 1 - fx : fx,
      dz = k & 2 ? 1 - fz : fz,
      o =
        (((iz + (k >> 1)) & (SIZE - 1)) * SIZE +
          ((ix + (k & 1)) & (SIZE - 1))) *
        4,
      t = (bytes[o] * 256 + bytes[o + 1]) / UNIT - BASE,
      top = (bytes[o + 2] * 256 + bytes[o + 3]) / UNIT - BASE,
      w = (1 - dx) * (1 - dz),
      e = (top - y - SLOPE * (dx + dz) - ROOM) / SOFT;

    e = Math.max(0, Math.min(1, e));
    plain += w * t;
    w *= 1 - e * e * (3 - 2 * e);
    sum += w * t;
    all += w;
  }

  return [sum, all, plain];
}

/**
 * How much a cliff close by towards the light (dir: [x, up, z]) shades
 * the point x, y, z, 0..1: the tiles' tops stepped over from the point's
 * own, and once a wall is crossed (a top JUMP over the one before) every
 * top that stands over the light's ray. The shader's own march (sky.js
 * skyRelieved).
 */
export function fieldNear(bytes, x, y, z, dir) {
  var flat = Math.hypot(dir[0], dir[2]),
    most = 0,
    walled = false;

  if (flat < 1e-6) return 0;

  var sx = dir[0] / flat,
    sz = dir[2] / flat,
    rise = Math.max(dir[1], LOW) / flat,
    fx = x + Math.sign(sx) * OFF,
    fz = z + Math.sign(sz) * OFF,
    before = 0;

  for (var k = 0; k <= STEPS; k++) {
    var d = k === 0 ? 0 : (k - 0.5) * STRIDE,
      o =
        ((Math.floor(fz + sz * d) & (SIZE - 1)) * SIZE +
          (Math.floor(fx + sx * d) & (SIZE - 1))) *
        4,
      top = (bytes[o + 2] * 256 + bytes[o + 3]) / UNIT - BASE;

    if (k > 0) {
      if (top - before > JUMP) walled = true;
      if (walled) {
        var e = (top - y - rise * d - NEAR[0]) / (NEAR[1] - NEAR[0]);

        e = Math.max(0, Math.min(1, e));
        most = Math.max(most, e * e * (3 - 2 * e));
      }
    }
    before = top;
  }

  return most;
}

/**
 * The sun's light left at the point x, y, z by the relief's shadow, 0..1,
 * as the shaders have it (sky.js skyRelieved, the same sums): by how far
 * it stands under the field's shadow (edges: ON_GROUND or ON_THINGS), and
 * beside a cliff by what stands close in the light's way.
 */
export function fieldLight(bytes, x, y, z, dir, edges) {
  var lit = shadeOf(fieldOver(bytes, x, y, z, dir) - y, edges),
    fx = x - 0.5,
    fz = z - 0.5,
    ix = Math.floor(fx),
    iz = Math.floor(fz),
    near = false;

  for (var k = 0; k < 4; k++) {
    var o =
      (((iz + (k >> 1)) & (SIZE - 1)) * SIZE + ((ix + (k & 1)) & (SIZE - 1))) *
      4;

    if ((bytes[o + 2] * 256 + bytes[o + 3]) / UNIT - BASE - y > CLIFF)
      near = true;
  }

  return near ? Math.min(lit, 1 - fieldNear(bytes, x, y, z, dir)) : lit;
}

/** How much of the light is left to a point `over` tiles under the shadow's top (edges: ON_GROUND or ON_THINGS). */
export function shadeOf(over, edges) {
  var k = Math.max(0, Math.min(1, (over - edges[0]) / (edges[1] - edges[0])));

  return 1 - k * k * (3 - 2 * k);
}

/**
 * The rectangle of corners a field is worked out over, into out (x0, z0,
 * x1, z1, whole, inside the world): r round cx, cz, and as far again
 * towards the light as a shadow reaches (LONG) - what shades the view
 * stands there. Never more than a field holds.
 */
export function fieldBox(cx, cz, r, dir, out) {
  var flat = Math.hypot(dir[0], dir[2]),
    lx = flat > 1e-6 ? (dir[0] / flat) * LONG : 0,
    lz = flat > 1e-6 ? (dir[2] / flat) * LONG : 0,
    most = SIZE - 2;

  out[0] = Math.floor(cx - r + Math.min(0, lx));
  out[1] = Math.floor(cz - r + Math.min(0, lz));
  out[2] = Math.ceil(cx + r + Math.max(0, lx));
  out[3] = Math.ceil(cz + r + Math.max(0, lz));
  for (var k = 0; k < 2; k++) {
    // too wide: what is furthest towards the light goes first
    if (out[k + 2] - out[k] > most) {
      if ((k === 0 ? lx : lz) > 0) out[k + 2] = out[k] + most;
      else out[k] = out[k + 2] - most;
    }
    out[k] = Math.max(0, out[k]);
    out[k + 2] = Math.min(65535, out[k + 2]);
  }

  return out;
}
