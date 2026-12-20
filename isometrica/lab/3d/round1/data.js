/**
 * Art round 01's block (go3d/rounds/01-block): one short street, the same
 * in every option, as fixed data - not a generated city. 16 x 11 tiles,
 * x along the street, z toward the camera: a cliff top (rows 0-2), lots
 * (3-4), the street (5) with a branch to the shore (x 7, rows 6-7), front
 * lots (6-7), sand (8), water (9-10). The ground climbs gently along x.
 */
export var W = 16,
  D = 11,
  STOREY = 0.375,
  WATER = -0.12;

// ground kinds
export var GRASS = 0,
  SAND = 1,
  ROAD = 2,
  BED = 3;

// how the street runs on a road tile: along x, along z, the junction
export var ALONG_X = 1,
  ALONG_Z = 2,
  CROSS = 3;

export var kind = new Uint8Array(W * D),
  road = new Uint8Array(W * D),
  // four corner heights a tile: (x, z), (x+1, z), (x, z+1), (x+1, z+1)
  corners = new Float32Array(W * D * 4);

// the slope along the street, at corner x
function slope(x) {
  return 0.055 * x;
}

// the cliff's edge: a little ragged, the same every time
var LIP = [
  1.35, 1.5, 1.45, 1.6, 1.55, 1.4, 1.5, 1.65, 1.6, 1.45, 1.5, 1.55, 1.7, 1.6,
  1.5, 1.55, 1.6,
];

function height(x, z, row) {
  if (row <= 2) return slope(x) + LIP[x] + (2 - z) * 0.04;
  if (row >= 9) return -0.42;
  if (row === 8) return z === 9 ? 0.02 : slope(x) * 0.6;
  return slope(x) * (row === 7 && z === 8 ? 0.6 : 1);
}

for (var tz = 0; tz < D; tz++)
  for (var tx = 0; tx < W; tx++) {
    var t = tz * W + tx,
      k = GRASS;

    if (tz >= 9) k = BED;
    else if (tz === 8) k = tx <= 2 ? GRASS : SAND;
    else if (tz === 7 && tx >= 12) k = SAND;
    if (tz === 5) {
      k = ROAD;
      road[t] = tx === 7 ? CROSS : ALONG_X;
    }
    if (tx === 7 && (tz === 6 || tz === 7)) {
      k = ROAD;
      road[t] = ALONG_Z;
    }
    kind[t] = k;
    corners[t * 4] = height(tx, tz, tz);
    corners[t * 4 + 1] = height(tx + 1, tz, tz);
    corners[t * 4 + 2] = height(tx, tz + 1, tz);
    corners[t * 4 + 3] = height(tx + 1, tz + 1, tz);
  }

/** The ground's height at (x, z) inside the block (a tile's top, bilinear). */
export function heightAt(x, z) {
  var tx = Math.min(W - 1, Math.max(0, Math.floor(x))),
    tz = Math.min(D - 1, Math.max(0, Math.floor(z))),
    fx = x - tx,
    fz = z - tz,
    c = (tz * W + tx) * 4;

  return (
    (corners[c] * (1 - fx) + corners[c + 1] * fx) * (1 - fz) +
    (corners[c + 2] * (1 - fx) + corners[c + 3] * fx) * fz
  );
}

/** Highest and lowest corner under tiles x..x+w-1, z..z+d-1: [low, high]. */
export function under(x, z, w, d) {
  var lo = Infinity,
    hi = -Infinity;

  for (var j = z; j < z + d; j++)
    for (var i = x; i < x + w; i++)
      for (var c = 0; c < 4; c++) {
        var h = corners[(j * W + i) * 4 + c];

        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
      }
  return [lo, hi];
}

// the buildings: catalogue code, footprint (x, z, w along x, d along z),
// storeys, roof (0 gable along x, 1 gable along z, 2 flat), the front
// (always the street's side, -z for the back lots), a seed
export var HOUSE = 0,
  SHOP = 1;
export var BUILDINGS = [
  // town house, 1x2, end on to the street
  {
    code: 4112,
    type: HOUSE,
    x: 1,
    z: 3,
    w: 1,
    d: 2,
    storeys: 2,
    roof: 1,
    seed: 12,
  },
  // bungalow with garage, 2x1, along the street
  {
    code: 4121,
    type: HOUSE,
    x: 3,
    z: 4,
    w: 2,
    d: 1,
    storeys: 1,
    roof: 0,
    seed: 21,
  },
  // corner shop, 1x1, by the junction
  {
    code: 3011,
    type: SHOP,
    x: 8,
    z: 4,
    w: 1,
    d: 1,
    storeys: 1,
    roof: 2,
    seed: 38,
  },
  // villa with garden, 2x2
  {
    code: 4322,
    type: HOUSE,
    x: 10,
    z: 3,
    w: 2,
    d: 2,
    storeys: 2,
    roof: 0,
    seed: 43,
  },
];

// trees: x, z, kind (0 broadleaf, 1 conifer), size (world units tall)
export var TREES = new Float32Array([
  2.3, 6.6, 0, 1.05, 4.6, 7.2, 0, 0.9, 13.4, 6.5, 0, 1.1, 11.7, 4.55, 0, 0.8,
  9.6, 6.9, 0, 0.85, 1.4, 1.2, 1, 1.25, 3.2, 0.7, 1, 1.0, 5.1, 1.7, 1, 1.35,
  9.3, 0.9, 1, 1.15, 12.8, 1.4, 1, 1.3, 14.6, 2.1, 1, 1.0, 15.2, 6.4, 1, 1.1,
  0.6, 7.5, 1, 0.95,
]);

// the street lamp: x, z (its foot), and the parked car: x, z, yaw
export var LAMP = [6.55, 6.12],
  CAR = [12.6, 5.27, 0];
