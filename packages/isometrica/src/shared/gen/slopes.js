/**
 * The shapes a tile of ground comes in, by name: four characters, the W
 * corner's own height "2" and the N, E and S corners' over it, each 2 for
 * the W corner's height - a digit from 2 steps under it to 7 over, then a
 * letter for further under ("a" 3 under ... "d" 6 under).
 *
 * GENTLE: the nineteen the game always had, no edge rising more than a
 * step - the ones the grounds spill over and the water has a shore on.
 * STEEP: Terragen's, an edge rising up to MAX steps (core/terrain
 * tileCorners), the ground alone painted on them.
 *
 * A picture of a slope is drawn from its W corner REF steps up (refOf): so
 * high that its top corner is never off the top of the picture, the
 * picture as much taller as the slope falls away under that.
 */
import { mod, smooth } from "shared/scalar";
export var MAX = 3;

export var GENTLE = [
  "2101",
  "2111",
  "2112",
  "2121",
  "2122",
  "2123",
  "2211",
  "2212",
  "2221",
  "2222",
  "2223",
  "2232",
  "2233",
  "2321",
  "2322",
  "2323",
  "2332",
  "2333",
  "2343",
];

function char(d) {
  var v = d + 2;

  return v >= 0 ? String(v) : String.fromCharCode(96 - v);
}

function value(c) {
  var k = c.charCodeAt(0);

  return k >= 97 ? 96 - k - 2 : k - 48 - 2;
}

/**
 * The name of the slope whose N, E and S corners are n, e, s steps over its
 * W corner.
 */
export function slopeName(n, e, s) {
  return "2" + char(n) + char(e) + char(s);
}

/**
 * How high each corner of slope is over its W corner: {w, n, e, s}.
 */
export function heightsOf(slope) {
  slope = String(slope);

  return { w: 0, n: value(slope[1]), e: value(slope[2]), s: value(slope[3]) };
}

/**
 * How many steps over its W corner a picture of the slope is drawn from:
 * the N corner at most a step over that, the E and W corners at most 3, the
 * S corner at most 5 - 0 for every gentle slope.
 */
export function refOf(n, e, s) {
  return Math.max(0, n - 1, e - 3, s - 5);
}

export var STEEP = (function () {
  var out = [];

  for (var n = -MAX; n <= MAX; n++)
    for (var s = -MAX; s <= MAX; s++)
      for (var e = Math.max(n, s) - MAX; e <= Math.min(n, s) + MAX; e++) {
        var name = slopeName(n, e, s);

        if (GENTLE.indexOf(name) === -1) out.push(name);
      }

  return out;
})();

var gentle = Object.create(null);

GENTLE.forEach(function (s) {
  gentle[s] = true;
});

export function isGentle(slope) {
  return gentle[slope] === true;
}

/* --- Rock on the steep ------------------------------------------------- */

//the ground a steep slope is bare rock of, by the rock of its walls - the
//grey, or the dry country's sandstone
export var STEEP_GROUND = { rock: "rock_granite", sandrock: "rock_sandstone" };

/**
 * How much of a steep slope is bare rock, 0..1: by its steepness s, the
 * ground's rise a tile smoothed over a few tiles, eased in over half a step
 * round ROCK_AT, jitter (0..1, the same for a spot) moving the edge about
 * so it is no contour (as terrain/tools/iso.mjs has it).
 */
export var ROCK_AT = 2.2;

export function rockOf(s, jitter) {
  var t = (s - ROCK_AT) / 0.5 + 0.5 + 0.5 * (jitter - 0.5);

  return smooth(t);
}

/* --- Walls ------------------------------------------------------------ */

//the rock a wall is painted in: grey, or the dry country's sandstone
export var WALL_SETS = ["rock", "sandrock"];

/**
 * A piece of wall down one of a tile's two front edges as seen - "l" the
 * W to S edge, "r" the S to E one - between its top line, the tile's own
 * corners, and its foot, the neighbour's: heights tl, tr at the edge's two
 * ends over its foot's left end, the top rising dt along the edge, the foot
 * db. Where its pixels are: f(z, x) is how far down the picture height z
 * is x pixels along the edge, up to fmin, the top; height rows.
 */
export function wallFrame(side, dt, db, hl) {
  var s = side === "l" ? 0.5 : -0.5,
    K = side === "l" ? 0 : 16,
    f = function (z, x) {
      return -8 * z + s * x + K;
    },
    tl = hl,
    tr = hl + dt,
    fmin = Math.min(f(tl, 0), f(tr, 32)),
    fmax = Math.max(f(0, 0), f(db, 32));

  return {
    f: f,
    tl: tl,
    tr: tr,
    bl: 0,
    br: db,
    fmin: fmin,
    height: Math.max(1, fmax - fmin + 1),
  };
}

export function wallName(set, side, dt, db, hl, v) {
  return set + "/wall/" + side + "_" + dt + "_" + db + "_" + hl + "_" + v;
}

//every piece there is: the top and foot rising up to MAX along the edge,
//the top from 5 under the foot's left end to 7 over it, some of it over
//the foot - two of each, a darker stratum at either parity of height
export var WALLS = (function () {
  var out = [];

  ["l", "r"].forEach(function (side) {
    for (var dt = -MAX; dt <= MAX; dt++)
      for (var db = -MAX; db <= MAX; db++)
        for (var hl = -5; hl <= 7; hl++)
          if (hl > 0 || hl + dt - db > 0)
            for (var v = 0; v < 2; v++) out.push([side, dt, db, hl, v]);
  });

  return out;
})();

/**
 * The pieces a wall from a tile's edge at tl, tr down to its neighbour's at
 * bl, br is drawn with (heights in steps): a tall one as a cap under its
 * top, a band a step, a cap over its foot; a short one whole.
 *
 * @returns {Array<{dt, db, hl, bl, v}>} bl the piece's foot's left end
 */
export function wallPieces(tl, tr, bl, br) {
  var A = Math.min(tl, tr),
    B = Math.max(bl, br),
    out = [];

  function piece(t0, t1, b0, b1) {
    out.push({
      dt: t1 - t0,
      db: b1 - b0,
      hl: t0 - b0,
      bl: b0,
      v: mod(b0, 2),
    });
  }

  if (A - B < 2) {
    if (tl > bl || tr > br) piece(tl, tr, bl, br);

    return out;
  }

  if (tl !== tr) piece(tl, tr, A, A);
  for (var k = A - 1; k >= B; k--) piece(k + 1, k + 1, k, k);
  if (bl !== br) piece(B, B, bl, br);

  return out;
}
