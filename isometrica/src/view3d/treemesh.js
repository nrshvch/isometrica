/**
 * The meshes of what grows and lies on the land, with no three about (the
 * page and the chunks' worker both make them): a chunk's trees, plants,
 * dead wood and stones, each the model of its code (plantmodels.js) where
 * core/ambient says (getTree, getRock) - and what stands in the way of
 * those in the buildings' own list: a tree planted, one knocked down by a
 * blast (treesOf). See trees.js, which draws them.
 */
import { reset, finish, writer, addTurned } from "shared/mesh";
import Terrain from "../core/terrain";
import Climate from "../core/climate";
import Rotation from "../core/rotation";
import BuildingClassCode from "../data/classcode";
import TREES from "../data/trees";
import Rocks from "../data/rocks";
import { CHUNK, STEP } from "./chunkmesh";
import { plantModel, MATERIAL } from "./plantmodels";

var ACROSS = Math.ceil(65536 / CHUNK),
  CORNERS = [0, 0, 0, 0];

// a chunk's nearest level is cut into SPLIT by SPLIT cells, each drawn at
// the first level or the second by how near it is (trees.js)
export var SPLIT = 3;

var CELL = CHUNK / SPLIT;

// a slope of one (a tile up a tile along) in a vertex's detail
export var SLOPE = 256;

// a tree's name (gen/trees) by its code, and a rock's by its; what lies
// follows the ground's slope, what stands stands
var NAME = new Map(),
  ROCK = Rocks.map(function (r) {
    return r.path.replace("gen/scenery/", "").replace(/^snow/, "");
  }),
  LIES = /log|stump|stone|pear/,
  // the kinds of the cold have snow on them whatever the climate says
  COLD = /^snow/;

TREES.TREES.forEach(function (t) {
  NAME.set(t.code, t.sprite);
});

/** A tree's model's name by its code, undefined for no tree. */
export function nameOf(code) {
  return NAME.get(code);
}

// the ways a tree goes over, along the tiles
var WAYS = { "x+": [1, 0], "x-": [-1, 0], "y+": [0, 1], "y-": [0, -1] };

/**
 * A tree `name` lying as it fell `way`: its nearest level's model,
 * over by `angle` (radians from standing) about its foot, on its trunk as
 * thick as that is (gen/trees felled), turned `turns` before it fell -
 * into writer w, its foot at x, y, z, the ground sloping sx, sz.
 */
export function felled(w, name, turns, way, angle, x, y, z, sx, sz) {
  var d = WAYS[way],
    m = plantModel(name, 0),
    v0 = w.v,
    // the way it lies: along the ground, however that slopes
    rise = Math.atan(d[0] * sx + d[1] * sz),
    over = Math.min(angle, Math.PI / 2 - rise),
    c = Math.cos(over),
    s = Math.sin(over),
    lift = ((m.foot + 1) / 32) * s;

  addTurned(w, m, 0, 0, 0, turns, 0, 0);
  for (var v = v0; v < w.v; v++) {
    var p = v * 3,
      along = w.positions[p] * d[0] + w.positions[p + 2] * d[1],
      side = w.positions[p + 2] * d[0] - w.positions[p] * d[1],
      up = w.positions[p + 1],
      a = along * c + up * s,
      h = up * c - along * s + lift;

    w.positions[p] = x + a * d[0] - side * d[1];
    w.positions[p + 1] = y + h;
    w.positions[p + 2] = z + a * d[1] + side * d[0];

    along = w.normals[p] * d[0] + w.normals[p + 2] * d[1];
    side = w.normals[p + 2] * d[0] - w.normals[p] * d[1];
    up = w.normals[p + 1];
    a = along * c + up * s;
    w.normals[p] = Math.round(a * d[0] - side * d[1]);
    w.normals[p + 1] = Math.round(up * c - along * s);
    w.normals[p + 2] = Math.round(a * d[1] + side * d[0]);
  }
}

/**
 * Model g into writer w: turned `turns` quarter turns, its foot at x, y, z
 * on ground sloping sx, sz (tiles up a tile along), `lies` the snow there
 * (0..1); lying: it follows the slope.
 */
export function plant(w, g, x, y, z, turns, lies, sx, sz, lying) {
  var v0 = w.v;

  addTurned(w, g, x, y, z, turns, 0, 0);
  if (lying && (sx !== 0 || sz !== 0))
    for (var v = v0; v < w.v; v++)
      w.positions[v * 3 + 1] +=
        (w.positions[v * 3] - x) * sx + (w.positions[v * 3 + 2] - z) * sz;
  dressed(w, v0, lies, sx, sz);
}

// what the shader reads of the vertices from v0 on (trees.js snowy,
// hillShaded): their material and the snow there, the slope they stand on
function dressed(w, v0, lies, sx, sz) {
  var d = w.details,
    snow = Math.round(Math.max(0, Math.min(1, lies)) * 255),
    gx = Math.round(sx * SLOPE),
    gz = Math.round(sz * SLOPE);

  for (var v = v0; v < w.v; v++) {
    var o = v * 4;

    d[o] = d[o] * 256 + snow;
    d[o + 2] = gx;
    d[o + 3] = gz;
  }
  w.detailed = true;
}

/** A model by itself, as the material reads it; lies: the snow on it. */
export function alone(g, lies) {
  var w = writer(g.vertices, g.indices.length);

  plant(w, g, 0, 0, 0, 0, lies, 0, 0, false);

  var out = finish(w);

  out.bounds = g.bounds;
  return out;
}

/** What tree lies on tile, knocked down by a blast (core/city): or null. */
export function fallenOn(b) {
  return b !== null && b.look && b.look.fallen ? b.look.fallen : null;
}

/**
 * What a tile has that is drawn here, into out: whether there is any.
 * out: {name, turns, way (lying: the way it fell, else null)}.
 */
export function plantOn(core, tile, out) {
  var b = core.buildingService.get(tile),
    code;

  out.way = null;
  if (b !== null) {
    var fallen = fallenOn(b);

    if (fallen !== null) {
      out.name = NAME.get(fallen.code);
      out.turns = fallen.world
        ? TREES.tileTurns(tile)
        : Rotation.turns(fallen.rotation);
      out.way = fallen.way;

      return out.name !== undefined;
    }
    if (b.data.classCode !== BuildingClassCode.tree) return false;
    out.name = NAME.get(b.data.buildingCode);
    out.turns = Rotation.turns(b.rotation);

    return out.name !== undefined;
  }
  code = core.envService.getTree(tile);
  if (code !== null) {
    out.name = NAME.get(code);
    out.turns = TREES.tileTurns(tile);

    return out.name !== undefined;
  }
  code = core.envService.getRock(tile);
  if (code === null) return false;
  out.name = ROCK[code];
  out.turns = 0;

  return true;
}

// a chunk's plants, found once and put down a level at a time: columns,
// by cell
var MOST = CHUNK * CHUNK,
  found = {
    n: 0,
    name: new Array(MOST),
    way: new Array(MOST),
    turns: new Uint8Array(MOST),
    x: new Uint8Array(MOST),
    y: new Uint8Array(MOST),
    high: new Float32Array(MOST),
    sx: new Float32Array(MOST),
    sz: new Float32Array(MOST),
    lies: new Float32Array(MOST),
  },
  ON = { name: "", turns: 0, way: null };

function find(core, cx, cy, i0, j0, size) {
  var F = found;

  F.n = 0;
  for (var j = j0; j < j0 + size; j++)
    for (var i = i0; i < i0 + size; i++) {
      var tx = cx + i,
        ty = cy + j,
        tile = Terrain.convertToIndex(tx, ty);

      if (!plantOn(core, tile, ON)) continue;

      var c = core.terrain.tileCorners(tile, CORNERS),
        n = F.n++;

      F.name[n] = ON.name;
      F.way[n] = ON.way;
      F.turns[n] = ON.turns;
      F.x[n] = i;
      F.y[n] = j;
      F.high[n] = ((c[0] + c[1] + c[2] + c[3]) / 4) * STEP;
      F.sx[n] = ((c[1] + c[3] - c[0] - c[2]) / 2) * STEP;
      F.sz[n] = ((c[2] + c[3] - c[0] - c[1]) / 2) * STEP;
      F.lies[n] = COLD.test(ON.name) ? 0.85 : Climate.snowAt(tx, ty);
    }
}

function put(w, k) {
  var F = found;

  for (var n = 0; n < F.n; n++) {
    var name = F.name[n],
      v0 = w.v;

    if (F.way[n] !== null) {
      felled(
        w,
        name,
        F.turns[n],
        F.way[n],
        Math.PI / 2,
        F.x[n] + 0.5,
        F.high[n],
        F.y[n] + 0.5,
        F.sx[n],
        F.sz[n],
      );
      dressed(w, v0, F.lies[n], F.sx[n], F.sz[n]);
      continue;
    }
    plant(
      w,
      plantModel(name, k),
      F.x[n] + 0.5,
      F.high[n],
      F.y[n] + 0.5,
      F.turns[n],
      F.lies[n],
      F.sx[n],
      F.sz[n],
      LIES.test(name),
    );
  }
}

/**
 * Chunk key's plants and stones at level k (0, 1, 2) of the world `core`
 * through writer w: the geometry (shared/mesh), or null with none;
 * count[0] how many. Level 0 holds both the first two, by cell: its
 * `cells`, where each cell's indices start at the first level, then each's
 * at the second, and the end of all.
 */
export function treesOf(core, key, k, w, count) {
  var cx = (key % ACROSS) * CHUNK,
    cy = ((key / ACROSS) | 0) * CHUNK,
    cells = null,
    all = 0,
    c;

  reset(w);
  if (k > 0) {
    find(core, cx, cy, 0, 0, CHUNK);
    all = found.n;
    put(w, k);
  } else {
    var rest = CELLS;

    reset(rest);
    cells = new Uint32Array(SPLIT * SPLIT * 2 + 1);
    // the second level apart, after all of the first
    for (c = 0; c < SPLIT * SPLIT; c++) {
      find(core, cx, cy, (c % SPLIT) * CELL, ((c / SPLIT) | 0) * CELL, CELL);
      all += found.n;
      cells[c] = w.t;
      put(w, 0);
      cells[SPLIT * SPLIT + c] = rest.t;
      put(rest, 1);
    }
    for (c = 0; c < SPLIT * SPLIT; c++) cells[SPLIT * SPLIT + c] += w.t;
    if (rest.t > 0) addTurned(w, finish(rest), 0, 0, 0, 0, 0, 0);
    cells[SPLIT * SPLIT * 2] = w.t;
  }
  count[0] = all;
  if (w.t === 0) return null;

  var g = finish(w);

  if (cells !== null) g.cells = cells;
  return g;
}

var CELLS = writer(1 << 12, 1 << 13);

export { MATERIAL };
