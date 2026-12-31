/**
 * The map of the world as numbers: a tile of it as texels, CHANNELS bytes
 * each, for the shader (gl.js) to colour - how high, what the ground is,
 * the wood on it and the snow. The same whoever works it out: the tool
 * that makes a world's map ahead (tools/worldmap.mjs), the map's worker,
 * the page. See packages/isometrica-view/.claude/skills/worldmap/SKILL.md.
 */
import { clamp } from "shared/scalar";
import Climate from "isometrica/core/climate";
import Woods from "isometrica/core/woods";
import { rockOf } from "isometrica/shared/gen/slopes";

// tiles the world is each way; bytes a texel; texels of the tiles beside it
// round every tile (the shader's curve reads that far)
export var WORLD = 65536,
  CHANNELS = 3,
  // of them the ones a neighbour tells (shared/raster): the height
  SMOOTH = 1,
  APRON = 3;

// raised when the texels come to mean something else: maps made before are
// not read any more
export var FORMAT = 1;

// the ground's kinds, texel g's low 3 bits; its bit FROZEN the water there
// ice, the 4 bits over it how much of it is wooded
export var GRASS = 0,
  SAVANNAH = 1,
  SAND = 2,
  SNOW = 3,
  ROCK = 4,
  SANDROCK = 5,
  EARTH = 6,
  FROZEN = 8;

var KIND = { grass: GRASS, savannah: SAVANNAH, sand_dunes: SAND, snow: SNOW };

// texel r, how high: the sea under SEA, half a step of depth a unit; land
// by the root of its height - fine on the plains, a step or two up a massif
export var SEA = 40,
  DEEPEST = 10,
  ROOT = 14,
  SHORE = 47;

export function highOf(h) {
  if (h <= 0) return SEA - Math.round(2 * Math.min(DEEPEST, -h));

  return Math.min(255, SEA + Math.round(ROOT * Math.sqrt(Math.max(1, h))));
}

// how far the ground is read for how steep it is, tiles
var REACH = 4;

// 0..1 for a tile, always the same for it
function hash(x, y) {
  var h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ 0x6a09e667;

  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);

  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * The texel of tile x, y into out at o: h steps high, the ground rising
 * `steep` steps a tile there, `wood` 0..1 of it under trees; bare: earth.
 */
export function texel(out, o, x, y, h, steep, wood, bare) {
  var zone = Climate.zoneFor(x, y, Math.max(0, h)),
    kind = 0;

  out[o] = highOf(h);
  out[o + 2] = 0;
  if (h > 0) {
    kind = KIND[zone.ground] || GRASS;
    if (bare) kind = EARTH;
    else if (steep > 1) {
      // the view's rule for bare rock (view3d/chunkmesh rocky)
      var k = rockOf(steep - (kind === SNOW ? 0.5 : 0), hash(x >> 2, y >> 2));

      if (k > 0 && k >= hash(x, y))
        kind = kind === SAND || kind === SAVANNAH ? SANDROCK : ROCK;
    }
    kind |= Math.round(wood * 15) << 4;
    out[o + 2] = Math.round(Climate.snowAt(x, y, h) * 15) * 17;
  }
  if (zone.water === "ice") kind |= FROZEN;
  out[o + 1] = kind;
}

// how much of the step x step tiles round x, y is wooded, 0..1, by a few
// of them
function woodOf(x, y, h, step) {
  if (step === 1) return Woods.treeAt(x, y, h, h) === null ? 0 : 1;

  // the few tiles there are, or a 3 x 3 of them spread out - told to a
  // quarter: finer is noise, and files are the bigger for it
  var side = step === 2 ? 2 : 3,
    n = 0;

  for (var k = 0; k < side * side; k++)
    if (
      Woods.treeAt(
        clamp(
          x + Math.floor((((k % side) + 0.5) / side - 0.5) * step),
          0,
          WORLD - 1,
        ),
        clamp(
          y + Math.floor(((((k / side) | 0) + 0.5) / side - 0.5) * step),
          0,
          WORLD - 1,
        ),
        h,
        h,
      ) !== null
    )
      n++;

  return Math.round((n / side / side) * 4) / 4;
}

/**
 * A tile of the map being worked out: size x size texels of step x step
 * tiles from tile x0, y0 on, the first row the lowest y, APRON more all
 * round. run(until) works on till then (performance.now()) and says whether
 * `data` is done.
 *
 * @param height {function(number, number): number} the Earth's, steps
 */
export function Sampling(height, x0, y0, step, size) {
  this.height = height;
  this.x0 = x0;
  this.y0 = y0;
  this.step = step;
  this.side = size + 2 * APRON;
  this.data = new Uint8Array(this.side * this.side * CHANNELS);
  // how far the slope is read, texels: 0, points of its own, for a map
  // made ahead - too dear while someone waits
  this.reach = step <= 8 ? Math.max(1, REACH / step) : 0;
  // the heights of the rows the slope needs, kept to be used again
  this.rows = new Map();
  this.next = 0;
}

Sampling.prototype.at = function (origin, i) {
  return clamp(
    origin + ((i - APRON) * this.step + (this.step >> 1)),
    0,
    WORLD - 1,
  );
};

Sampling.prototype.row = function (j) {
  var row = this.rows.get(j);

  if (row === undefined) {
    var n = this.side + this.reach,
      y = this.at(this.y0, j);

    row = new Float32Array(n);
    for (var i = 0; i < n; i++) row[i] = this.height(this.at(this.x0, i), y);
    this.rows.set(j, row);
  }

  return row;
};

Sampling.prototype.run = function (until) {
  while (this.next < this.side) {
    if (performance.now() > until) return false;

    var j = this.next++,
      row = this.row(j),
      up = this.reach > 0 ? this.row(j + this.reach) : null,
      y = this.at(this.y0, j);

    for (var i = 0; i < this.side; i++) {
      var x = this.at(this.x0, i),
        h = row[i],
        steep = 0,
        wood = 0;

      if (h > 0) {
        var gx =
            (up
              ? row[i + this.reach]
              : this.height(clamp(x + REACH, 0, WORLD - 1), y)) - h,
          gy =
            (up ? up[i] : this.height(x, clamp(y + REACH, 0, WORLD - 1))) - h;

        steep =
          Math.sqrt(gx * gx + gy * gy) /
          (this.reach > 0 ? this.reach * this.step : REACH);
        wood = woodOf(x, y, h, this.step);
      }
      texel(
        this.data,
        (j * this.side + i) * CHANNELS,
        x,
        y,
        h,
        steep,
        wood,
        false,
      );
    }
    this.rows.delete(j);
  }

  return true;
};

/**
 * Which world a map is of: its seed and a print of the heights themselves,
 * so a generator changed under the same seed is another world too.
 */
export function printOf(seed, height) {
  var h = 0x811c9dc5 ^ FORMAT;

  for (var k = 0; k < 1024; k++) {
    var x = Math.imul(k + 1, 40503) & 0xffff,
      y = Math.imul(k + 1, 30011) & 0xffff;

    h = Math.imul(h ^ (Math.round(height(x, y)) & 0xffff), 0x01000193);
    h ^= h >>> 13;
  }

  return seed + "-" + (h >>> 0).toString(16);
}
