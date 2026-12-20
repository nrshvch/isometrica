/**
 * The generators' box models converted to 3D models (go3d step 09): a part's
 * boxes, cuts and materials (shared/gen isobox) through shared/boxmodel at
 * three levels - 0 every box, the round things (pre-lit columns: trees,
 * hay, crops) as blobs or slabs; 1 the big boxes only; 2 the few biggest -
 * in tiles, y up, a texture's detail by material (the atlas: atlas()).
 * Made when first asked for, kept. See go3d/STYLE.md, docs/view.md.
 */
import { MATERIALS } from "../shared/gen/isobox";
import { partBoxes } from "../shared/gen/houses";
import { model, bySize, largest, clusters, hulls } from "shared/boxmodel";

// units a tile (isobox TILE); a texture cell's texels a side
var TILE = 32;

export var CELL = 32;

// materials with a cell each for tops, walls and slopes; cell 0 is plain
var NAMES = Object.keys(MATERIALS).concat(["sheen"]);

export var CELLS = 1 + NAMES.length * 3,
  // cells across the atlas
  COLS = 8;

/** The cell of a material's side (0 top, 1 wall, 2 slope); 0 for none. */
export function cellOf(material, side) {
  var i = NAMES.indexOf(material);

  return i < 0 ? 0 : 1 + i * 3 + side;
}

// glass: brighter up the storey, a streak across (isobox finish, sheen)
function sheen(u, v, side) {
  if (side !== "side") return 0.04;

  var s = (((u + v) % 9) + 9) % 9,
    k = 0.04 + (0.12 * v) / 12;

  return s < 1 ? k + 0.2 : s < 2 ? k + 0.09 : k;
}

/**
 * The detail atlas: one byte a texel, 128 + 255 x how much lighter (above)
 * or darker the material makes a face there (isobox MATERIALS), a cell of
 * CELL texels a side for each material's tops, walls and slopes, COLS
 * across. {width, height, data}.
 */
export function atlas() {
  var rows = Math.ceil(CELLS / COLS),
    width = COLS * CELL,
    height = rows * CELL,
    data = new Uint8Array(width * height).fill(128),
    sides = ["top", "side", "slope"];

  NAMES.forEach(function (name, i) {
    var m = name === "sheen" ? sheen : MATERIALS[name];

    for (var s = 0; s < 3; s++) {
      var cell = 1 + i * 3 + s,
        ox = (cell % COLS) * CELL,
        oy = ((cell / COLS) | 0) * CELL;

      for (var v = 0; v < CELL; v++)
        for (var u = 0; u < CELL; u++) {
          var k = m(u, v, sides[s], false, {});

          data[(oy + v) * width + ox + u] = Math.max(
            0,
            Math.min(255, Math.round(128 + k * 255)),
          );
        }
    }
  });
  return { width: width, height: height, data: data };
}

// a colour as three takes vertex colours: linear light, as bytes
function linear(c) {
  return Math.round(Math.pow(Math.max(0, Math.min(255, c)) / 255, 2.2) * 255);
}

/**
 * A part's boxes (isobox: x, y along the ground, z up, units) as
 * shared/boxmodel's arrays (x, z up, y), the pre-lit ones apart.
 */
function arrays(boxes) {
  var n = boxes.length,
    o = {
      n: n,
      bounds: new Float32Array(n * 6),
      colors: new Uint8Array(n * 3),
      cells: new Int16Array(n * 3),
      bases: new Float32Array(n),
      periods: new Int16Array(n),
      cutFirst: new Uint32Array(n + 1),
      planes: null,
      floor: 0,
      scale: 1 / TILE,
    },
    lit = new Uint8Array(n),
    planes = [];

  boxes.forEach(function (b, i) {
    var f = b.finish || null,
      material = f ? (f.sheen ? "sheen" : f.material) : null;

    o.bounds.set([b.x0, b.z0, b.y0, b.x1, b.z1, b.y1], i * 6);
    o.colors.set(
      [linear(b.color[0]), linear(b.color[1]), linear(b.color[2])],
      i * 3,
    );
    for (var s = 0; s < 3; s++) o.cells[i * 3 + s] = cellOf(material, s);
    o.bases[i] = f && f.base !== undefined ? f.base : 0;
    o.periods[i] = f && f.storey ? f.storey : 12;
    o.cutFirst[i] = planes.length / 4;
    (b.cuts || []).forEach(function (c) {
      planes.push(c.n[0], c.n[2], c.n[1], c.d);
    });
    lit[i] = f && f.lit ? 1 : 0;
  });
  o.cutFirst[n] = planes.length / 4;
  o.planes = Float32Array.from(planes);
  return { o: o, lit: lit };
}

// the pre-lit columns grouped (touching, of like colour): each group a
// blob, or a slab where it is wide and low (a field of wheat)
function rounds(a) {
  var o = a.o,
    ids = new Int32Array(o.n),
    count = clusters(o.bounds, o.colors, o.n, a.lit, 0.6, 40, ids),
    h = hulls(o.bounds, o.colors, o.n, ids, count),
    blobs = [],
    blobColors = [],
    slabs = [];

  for (var g = 0; g < count; g++) {
    var k = g * 6,
      b = h.bounds,
      wide = Math.max(b[k + 3] - b[k], b[k + 5] - b[k + 2]),
      high = b[k + 4] - b[k + 1];

    if (wide > 3 * high && high < 4) slabs.push(g);
    else {
      for (var i = 0; i < 6; i++) blobs.push(b[k + i]);
      blobColors.push(
        h.colors[g * 3],
        h.colors[g * 3 + 1],
        h.colors[g * 3 + 2],
      );
    }
  }
  return {
    hulls: h,
    slabs: slabs,
    blobs: Float32Array.from(blobs),
    blobColors: Uint8Array.from(blobColors),
  };
}

// the boxes mask keeps, plus the slabs, as model input
function withSlabs(o, mask, r, slabs) {
  var n = 0,
    i;

  for (i = 0; i < o.n; i++) if (mask[i]) n++;
  var m = n + slabs.length,
    p = {
      n: m,
      bounds: new Float32Array(m * 6),
      colors: new Uint8Array(m * 3),
      cells: new Int16Array(m * 3),
      bases: new Float32Array(m),
      periods: new Int16Array(m).fill(12),
      cutFirst: new Uint32Array(m + 1),
      planes: null,
      floor: o.floor,
      scale: o.scale,
    },
    planes = [],
    j = 0;

  for (i = 0; i < o.n; i++) {
    if (!mask[i]) continue;
    p.bounds.set(o.bounds.subarray(i * 6, i * 6 + 6), j * 6);
    p.colors.set(o.colors.subarray(i * 3, i * 3 + 3), j * 3);
    p.cells.set(o.cells.subarray(i * 3, i * 3 + 3), j * 3);
    p.bases[j] = o.bases[i];
    p.periods[j] = o.periods[i];
    p.cutFirst[j] = planes.length / 4;
    for (var c = o.cutFirst[i] * 4; c < o.cutFirst[i + 1] * 4; c++)
      planes.push(o.planes[c]);
    j++;
  }
  slabs.forEach(function (g) {
    p.bounds.set(r.hulls.bounds.subarray(g * 6, g * 6 + 6), j * 6);
    p.colors.set(r.hulls.colors.subarray(g * 3, g * 3 + 3), j * 3);
    p.cutFirst[j] = planes.length / 4;
    j++;
  });
  p.cutFirst[m] = planes.length / 4;
  p.planes = Float32Array.from(planes);
  return p;
}

/**
 * Boxes (isobox) as models at three levels: [full, simplified, box], each
 * shared/mesh geometry with details and bounds, in tiles.
 */
export function convert(boxes) {
  // an interior to carve out (isobox indoor) is not a thing to draw
  boxes = boxes.filter(function (b) {
    return b.color && !(b.finish && b.finish.indoors);
  });
  var a = arrays(boxes),
    o = a.o,
    n = o.n,
    r = rounds(a),
    solid = new Uint8Array(n),
    big = new Uint8Array(n),
    thick = new Uint8Array(n),
    most = new Uint8Array(n),
    i;

  for (i = 0; i < n; i++) solid[i] = a.lit[i] ? 0 : 1;
  bySize(o.bounds, n, 0.9, 6, solid, big);
  bySize(o.bounds, n, 2, 10, solid, thick);
  largest(o.bounds, n, 4, thick, most);

  // blobs a level 1 keeps: a tree's crown, a haystack - not a flower
  var keepBlobs = [],
    keepColors = [];

  for (i = 0; i < r.blobs.length / 6; i++) {
    var k = i * 6;

    if (
      Math.max(r.blobs[k + 3] - r.blobs[k], r.blobs[k + 5] - r.blobs[k + 2]) >=
      5
    ) {
      for (var j = 0; j < 6; j++) keepBlobs.push(r.blobs[k + j]);
      keepColors.push(
        r.blobColors[i * 3],
        r.blobColors[i * 3 + 1],
        r.blobColors[i * 3 + 2],
      );
    }
  }

  var full = withSlabs(o, solid, r, r.slabs),
    simple = withSlabs(o, big, r, r.slabs),
    box = withSlabs(o, most, r, []);

  full.blobs = r.blobs;
  full.blobColors = r.blobColors;
  simple.blobs = Float32Array.from(keepBlobs);
  simple.blobColors = Uint8Array.from(keepColors);
  var levels = [model(full), model(simple), model(box)];

  // nothing big enough for a box (a site's slab and timbers): level 1's
  if (levels[2].triangles === 0) levels[2] = levels[1];
  return levels;
}

var MADE = new Map();

/** A house part's models by its name without the tile (houses partBoxes). */
export function houseModels(name) {
  var made = MADE.get(name);

  if (made === undefined) {
    made = convert(partBoxes(name + "/0/0"));
    MADE.set(name, made);
  }
  return made;
}
