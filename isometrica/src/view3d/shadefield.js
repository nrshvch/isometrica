/**
 * The relief's shadow as numbers (go3d 10c; docs/view.md, The relief's
 * shadow): over a rectangle of the world's tile corners and a light, how
 * high the shadow of the ground towards the light stands at each
 * (shared/sunshade), written into the bytes of a texture a texel a corner
 * that comes round every SIZE tiles - so a place in the world finds its
 * texel with no origin, and a field is good for wherever it was worked
 * out. No three, no DOM: the worker fills it (world.worker.js), the page
 * shows it (shade.js), the shaders read it (sky.js skyRelieved).
 */
import { sweep } from "shared/sunshade";

// texels a side (a tile's corner each); a height's unit in the bytes, a
// tile over UNIT; how far under 0 a height can be
export var SIZE = 1024,
  UNIT = 64,
  BASE = 64,
  // how far towards the light the ground is looked at for what shades the
  // view, tiles: a shadow longer than that is cut (the sun as low as that
  // has little light left: 22 tiles of mountain throw 128 at 0.17 up)
  LONG = 128,
  // the least the light stands up for it (level, a shadow has no end)
  LOW = 0.03,
  // the shader's edges, tiles: the ground in shade from this deep in the
  // shadow to that; what stands on it, from this far under the shadow's
  // top to that (its foot stands where the ground's corners put it, not
  // where the field's bilinear reading does: a little more room)
  ON_GROUND = [0.02, 0.4],
  ON_THINGS = [0.1, 0.6];

var shadow = new Float32Array(0),
  thrown = new Float32Array(0);

/**
 * The field of light dir ([x, up, z], the way to it) over heights (tiles,
 * w * h of them row by row: the corners x0.., z0.., the sea's bed as the
 * sea's level), into bytes (SIZE * SIZE * 4, all of it written: nothing
 * outside the rectangle). floor: the lowest the ground stands at each
 * corner, where tiles that meet there have heights of their own (a cliff:
 * heights its top, floor its foot; heights itself where there is none).
 * A texel: how deep the ground's floor lies in the shadow thrown at the
 * corner (red and green, high byte first, UNIT a tile), and how high that
 * shadow stands, no lower than the floor (blue and alpha, BASE tiles
 * added) - the corner's own height casts on what is behind it but not on
 * itself, so a cliff's lit wall and the ground at its foot are lit.
 */
export function fieldInto(bytes, heights, floor, x0, z0, w, h, dir) {
  var flat = Math.hypot(dir[0], dir[2]),
    n = w * h;

  bytes.fill(0);
  if (flat < 1e-6 || w > SIZE || h > SIZE) return bytes;
  if (shadow.length < n) {
    shadow = new Float32Array(n);
    thrown = new Float32Array(n);
  }
  sweep(
    heights,
    w,
    h,
    dir[0],
    dir[2],
    Math.max(dir[1], LOW) / flat,
    shadow,
    thrown,
  );
  for (var j = 0; j < h; j++) {
    var row = ((z0 + j) & (SIZE - 1)) * SIZE;

    for (var i = 0; i < w; i++) {
      var k = j * w + i,
        o = (row + ((x0 + i) & (SIZE - 1))) * 4,
        s = Math.max(thrown[k], floor[k]),
        e = Math.min(65535, Math.round((s - floor[k]) * UNIT)),
        t = Math.max(0, Math.min(65535, Math.round((s + BASE) * UNIT)));

      bytes[o] = e >> 8;
      bytes[o + 1] = e & 255;
      bytes[o + 2] = t >> 8;
      bytes[o + 3] = t & 255;
    }
  }

  return bytes;
}

/** A field's texel at corner x, z read back: out[0] how deep, out[1] how high. */
export function fieldAt(bytes, x, z, out) {
  var o = ((z & (SIZE - 1)) * SIZE + (x & (SIZE - 1))) * 4;

  out[0] = (bytes[o] * 256 + bytes[o + 1]) / UNIT;
  out[1] = (bytes[o + 2] * 256 + bytes[o + 3]) / UNIT - BASE;

  return out;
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
