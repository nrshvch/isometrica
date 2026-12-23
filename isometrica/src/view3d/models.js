/**
 * The generators' box models converted to 3D models (go3d step 09): a part's
 * boxes, cuts and materials (shared/gen isobox) through shared/boxmodel at
 * three levels - 0 every box (a board on a wall paint in the wall's plane), the round
 * things (pre-lit columns: trees, hay, crops) as blobs or slabs; 1 the four
 * biggest boxes, a field one slab, a big blob a box; 2 one box round what
 * stands -
 * in tiles, y up, a texture's detail by material (the atlas: atlas()).
 * Made when first asked for, kept. See go3d/STYLE.md, docs/view.md.
 */
import { MATERIALS } from "../shared/gen/isobox";
import { partBoxes, housesOf, houseBoxes, frameOf } from "../shared/gen/houses";
import { moved } from "../shared/gen/isobox";
import { linear as toLinear } from "./sky";
import {
  model,
  bySize,
  largest,
  clusters,
  hulls,
  fallen,
  inside,
  pressed,
} from "shared/boxmodel";

// units a tile (isobox TILE); a texture cell's texels a side
var TILE = 32;

export var CELL = 32;

// faces narrower than this are not drawn at the full level (boxmodel
// sliver), and what stands lower is the lot's ground, not the box, units
var SLIVER = 0.35,
  SLIVER_FAR = 1.2,
  TALL = 2,
  // rows of a field this near are one field at level 1, units
  ROW_GAP = 1.5,
  // how far a board may stand out of a wall and be paint on it, units: a
  // frame, a pane, a shutter, a sill (0.6) - not a step (1.4) or a
  // window box (1.2)
  PRESS = 0.65,
  // the least a painted board is across to be kept at level 1, units
  PAINT_FAR = 1.3,
  // a ridge: a plain box no wider than this and at least this long, its
  // top no more than RIDGE_HIGH over the slopes it stands in; as a cap it
  // lies RIDGE_UP over them, RIDGE_OUT down each
  RIDGE_WIDE = 1.2,
  RIDGE_LONG = 6,
  RIDGE_HIGH = 3,
  RIDGE_UP = 0.3,
  RIDGE_OUT = 1.5;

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
  return Math.round(toLinear(c / 255) * 255);
}

// how high a sloped slab's top is at x, y (isobox boxes: z up), or
// -Infinity where it has none there
function slopeAt(b, x, y) {
  if (!b.cuts || x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) return -Infinity;

  var top = b.z1,
    sloped = false;

  for (var i = 0; i < b.cuts.length; i++) {
    var c = b.cuts[i];

    if (c.n[2] <= 0) continue;
    sloped = sloped || c.n[0] !== 0 || c.n[1] !== 0;
    top = Math.min(top, (c.d - c.n[0] * x - c.n[1] * y) / c.n[2]);
  }
  return sloped && top > b.z0 ? top : -Infinity;
}

/**
 * Nothing stands off a roof (models.md): the generator's ridge - a plain
 * box a unit across standing on edge along the top of two slopes, a line
 * of pixels on 2D - becomes a low cap following both slopes, RIDGE_UP over
 * them and RIDGE_OUT down each. Any plain box that narrow and long whose
 * foot is in sloped slabs and whose top is over them is one. Returns the
 * boxes, the ridges replaced.
 */
export function ridged(boxes) {
  return boxes.map(function (b) {
    var dx = b.x1 - b.x0,
      dy = b.y1 - b.y0;

    if (
      b.cuts ||
      Math.min(dx, dy) > RIDGE_WIDE ||
      Math.max(dx, dy) < RIDGE_LONG
    )
      return b;

    var cx = (b.x0 + b.x1) / 2,
      cy = (b.y0 + b.y1) / 2,
      peak = -Infinity,
      planes = [];

    boxes.forEach(function (c) {
      var top = slopeAt(c, cx, cy);

      if (top > peak + 1e-3) {
        peak = top;
        planes = [];
      }
      if (top > -Infinity && Math.abs(top - peak) <= 1e-3)
        c.cuts.forEach(function (q) {
          var d = q.d + RIDGE_UP * q.n[2];

          // each slope once, though both slabs have both
          if (
            q.n[2] > 0 &&
            (q.n[0] !== 0 || q.n[1] !== 0) &&
            !planes.some(function (p) {
              return p.n[0] === q.n[0] && p.n[1] === q.n[1] && p.d === d;
            })
          )
            planes.push({ n: q.n, d: d });
        });
    });
    // on the slopes: its foot in them, its top over them, not a wall
    if (peak <= b.z0 || peak >= b.z1 || b.z1 - peak > RIDGE_HIGH) return b;

    var along = dx >= dy;

    return Object.assign({}, b, {
      x0: along ? b.x0 : cx - RIDGE_OUT,
      x1: along ? b.x1 : cx + RIDGE_OUT,
      y0: along ? cy - RIDGE_OUT : b.y0,
      y1: along ? cy + RIDGE_OUT : b.y1,
      z0: peak - 0.9,
      z1: peak + RIDGE_UP,
      cuts: planes,
    });
  });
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

// the boxes mask keeps, plus extra ones (bounds 6 each, colors 3 each: the
// slabs, a level's blobs as boxes), as model input
function withBoxes(o, mask, bounds, colors) {
  var n = 0,
    extra = bounds.length / 6,
    i;

  for (i = 0; i < o.n; i++) if (mask[i]) n++;
  var m = n + extra,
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
  p.bounds.set(bounds, n * 6);
  p.colors.set(colors, n * 3);
  // a field's rows are straw: the thatch's texels, not bare slabs
  for (i = n; i < m; i++)
    for (var s = 0; s < 3; s++) p.cells[i * 3 + s] = cellOf("thatch", s);
  p.cutFirst.fill(planes.length / 4, n);
  p.planes = Float32Array.from(planes);
  return p;
}

// the slabs' boxes and colours: {bounds, colors}
function slabsOf(r) {
  var bounds = [],
    colors = [];

  r.slabs.forEach(function (g) {
    for (var i = 0; i < 6; i++) bounds.push(r.hulls.bounds[g * 6 + i]);
    for (i = 0; i < 3; i++) colors.push(r.hulls.colors[g * 3 + i]);
  });
  return { bounds: bounds, colors: colors };
}

// boxes that touch (within gap) and are of like colour as one box each: a
// field's rows as the field
function merged(bounds, colors, gap) {
  var n = bounds.length / 6;

  if (n < 2) return { bounds: bounds, colors: colors };

  var b = Float32Array.from(bounds),
    c = Uint8Array.from(colors),
    ids = new Int32Array(n),
    count = clusters(b, c, n, new Uint8Array(n).fill(1), gap, 40, ids),
    h = hulls(b, c, n, ids, count);

  return { bounds: Array.from(h.bounds), colors: Array.from(h.colors) };
}

/**
 * Boxes (isobox) as models at three levels: [full, simplified, box], each
 * shared/mesh geometry with details and bounds, in tiles.
 */
export function convert(boxes) {
  // an interior to carve out (isobox indoor) is not a thing to draw
  boxes = ridged(
    boxes.filter(function (b) {
      return b.color && !(b.finish && b.finish.indoors);
    }),
  );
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
  // the four biggest a tile of the lot: a farm of three houses keeps each
  // one's walls and roof
  largest(o.bounds, n, 4 * tilesOf(boxes), thick, most);

  // level 1: a field's rows one slab; the big blobs (a tree's crown, a
  // haystack - not a flower) boxes, drawn in from their bounds as a blob is
  var slabs = slabsOf(r),
    few = merged(slabs.bounds, slabs.colors, ROW_GAP);

  for (i = 0; i < r.blobs.length / 6; i++) {
    var k = i * 6,
      bl = r.blobs,
      dx = bl[k + 3] - bl[k],
      dy = bl[k + 4] - bl[k + 1],
      dz = bl[k + 5] - bl[k + 2];

    if (Math.max(dx, dz) < 5) continue;
    few.bounds.push(
      bl[k] + dx * 0.12,
      bl[k + 1] + dy * 0.12,
      bl[k + 2] + dz * 0.12,
      bl[k + 3] - dx * 0.12,
      bl[k + 4] - dy * 0.12,
      bl[k + 5] - dz * 0.12,
    );
    few.colors.push(
      r.blobColors[i * 3],
      r.blobColors[i * 3 + 1],
      r.blobColors[i * 3 + 2],
    );
  }

  // level 0: what lies on a wall (a window's frame and pane, a shutter, a
  // beam, a door's leaf: no deeper than PRESS) is paint in the wall's
  // plane, not a board standing out of it (boxmodel pressed; models.md)
  var plain = new Uint8Array(n);

  for (i = 0; i < n; i++)
    plain[i] = solid[i] && o.cutFirst[i + 1] === o.cutFirst[i] ? 1 : 0;

  var flat = Object.assign({}, o, {
      bounds: pressed(o.bounds, n, PRESS, plain),
    }),
    full = withBoxes(flat, solid, slabs.bounds, slabs.colors),
    // level 1 keeps the paint that reads from afar - a window, its
    // shutters, a door (PAINT_FAR across or more; not a beam or a sill) -
    // so a house does not go blind a chunk at a time
    far = Uint8Array.from(anyOf(most) ? most : big);

  for (i = 0; i < n; i++) {
    var q = i * 6,
      was = o.bounds,
      now = flat.bounds,
      moved = false,
      dims = [];

    for (var c = 0; c < 6; c++) moved = moved || was[q + c] !== now[q + c];
    if (!moved) continue;
    for (c = 0; c < 3; c++) dims.push(was[q + c + 3] - was[q + c]);
    dims.sort(function (x, y) {
      return x - y;
    });
    if (dims[1] >= PAINT_FAR) far[i] = 1;
  }

  var simple = withBoxes(flat, far, few.bounds, few.colors),
    box = oneBox(o, most);

  // a board on a wall (a beam, a shutter, a pane) is its face alone; at
  // level 1 so is the lot's ground
  full.sliver = SLIVER;
  simple.sliver = SLIVER_FAR;
  full.blobs = r.blobs;
  full.blobColors = r.blobColors;
  var levels = [model(full), model(simple), box ? model(box) : null];

  // nothing big enough for a box (a site's slab and timbers): level 1's
  if (levels[2] === null || levels[2].triangles === 0) levels[2] = levels[1];
  return levels;
}

// how many tiles the boxes' lot covers (32 units a tile)
function tilesOf(boxes) {
  var x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;

  boxes.forEach(function (b) {
    x0 = Math.min(x0, b.x0);
    x1 = Math.max(x1, b.x1);
    y0 = Math.min(y0, b.y0);
    y1 = Math.max(y1, b.y1);
  });
  return (
    Math.max(1, Math.round((x1 - x0) / 32)) *
    Math.max(1, Math.round((y1 - y0) / 32))
  );
}

function anyOf(mask) {
  return mask.indexOf(1) >= 0;
}

// the boxes mask keeps that stand up (not a lot's ground) as one box round
// them in their colour by volume, or null: the furthest level
function oneBox(o, mask) {
  var ids = new Int32Array(o.n).fill(-1),
    any = false;

  for (var i = 0; i < o.n; i++)
    if (mask[i] && o.bounds[i * 6 + 4] - o.bounds[i * 6 + 1] >= TALL) {
      ids[i] = 0;
      any = true;
    }
  if (!any) return null;

  var h = hulls(o.bounds, o.colors, o.n, ids, 1);

  return {
    n: 1,
    bounds: h.bounds,
    colors: h.colors,
    cells: new Int16Array(3),
    bases: new Float32Array(1),
    periods: new Int16Array(1).fill(12),
    cutFirst: new Uint32Array(2),
    planes: new Float32Array(0),
    floor: o.floor,
    scale: o.scale,
  };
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

var LOOKS = new Map();

// a look's houses' boxes in the footprint's place; stage: their frames'
function lookBoxes(look, stage) {
  var boxes = [];

  housesOf(look).forEach(function (h) {
    houseBoxes(stage ? frameOf(h.id, stage) : h.id).forEach(function (b) {
      boxes.push(h.x || h.y ? moved(b, h.x * TILE, h.y * TILE, 0) : b);
    });
  });
  return boxes;
}

/** A look's name: its houses and where each stands, for a cache's key. */
export function lookKey(look) {
  return housesOf(look)
    .map(function (h) {
      return h.id + "@" + h.x + "," + h.y;
    })
    .join("|");
}

/**
 * A building's look (the core's: {tiles: [{x, y, parts}]}, shared/gen
 * houses lookFor) as its model's three levels, every house of it in its
 * place on the footprint; stage (1, 2): as it goes up. Made once a look.
 */
export function lookModels(look, stage) {
  var key = lookKey(look) + "#" + (stage || 0),
    made = LOOKS.get(key);

  if (made === undefined) {
    made = convert(lookBoxes(look, stage || 0));
    LOOKS.set(key, made);
  }
  return made;
}

var RUBBLE = new Map();

/**
 * The rubble of a house part (its name without the tile) of sx by sy tiles,
 * on its tile i, j (unturned): its own big boxes come down in a heap on
 * the lot (boxmodel fallen), its field and ground as they lay, cut to that
 * tile - a tile's rubble is cleared on its own. One geometry for every
 * level (a few boxes); null where nothing of it lies on the tile.
 */
export function rubbleModel(of, sx, sy, i, j) {
  // a house's name, or a building's look (lookModels)
  var name = typeof of === "string" ? of : lookKey(of),
    heap = RUBBLE.get(name);

  if (heap === undefined) {
    var boxes = (
        typeof of === "string" ? partBoxes(name + "/0/0") : lookBoxes(of, 0)
      ).filter(function (b) {
        return b.color && !(b.finish && b.finish.indoors);
      }),
      a = arrays(boxes),
      o = a.o,
      solid = new Uint8Array(o.n),
      big = new Uint8Array(o.n),
      slabs = slabsOf(rounds(a)),
      seed = 0;

    for (var k = 0; k < o.n; k++) solid[k] = a.lit[k] ? 0 : 1;
    bySize(o.bounds, o.n, 0.9, 6, solid, big);
    for (k = 0; k < name.length; k++)
      seed = (Math.imul(seed, 31) + name.charCodeAt(k)) | 0;

    var few = merged(slabs.bounds, slabs.colors, ROW_GAP),
      down = fallen(o.bounds, o.colors, o.n, big, {
        lot: [0, 0, sx * TILE, sy * TILE],
        seed: seed,
        flat: TALL,
        floor: TALL / 2,
        squash: 0.15,
        least: 0.6,
      }),
      n = down.n + few.bounds.length / 6;

    heap = {
      n: n,
      bounds: new Float32Array(n * 6),
      colors: new Uint8Array(n * 3),
      tiles: new Map(),
    };
    heap.bounds.set(down.bounds);
    heap.bounds.set(few.bounds, down.n * 6);
    heap.colors.set(down.colors);
    heap.colors.set(few.colors, down.n * 3);
    RUBBLE.set(name, heap);
  }

  var key = j * 256 + i,
    made = heap.tiles.get(key);

  if (made === undefined) {
    var part = inside(heap.bounds, heap.colors, heap.n, [
      i * TILE,
      -1e6,
      j * TILE,
      (i + 1) * TILE,
      1e6,
      (j + 1) * TILE,
    ]);

    made =
      part.n === 0
        ? null
        : model({
            n: part.n,
            bounds: part.bounds,
            colors: part.colors,
            cutFirst: new Uint32Array(part.n + 1),
            planes: new Float32Array(0),
            floor: 0,
            scale: 1 / TILE,
            sliver: SLIVER_FAR,
          });
    heap.tiles.set(key, made);
  }
  return made;
}
