/**
 * Puffs let out once - the dust of ground being cleared, of a tree coming
 * down - as 2D's client/smoke had them, without a view: a row of where and
 * when each came out and which way it was thrown, and where it is, how big
 * and how thick, worked out from that and the time: up slower and slower as
 * it cools, on with the wind (view/wind), thickening, then thinning to
 * nothing. In tiles; view3d/puffs.js draws them. See
 * packages/isometrica/.claude/skills/generators/roads-vehicles-smoke.md (Smoke).
 */
import { Integral } from "shared/integral";
import { Store } from "shared/typed";
import Wind from "./wind";

// 2D's world units: a tile along, and up (a step of the ground is 0.25)
export var ALONG = 32 * Math.SQRT2,
  UP = 9.238 * 4;

// The kinds (2D's client/smoke, shared/gen/smoke sizes and colours): how
// long a puff lasts, ms; how fast it rises as it comes out, 2D's units a
// second, and how much of that is lost by its end; how far through its life
// it is thickest, and how thick; its size as it grows, units (32 a tile);
// its colour as it comes out and at its end
export var KINDS = [
  {
    name: "dust",
    ttl: 3600,
    rise: 2.5,
    cools: 0.65,
    peak: 0.1,
    thick: 0.9,
    sizes: [5, 7, 9, 11, 13, 15],
    colours: [
      [192, 162, 120],
      [208, 193, 169],
    ],
  },
];

export var DUST = 0;

// the wind over a puff's life: along x and y, and how much of the rise it
// leaves (2D: held 100 ms at a time, two minutes kept)
var blowing = [0, 0],
  M = new Float64Array(9);

export default function Puffs() {
  this.rows = Store(
    {
      x: Float64Array,
      y: Float64Array,
      z: Float64Array,
      vx: Float32Array,
      vy: Float32Array,
      born: Float64Array,
      kind: Uint8Array,
    },
    32,
  );
  this.wind = Integral(3, 100, 120000, function (t, out) {
    var w = Wind(t, blowing);

    out[0] = w[0];
    out[1] = w[1];
    out[2] = 1 - 0.55 * Wind.strength(w);
  });
}

/**
 * One puff out at x, y (the middle of tile x, y is x, y), z tiles up, at
 * now (ms), thrown vx, vy (2D's units a second, slowing to nothing).
 */
Puffs.prototype.out = function (kind, x, y, z, now, vx, vy) {
  var rows = this.rows,
    s = rows.slot(rows.add()),
    c = rows.cols;

  c.x[s] = x;
  c.y[s] = y;
  c.z[s] = z;
  c.vx[s] = vx || 0;
  c.vy[s] = vy || 0;
  c.born[s] = now;
  c.kind[s] = kind;
};

/** Those whose life is over by now gone; how many are left. */
Puffs.prototype.pass = function (now) {
  var rows = this.rows;

  for (var i = rows.count - 1; i >= 0; i--) {
    var s = rows.live[i];

    if (now - rows.cols.born[s] >= KINDS[rows.cols.kind[s]].ttl)
      rows.remove(rows.handle(s));
  }
  return rows.count;
};

/**
 * The i-th puff at now into out: x, y, z (tiles), how wide (tiles), how
 * thick (0..1), how far through its life (0..1) and its own number, no two
 * let out together alike (0..1).
 */
Puffs.prototype.at = function (i, now, out) {
  var c = this.rows.cols,
    s = this.rows.live[i],
    k = KINDS[c.kind[s]],
    u = Math.min(1, Math.max(0, (now - c.born[s]) / k.ttl)),
    left = 1 - u,
    thrown = (k.ttl * (1 - left * left * left)) / 3000,
    f = u * (k.sizes.length - 1),
    n = Math.min(k.sizes.length - 2, Math.floor(f));

  this.wind.over(c.born[s], now, M);
  out[0] =
    c.x[s] + ((0.3 * M[0] + M[1] / k.ttl) / 1000 + c.vx[s] * thrown) / ALONG;
  out[1] =
    c.y[s] + ((0.3 * M[3] + M[4] / k.ttl) / 1000 + c.vy[s] * thrown) / ALONG;
  out[2] = c.z[s] + (k.rise * (M[6] - (k.cools * M[7]) / k.ttl)) / 1000 / UP;
  out[3] = (k.sizes[n] + (k.sizes[n + 1] - k.sizes[n]) * (f - n)) / 32;
  out[4] =
    k.thick *
    (u < k.peak ? u / k.peak : 1 - Math.pow((u - k.peak) / (1 - k.peak), 1.6));
  out[5] = u;
  out[6] = (c.x[s] * 7.31 + c.y[s] * 3.17 + c.born[s] * 0.0137) % 1;

  return out;
};
