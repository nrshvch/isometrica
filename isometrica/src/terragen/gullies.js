/**
 * Gullies and ridges carved into a smooth height at a point, with no
 * simulation (round 03; the technique of Clay John, Fewes and Rune Skovbo
 * Johansen's erosion filter, knowledge/erosion-filter.md - our own code):
 * octaves of stripes running downhill, each octave's slope steering the
 * next, so small gullies branch off the big ones; faded toward a target
 * (-1 valley .. 1 peak) where the ground is flat, so peaks stay sharp and
 * valley floors smooth.
 */
import D from "shared/detmath";
import { hash } from "./lib.js";

var TAU = Math.PI * 2,
  WA = new Float64Array(16),
  WE = new Float64Array(16),
  PH = new Float64Array(16),
  SN = new Float64Array(16),
  CS = new Float64Array(16);

function easeOut(t) {
  var v = 1 - Math.min(1, Math.max(0, t));

  return 1 - v * v;
}

/**
 * @param h0 the smooth height (steps), gx, gy its slope (steps a tile)
 * @param o {size: tiles between the biggest gullies, amp: their depth
 *        (steps), octaves, gain, slope: how steep (steps a tile) erodes
 *        fully, fade: -1 (valley) .. 1 (peak)}
 * @returns the height offset (steps)
 */
export function gullies(seed, x, y, gx, gy, o) {
  var size = o.size,
    amp = o.amp,
    fade = o.fade,
    mask = 1,
    out = 0,
    sx = gx,
    sy = gy;

  for (var oct = 0; oct < o.octaves; oct++) {
    var len = D.hypot(sx, sy);

    //flat: no octave from here on carves (the slope never changes), each
    //only the fade - the same sum without the stripes worked out
    if (len < 0.3) {
      for (; oct < o.octaves; oct++) {
        out += fade * amp;
        amp *= o.gain;
      }
      break;
    }

    var m = easeOut((len - 0.3) / o.slope) * mask,
      //across the slope: the stripes run down it
      dx = len > 1e-9 ? -sy / len : 1,
      dy = len > 1e-9 ? sx / len : 0,
      cx = x / size,
      cy = y / size,
      ix = Math.floor(cx),
      iy = Math.floor(cy),
      sc = 0,
      ss = 0,
      sw = 0;

    //the 16 cells' weights and phases, their exp, cos and sin worked out
    //side by side (detmath's many), summed in the same order
    for (var j = -1, cell = 0; j <= 2; j++)
      for (var i = -1; i <= 2; i++, cell++) {
        var r = hash(seed + oct * 7919, ix + i, iy + j),
          px = ix + i + (r & 1023) / 1024,
          py = iy + j + ((r >>> 10) & 1023) / 1024,
          ex = cx - px,
          ey = cy - py;

        WA[cell] = -(ex * ex + ey * ey) * 1.6;
        PH[cell] = (ex * dx + ey * dy) * TAU;
      }
    D.expMany(WA, WE, 16);
    D.sinCosMany(PH, SN, CS, 16);
    for (cell = 0; cell < 16; cell++) {
      var w = WE[cell];

      sc += w * CS[cell];
      ss += w * SN[cell];
      sw += w;
    }

    var c = sc / sw,
      s = ss / sw,
      mag = D.hypot(c, s),
      k = 1 / Math.max(mag, o.norm || 0.35);

    c *= k;
    s *= k;

    //rounded creases and ridges (o.round 0..1): the cosine's tips eased
    if (o.round) {
      var e = 1 + o.round * 2;

      c = Math.sign(c) * D.pow(Math.abs(c), e);
      s *= e * D.pow(Math.abs(c) || 1e-6, (e - 1) / e);
    }

    //box canyons: flat floors and tops, steep sides (o.sharp > 0)
    if (o.sharp && oct < 2) {
      var q = D.tanh(o.sharp * c) / D.tanh(o.sharp);

      s *= (o.sharp * (1 - q * q)) / D.tanh(o.sharp);
      c = q;
    }

    var v = fade + (c - fade) * m;

    out += v * amp;
    fade = v;
    //the next octave runs down this one's sides: as if straight-sided
    var gs = -Math.sign(s) * (TAU / size) * amp * m * 0.25;

    sx += gs * dx;
    sy += gs * dy;
    //no smaller gullies on this octave's ridges and creases
    mask *= easeOut(Math.abs(s) * 1.6);
    size /= 2;
    amp *= o.gain;
  }

  return out;
}
