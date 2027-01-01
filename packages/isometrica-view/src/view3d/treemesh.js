/**
 * The meshes of what grows and lies on the land, with no three about (the
 * page and the chunks' worker both make them): a chunk's trees, plants,
 * dead wood and stones, each the model of its code (plantmodels.js) where
 * core/ambient says (getTree, getRock) - and what stands in the way of
 * those in the buildings' own list: a tree planted, one knocked down by a
 * blast (treesOf). See trees.js, which draws them.
 */
import { reset, finish, room, writer, addTurned } from "shared/mesh";
import Terrain from "isometrica/core/terrain";
import Climate from "isometrica/core/climate";
import Rotation from "isometrica/core/rotation";
import BuildingClassCode from "isometrica/data/classcode";
import TREES from "isometrica/data/trees";
import Rocks from "isometrica/data/rocks";
import { CHUNK, STEP } from "./chunkmesh";
import { castModel, plantModel, wholeModel, MATERIAL } from "./plantmodels";

var ACROSS = Math.ceil(65536 / CHUNK),
  CORNERS = [0, 0, 0, 0],
  LAID = [0, 0, 0];

// a chunk's nearest level is cut into SPLIT by SPLIT cells, each drawn at
// the first level or the second by how near it is (trees.js)
export var SPLIT = 3;

var CELL = CHUNK / SPLIT;

// a chunk's vertices are whole numbers of these, tiles: 2 bytes each, not 4
export var UNIT = 1 / 256;

// a slope of one (a tile up a tile along) in a vertex's detail
export var SLOPE = 256;

// a tree's name (gen/trees) by its code, and a rock's by its; what lies
// follows the ground's slope, what stands stands
var NAME = new Map(),
  ROCK = Rocks.map(function (r) {
    return r.path.replace("gen/scenery/", "").replace(/^snow/, "");
  }),
  LIES = /log|stump|stone|pear/,
  STONE = /stone/,
  SPRUCES = /^spruce/,
  // the kinds of the cold have snow on them whatever the climate says
  COLD = /^snow/;

TREES.TREES.forEach(function (t) {
  NAME.set(t.code, t.sprite);
});

// what a name says of its plant, read once a name: it lies, is stones, a
// spruce, of the cold
var KINDS = new Map(),
  LYING = 1,
  STONES = 2,
  SPRUCE = 4,
  SNOWY = 8;

// @hot every plant of a chunk put down
function kindOf(name) {
  var kind = KINDS.get(name);

  if (kind === undefined) {
    kind =
      (LIES.test(name) ? LYING : 0) |
      (STONE.test(name) ? STONES : 0) |
      (SPRUCES.test(name) ? SPRUCE : 0) |
      (COLD.test(name) ? SNOWY : 0);
    KINDS.set(name, kind);
  }
  return kind;
}

/** A tree's model's name by its code, undefined for no tree. */
export function nameOf(code) {
  return NAME.get(code);
}

/** A rock's by its. */
export function rockOf(code) {
  return ROCK[code];
}

/** The snow on a plant `name` of tile tx, ty, 0..1. */
export function snowOn(name, tx, ty) {
  return kindOf(name) & SNOWY ? 0.85 : Climate.snowAt(tx, ty);
}

/** Whether a plant lies on the ground, however that slopes. */
export function lies(name) {
  return LIES.test(name);
}

/**
 * How high the ground is at x, y (the middle of tile x, y is x, y), tiles:
 * between its tile's corners, as it is drawn.
 */
export function groundAt(terrain, x, y) {
  var ix = Math.floor(x + 0.5),
    iy = Math.floor(y + 0.5),
    fx = x + 0.5 - ix,
    fy = y + 0.5 - iy,
    c = terrain.tileCorners(Terrain.convertToIndex(ix, iy), CORNERS);

  return (
    ((c[0] * (1 - fx) + c[1] * fx) * (1 - fy) +
      (c[2] * (1 - fx) + c[3] * fx) * fy) *
    STEP
  );
}

/** How a tile's ground lies, into out: its middle's height, its slope (tiles). */
export function lie(terrain, tile, out) {
  var c = terrain.tileCorners(tile, CORNERS);

  out[0] = ((c[0] + c[1] + c[2] + c[3]) / 4) * STEP;
  out[1] = ((c[1] + c[3] - c[0] - c[2]) / 2) * STEP;
  out[2] = ((c[2] + c[3] - c[0] - c[1]) / 2) * STEP;

  return out;
}

// the ways a tree goes over, along the tiles
var WAYS = { "x+": [1, 0], "x-": [-1, 0], "y+": [0, 1], "y-": [0, -1] };

/**
 * A tree `name` lying as it fell `way`: its whole model,
 * over by `angle` (radians from standing) about its foot, on its trunk as
 * thick as that is (gen/trees felled), turned `turns` before it fell -
 * into writer w, its foot at x, y, z, the ground sloping sx, sz.
 */
// @hot a chunk's plants meshed: every tree lying of them
export function felled(w, name, turns, way, angle, x, y, z, sx, sz) {
  var d = WAYS[way],
    m = wholeModel(name),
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
// @hot a chunk's plants meshed: every one of them, a level
export function plant(w, g, x, y, z, turns, lies, sx, sz, lying) {
  var v0 = w.v;

  addTurned(w, g, x, y, z, turns, 0, 0);
  if (lying && (sx !== 0 || sz !== 0))
    for (var v = v0; v < w.v; v++)
      w.positions[v * 3 + 1] +=
        (w.positions[v * 3] - x) * sx + (w.positions[v * 3 + 2] - z) * sz;
  dressed(w, v0, lies, sx, sz);
}

/** The vertices from v0 on without their detail (shared/mesh's none). */
export function plain(w, v0, detailed) {
  for (var v = v0; v < w.v; v++) {
    w.details.fill(0, v * 4, v * 4 + 4);
    w.details[v * 4 + 2] = -1;
  }
  w.detailed = detailed;
}

/**
 * What the shader reads of the vertices from v0 on (trees.js snowy,
 * hillShaded): their material and the snow there, the slope they stand on.
 */
// @hot a chunk's plants meshed: every one of them, a level
export function dressed(w, v0, lies, sx, sz) {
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

/** What tree lies on tile, knocked down by a blast (core/blast): or null. */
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

/**
 * A planted tree by its code - or, look: what is kept of one knocked down,
 * that - as it stands on tile, into writer w, its place taken from ox, oy
 * (tiles), for a ghost of one (buildings.js standing): false for no tree.
 * Its colours alone: a ghost's material knows nothing of a plant's detail.
 */
export function plantedAt(w, terrain, code, look, tile, rotation, ox, oy) {
  var fallen = (look && look.fallen) || null,
    name = NAME.get(fallen ? fallen.code : code),
    at = lie(terrain, tile, LAID),
    x = Terrain.extractX(tile) - ox + 0.5,
    z = Terrain.extractY(tile) - oy + 0.5,
    y = at[0],
    sx = at[1],
    sz = at[2],
    v0 = w.v,
    was = w.detailed;

  if (name === undefined) return false;
  if (fallen)
    felled(
      w,
      name,
      fallen.world ? TREES.tileTurns(tile) : Rotation.turns(fallen.rotation),
      fallen.way,
      Math.PI / 2,
      x,
      y,
      z,
      sx,
      sz,
    );
  else
    plant(w, plantModel(name, 0), x, y, z, Rotation.turns(rotation), 0, 0, 0);
  plain(w, v0, was);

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

function find(core, cx, cy, i0, j0, size, except) {
  var F = found;

  F.n = 0;
  for (var j = j0; j < j0 + size; j++)
    for (var i = i0; i < i0 + size; i++) {
      var tx = cx + i,
        ty = cy + j,
        tile = Terrain.convertToIndex(tx, ty);

      if (except && except.has(tile)) continue;
      if (!plantOn(core, tile, ON)) continue;

      var at = lie(core.terrain, tile, LAID),
        n = F.n++;

      F.name[n] = ON.name;
      F.way[n] = ON.way;
      F.turns[n] = ON.turns;
      F.x[n] = i;
      F.y[n] = j;
      F.high[n] = at[0];
      F.sx[n] = at[1];
      F.sz[n] = at[2];
      F.lies[n] = snowOn(ON.name, tx, ty);
    }
}

// how much of its size what casts for a plant is: within it, or it would
// darken its own faces (a spruce's tiers are its own)
var SLIM = 0.84;

// @hot a chunk's plants meshed: every one that casts, a level
function slimmed(w, v0, x, y, z) {
  for (var v = v0; v < w.v; v++) {
    var p = v * 3;

    w.positions[p] = x + (w.positions[p] - x) * SLIM;
    w.positions[p + 1] = y + (w.positions[p + 1] - y) * 0.94;
    w.positions[p + 2] = z + (w.positions[p + 2] - z) * SLIM;
  }
}

// what was found at level k; casting: what casts for it there instead
// @hot a chunk's plants meshed: every one of them, a level
function put(w, k, casting) {
  var F = found;

  for (var n = 0; n < F.n; n++) {
    var name = F.name[n],
      kind = kindOf(name),
      v0 = w.v,
      model;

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
    // (a heap's dark sides are what its stones cast on one another: till they
    // are a few pixels)
    model = casting
      ? castModel(name, k > (kind & STONES ? 2 : 1))
      : plantModel(name, k);
    if (model === null) continue;
    plant(
      w,
      model,
      F.x[n] + 0.5,
      F.high[n],
      F.y[n] + 0.5,
      F.turns[n],
      F.lies[n],
      F.sx[n],
      F.sz[n],
      (kind & LYING) !== 0,
    );
    if (casting && !(kind & SPRUCE))
      slimmed(w, v0, F.x[n] + 0.5, F.high[n], F.y[n] + 0.5);
  }
}

/**
 * Chunk key's plants and stones at level k (0 to 3) of the world `core`
 * through writer w: the geometry (shared/mesh), or null with none;
 * count[0] how many. A level holds after its own what casts for it
 * (castModel): `cast`, where those indices start. Level 0 holds the first
 * two levels and the second's casting, by cell: its `cells`, where each cell's
 * indices start at the first level, then each's at the second, then each's
 * casting, and the end of all. except: {has(tile)} the tiles whose plants
 * someone else draws (view/fells). Its positions are in UNITs.
 */
export function treesOf(core, key, k, w, count, except) {
  var cx = (key % ACROSS) * CHUNK,
    cy = ((key / ACROSS) | 0) * CHUNK,
    cells = null,
    cast = -1,
    // where the corners that only cast start
    seen = 0,
    all = 0,
    c;

  reset(w);
  if (k > 0) {
    find(core, cx, cy, 0, 0, CHUNK, except);
    all = found.n;
    put(w, k, false);
    cast = w.t;
    seen = w.v;
    put(w, k, true);
  } else {
    var n = SPLIT * SPLIT,
      rest = CELLS;

    cells = new Uint32Array(n * 3 + 1);
    reset(rest[0]);
    reset(rest[1]);
    for (c = 0; c < n; c++) {
      find(
        core,
        cx,
        cy,
        (c % SPLIT) * CELL,
        ((c / SPLIT) | 0) * CELL,
        CELL,
        except,
      );
      all += found.n;
      cells[c] = w.t;
      put(w, 0, false);
      cells[n + c] = rest[0].t;
      put(rest[0], 1, false);
      cells[n * 2 + c] = rest[1].t;
      put(rest[1], 1, true);
    }
    seen = w.v + rest[0].v;
    // each lot after all of the one before
    for (var l = 0; l < 2; l++) {
      for (c = 0; c < n; c++) cells[n * (l + 1) + c] += w.t;
      if (rest[l].t > 0) after(w, rest[l]);
    }
    cells[n * 3] = w.t;
  }
  count[0] = all;
  if (w.t === 0) return null;

  // the writer's geometry (shared/mesh finish), each array made once, as long
  // as it is kept. What only casts is where it is and no more (a shadow's
  // draw reads nothing else): the rest of a corner is over two thirds of its
  // bytes
  var kept = Math.min(seen, w.v),
    indices = w.v <= 65536 ? new Uint16Array(w.t) : new Uint32Array(w.t),
    g = {
      positions: wholes(w.positions, w.v * 3),
      normals: w.normals.slice(0, kept * 3),
      colors: w.colors.slice(0, kept * 3),
      indices: indices,
      vertices: w.v,
      triangles: w.t / 3,
    };

  if (w.detailed) g.details = w.details.slice(0, kept * 4);
  for (var i = 0; i < w.t; i++) indices[i] = w.indices[i];
  if (cells !== null) g.cells = cells;
  if (cast >= 0) g.cast = cast;
  return g;
}

// the first n of positions p in UNITs
function wholes(p, n) {
  var out = new Int16Array(n);

  for (var i = 0; i < n; i++) out[i] = Math.round(p[i] / UNIT);

  return out;
}

// writer src's geometry after w's, where it is: what addTurned makes of it
// finished, unturned, with no copy of it made between
// @hot a chunk's nearest plants meshed: every vertex of its second level
function after(w, src) {
  var n = src.v,
    count = src.t,
    v0 = w.v,
    t0 = w.t,
    i;

  room(w, n, count);

  var sp = src.positions,
    sn = src.normals,
    sc = src.colors,
    sd = src.details,
    si = src.indices,
    wp = w.positions,
    wn = w.normals,
    wc = w.colors,
    wd = w.details,
    wi = w.indices,
    o = v0 * 3;

  for (i = 0; i < n * 3; i++) {
    // (0 + : a -0 comes out 0, as it did turned)
    wp[o + i] = 0 + sp[i];
    wn[o + i] = sn[i];
    wc[o + i] = sc[i];
  }
  for (i = 0; i < n; i++) wd[(v0 + i) * 4 + 2] = -1;
  if (src.detailed) {
    for (i = 0; i < n * 4; i++) wd[v0 * 4 + i] = sd[i];
    w.detailed = true;
  }
  for (i = 0; i < count; i++) wi[t0 + i] = v0 + si[i];
  w.v = v0 + n;
  w.t = t0 + count;
}

var CELLS = [writer(1 << 12, 1 << 13), writer(1 << 12, 1 << 13)];

export { MATERIAL };
