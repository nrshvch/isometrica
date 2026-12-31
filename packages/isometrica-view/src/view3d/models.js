/**
 * The generators' box models converted to 3D models (go3d step 09): a part's
 * boxes, cuts and materials (shared/gen isobox) through shared/boxmodel at
 * three levels - 0 every box (a board on a wall paint in the wall's plane), the round
 * things (pre-lit columns: trees, hay, crops) as blobs or slabs; 1 and 2
 * what of that still shows from where each starts (boxmodel seen) -
 * in tiles, y up, a texture's detail by material (the atlas: atlas()).
 * Made when first asked for, kept. See go3d/STYLE.md, docs/view.md.
 */
import { MATERIALS } from "isometrica/shared/gen/isobox";
import {
  partBoxes,
  housesOf,
  houseBoxes,
  frameOf,
} from "isometrica/shared/gen/houses";
import { moved, clip, ruined } from "isometrica/shared/gen/isobox";
import { linear as toLinear } from "./sky";
import { mod } from "shared/scalar";
import { model, seen, tinted, clusters, hulls, pressed } from "shared/boxmodel";

// units a tile (isobox TILE); a texture cell's texels a side
var TILE = 32;

export var CELL = 32;

// faces narrower than this are not drawn at the full level (boxmodel
// sliver), and what stands lower is the lot's ground, not the box, units
var SLIVER = 0.35,
  // rows of like colour no further apart than this are one field, units
  // (wheat's stand 0.7 apart, two fields' a unit or more)
  ROW_GAP = 0.9,
  // how far a board may stand out of a wall and be paint on it, units: a
  // frame, a pane, a shutter, a sill (0.6) - not a step (1.4) or a
  // window box (1.2)
  PRESS = 0.65,
  // what a further level keeps (boxmodel seen): a box whose biggest face
  // covers SEEN pixels squared or more where the level starts, weighed by
  // its colour against what it touches within REACH units; nothing finer
  // than FINE pixels; a round thing drawn round while ROUND_PX across
  SEEN = 2,
  REACH = 0.7,
  FINE = 0.5,
  ROUND_PX = 4,
  // a ridge: a plain box no wider than this and at least this long, its
  // top no more than RIDGE_HIGH over the slopes it stands in; as a cap it
  // lies RIDGE_UP over them, RIDGE_OUT down each
  RIDGE_WIDE = 1.2,
  RIDGE_LONG = 6,
  RIDGE_HIGH = 3,
  RIDGE_UP = 0.3,
  RIDGE_OUT = 1.5;

/**
 * Pixels a unit of a model covers where levels 1 and 2 start: buildings.js
 * limitsFor's PX / ERRORS, a tile 32 units (models.test.js holds them
 * together).
 */
export var FAR_PX = [2 / (32 * 0.04), 2 / (32 * 0.19)];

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

  var s = mod(u + v, 9),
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
function withBoxes(o, mask, bounds, colors, rows) {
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
      tops: new Int16Array(m).fill(32),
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
  for (i = n; i < m; i++) {
    for (var s = 0; s < 3; s++) p.cells[i * 3 + s] = cellOf("thatch", s);
    // a field as one slab: its rows a pattern on its top (rowsCell)
    if (rows && rows[(i - n) * 2] > 0) {
      p.cells[i * 3] = rows[(i - n) * 2];
      p.tops[i] = rows[(i - n) * 2 + 1];
    }
  }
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

/**
 * A top's cell that says rows to the material (detail.js): rows across u
 * (dir 1) or v (0), `pitch` units apart from `phase`, each `duty` of the
 * pitch wide - [cell, top period] for withBoxes. The shader draws the
 * rows while they are pixels apart and their mean as they close up.
 */
export var ROWS = 4096,
  // how bright what shows between a field's rows is beside the rows: the
  // rows' sides and the earth in their shade (set by eye and by play3d's
  // farm levels against the rows as boxes)
  ROWS_GAP = 0.15;

export function rowsCell(dir, pitch, phase, duty) {
  return [
    ROWS +
      (dir ? 2048 : 0) +
      Math.min(15, Math.max(1, Math.round(duty * 16))) * 128 +
      Math.min(127, Math.round(phase * 16)),
    Math.min(1023, Math.max(1, Math.round(pitch * 64))),
  ];
}

/** What rowsCell's cell and period say: {dir, pitch, phase, duty}. */
export function rowsOf(cell, period) {
  var c = cell - ROWS;

  return {
    dir: c >= 2048 ? 1 : 0,
    duty: (((c % 2048) / 128) | 0) / 16,
    phase: (c % 128) / 16,
    pitch: period / 64,
  };
}

// The fields a model's rows make: rows of like colour within a row's gap
// of one another are one field - a slab round them, in their colour, with
// the rows as a pattern on its top (rows: [cell, period] a field, 0 for
// a field that is no even run of rows: then its colour by cover). Rows as
// boxes would be finer than a pixel from afar, and draw false patterns.
function fieldsOf(slabs) {
  var n = slabs.bounds.length / 6,
    b = Float32Array.from(slabs.bounds),
    c = Uint8Array.from(slabs.colors),
    ids = new Int32Array(n),
    count = clusters(b, c, n, new Uint8Array(n).fill(1), ROW_GAP, 40, ids),
    h = hulls(b, c, n, ids, count),
    out = {
      bounds: Array.from(h.bounds),
      colors: Array.from(h.colors),
      rows: [],
    };

  for (var g = 0; g < count; g++) {
    var along = 0,
      across = 0,
      own = [],
      i;

    for (i = 0; i < n; i++)
      if (ids[i] === g) {
        own.push(i);
        along += b[i * 6 + 3] - b[i * 6];
        across += b[i * 6 + 5] - b[i * 6 + 2];
      }

    // rows run along x: the pattern goes across z (v), and the other way
    var dir = along < across ? 1 : 0,
      a = dir ? 0 : 2,
      starts = own
        .map(function (i) {
          return b[i * 6 + a];
        })
        .sort(function (p, q) {
          return p - q;
        }),
      wide = (dir ? along : across) / own.length,
      pitch =
        own.length > 1
          ? (starts[starts.length - 1] - starts[0]) / (own.length - 1)
          : 0,
      even = pitch > wide;

    for (i = 1; i < starts.length && even; i++)
      even = Math.abs(starts[i] - starts[i - 1] - pitch) < 0.3;
    if (even) {
      var cell = rowsCell(dir, pitch, starts[0] % pitch, wide / pitch);

      out.rows.push(cell[0], cell[1]);
      continue;
    }
    out.rows.push(0, 0);

    // not rows: the slab in what its boxes and the gaps between them make
    var hull =
        (h.bounds[g * 6 + 3] - h.bounds[g * 6]) *
        (h.bounds[g * 6 + 5] - h.bounds[g * 6 + 2]),
      covered = 0;

    own.forEach(function (i) {
      covered += (b[i * 6 + 3] - b[i * 6]) * (b[i * 6 + 5] - b[i * 6 + 2]);
    });

    var share = Math.min(1, covered / Math.max(1e-6, hull));

    for (i = 0; i < 3; i++)
      out.colors[g * 3 + i] = Math.round(
        out.colors[g * 3 + i] * (share + (1 - share) * ROWS_GAP),
      );
  }
  return out;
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
    srgb = new Uint8Array(n * 3),
    i;

  for (i = 0; i < n; i++) {
    solid[i] = a.lit[i] ? 0 : 1;
    srgb.set(boxes[i].color, i * 3);
  }

  // what lies on a wall (a window's frame and pane, a shutter, a beam, a
  // door's leaf: no deeper than PRESS) is paint in the wall's plane, not a
  // board standing out of it (boxmodel pressed; models.md)
  var plain = new Uint8Array(n);

  for (i = 0; i < n; i++)
    plain[i] = solid[i] && o.cutFirst[i + 1] === o.cutFirst[i] ? 1 : 0;

  var flat = Object.assign({}, o, {
      bounds: pressed(o.bounds, n, PRESS, plain),
    }),
    slabs = slabsOf(r),
    fields = fieldsOf(slabs),
    full = withBoxes(flat, solid, slabs.bounds, slabs.colors);

  full.sliver = SLIVER;
  full.blobs = r.blobs;
  full.blobColors = r.blobColors;

  var levels = [model(full)];

  // the further levels: what still shows at the distance each starts at
  // (boxmodel seen) - by what it covers on screen there and how far its
  // colour is from what it lies on, so a level is the one before less
  // what cannot be seen from there
  FAR_PX.forEach(function (px, k) {
    var hosts = new Int32Array(n),
      shows = seen(
        o.bounds,
        srgb,
        n,
        solid,
        px,
        SEEN,
        REACH,
        FINE,
        new Uint8Array(n),
        hosts,
      ),
      // a wall without its windows and beams is the colour they made
      // together (boxmodel tinted)
      mixed = Object.assign({}, flat, {
        colors: tinted(
          o.bounds,
          o.colors,
          n,
          solid,
          shows,
          hosts,
          new Uint8Array(n * 3),
        ),
      }),
      // a field's rows are the field, the rows a pattern on it
      rows = fields,
      extra = {
        bounds: Array.from(rows.bounds),
        colors: Array.from(rows.colors),
      },
      blobs = [],
      blobColors = [];

    for (i = 0; i < r.blobs.length / 6; i++) {
      var q = i * 6,
        bl = r.blobs,
        dx = bl[q + 3] - bl[q],
        dy = bl[q + 4] - bl[q + 1],
        dz = bl[q + 5] - bl[q + 2];

      // (a crown against the grass: about half way from it in colour)
      if (Math.max(dx, dz) * dy * px * px * 0.65 < SEEN) continue;
      if (Math.max(dx, dz) * px >= ROUND_PX) {
        // big enough to be seen round
        for (var c = 0; c < 6; c++) blobs.push(bl[q + c]);
        blobColors.push(
          r.blobColors[i * 3],
          r.blobColors[i * 3 + 1],
          r.blobColors[i * 3 + 2],
        );
        continue;
      }
      // a box, drawn in from its bounds as a blob is
      extra.bounds.push(
        bl[q] + dx * 0.12,
        bl[q + 1] + dy * 0.12,
        bl[q + 2] + dz * 0.12,
        bl[q + 3] - dx * 0.12,
        bl[q + 4] - dy * 0.12,
        bl[q + 5] - dz * 0.12,
      );
      extra.colors.push(
        r.blobColors[i * 3],
        r.blobColors[i * 3 + 1],
        r.blobColors[i * 3 + 2],
      );
    }

    var level = withBoxes(
      mixed,
      shows,
      extra.bounds,
      extra.colors,
      fields.rows,
    );

    // a face narrower than half a pixel there is not drawn
    level.sliver = Math.max(SLIVER, FINE / px);
    // nor what is left of one under a pixel squared or half a pixel thin
    level.least = 1 / (px * px);
    level.fine = FINE / px;
    level.blobs = Float32Array.from(blobs);
    level.blobColors = Uint8Array.from(blobColors);
    level = model(level);
    // nothing that shows from there (a site's timbers): the level before
    levels.push(level.triangles > 0 ? level : levels[k]);
  });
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

var LOOKS = new Map();

// a look's houses' boxes in the footprint's place; stage: their frames';
// ruin: each house a ruin of itself (isobox ruined: "k" gutted, "s" its
// walls standing, "b" burnt and fallen in, "c" come down), as 2D painted it
export function lookBoxes(look, stage, ruin) {
  var boxes = [];

  housesOf(look).forEach(function (h) {
    var own = houseBoxes(stage ? frameOf(h.id, stage) : h.id);

    if (ruin) own = sooted(own, propped(own, ruined(own, ruin, 0)).map(worn));
    own.forEach(function (b) {
      boxes.push(h.x || h.y ? moved(b, h.x * TILE, h.y * TILE, 0) : b);
    });
  });
  return boxes;
}

// whether box t holds box g up: a post (a trunk) under it, reaching its
// foot or into it
function holds(t, g) {
  return (
    t.color !== undefined &&
    Math.min(t.x1 - t.x0, t.y1 - t.y0) <= 1.5 &&
    t.x0 < g.x1 &&
    t.x1 > g.x0 &&
    t.y0 < g.y1 &&
    t.y1 > g.y0 &&
    t.z0 < g.z0 &&
    t.z1 >= g.z0 - 1.1
  );
}

/**
 * A ruin's boxes with no crown left in the air: where the generator kept
 * a tree's crown as it was and broke its trunk off with the wall beside
 * it, the trunk is put back whole in place of its stub. 2D's picture had
 * the gap too, two pixels of it; here the crown hung over the stub.
 */
export function propped(boxes, ruin) {
  var kept = new Set(boxes),
    out = ruin.slice(),
    back = new Set();

  ruin.forEach(function (g) {
    if (!kept.has(g) || g.z0 <= 1.5 || !leafy(g)) return;
    boxes.forEach(function (t) {
      if (t !== g && !leafy(t) && holds(t, g)) back.add(t);
    });
  });
  if (back.size === 0) return ruin;
  back.forEach(function (t) {
    if (out.indexOf(t) >= 0) return;
    // its stub out, itself in
    out = out.filter(function (r) {
      return !(
        r.x0 >= t.x0 &&
        r.x1 <= t.x1 &&
        r.y0 >= t.y0 &&
        r.y1 <= t.y1 &&
        r.z0 >= t.z0 &&
        r.z1 <= t.z1
      );
    });
    out.push(t);
  });
  return out;
}

function leafy(b) {
  var c = b.color;

  return c !== undefined && c[1] > c[0] + 18 && c[1] > c[2] + 18;
}

function rubbleOf(boxes) {
  return propped(boxes, ruined(boxes, "c", 0)).map(worn);
}

// A ruin's box as 2D's painter ran it down (isobox wear, finish.worn: the
// soot of a fire, 2, or the dust of a blast, 1, in drifts 7 units across):
// here a box's one colour, by the drift where it stands - no streaks
// within a box.
var WORN = [null, [176, 168, 154], [34, 30, 28]];

function worn(b) {
  var w = b.finish && b.finish.worn;

  if (!w || !b.color || !WORN[w]) return b;

  var h =
      Math.imul(Math.floor((b.x0 + b.x1) / 14) + 7 * w, 374761393) ^
      Math.imul(Math.floor((b.y0 + b.y1) / 14), 668265263),
    drift = ((Math.imul(h ^ (h >>> 13), 1274126177) >>> 8) & 0xffff) / 65535,
    k = w === 2 ? 0.25 + 0.45 * drift : 0.1 + 0.3 * drift;

  return Object.assign({}, b, {
    color: b.color.map(function (c, i) {
      return i < 3 ? Math.round(c + (WORN[w][i] - c) * k) : c;
    }),
  });
}

// A ruin's boxes with the lot's ground put back under them: the
// generator burns the lawn away with the plants (2D drew the tile's own
// grass under it; here a sloped lot's foundation would show), sooted as
// 2D's client/burnt sooted a yard.
var SOOT = [62, 58, 52];

function sooted(boxes, ruin) {
  var kept = new Set(ruin),
    ground = [];

  boxes.forEach(function (b) {
    if (kept.has(b) || !b.color || b.cuts || b.z0 > 0.01 || b.z1 > 2) return;
    if (b.x1 - b.x0 < 8 || b.y1 - b.y0 < 8) return;
    ground.push(
      Object.assign({}, b, {
        color: b.color.map(function (c, i) {
          return Math.round(c * 0.6 + SOOT[i] * 0.4);
        }),
      }),
    );
  });
  return ground.concat(ruin);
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
 * place on the footprint; stage (1, 2): as it goes up; ruin ("k", "s",
 * "b"): burnt down, by what it burns down to. Made once a look.
 */
export function lookModels(look, stage, ruin) {
  var key = lookKey(look) + "#" + (stage || 0) + (ruin || ""),
    made = LOOKS.get(key);

  if (made === undefined) {
    made = convert(lookBoxes(look, stage || 0, ruin || null));
    LOOKS.set(key, made);
  }
  return made;
}

var RUBBLE = new Map();

/**
 * The rubble of a house part (its name without the tile) or of a
 * building's look, on its tile i, j (unturned): the building come down as
 * 2D's generator has it (isobox ruined "c": a heap of what it was built
 * of in the stubs of its walls, what stood round it as it was), cut to
 * that tile - a tile's rubble is cleared on its own. One geometry for
 * every level; null where nothing of it lies on the tile.
 */
export function rubbleModel(of, sx, sy, i, j) {
  var name = typeof of === "string" ? of : lookKey(of),
    heap = RUBBLE.get(name);

  if (heap === undefined) {
    heap = {
      boxes:
        typeof of === "string"
          ? rubbleOf(partBoxes(name + "/0/0"))
          : lookBoxes(of, 0, "c"),
      tiles: new Map(),
    };
    RUBBLE.set(name, heap);
  }

  var key = j * 256 + i,
    made = heap.tiles.get(key);

  if (made === undefined) {
    var part = [];

    heap.boxes.forEach(function (b) {
      var c = clip(b, i * TILE, (i + 1) * TILE, j * TILE, (j + 1) * TILE);

      if (c !== null) part.push(c);
    });
    made = part.length === 0 ? null : convert(part)[0];
    if (made !== null && made.triangles === 0) made = null;
    heap.tiles.set(key, made);
  }
  return made;
}
