/**
 * A chunk of the world's ground as numbers, with no three about - the
 * page and the chunks' worker (world.worker.js) both make it: its tiles'
 * corners gathered from a world, meshed smooth (shared/mesh ground), the
 * water over it, and its texels of the ground's map (what each tile is:
 * ground.js reads them in its shaders). All of it typed arrays, to hand
 * from a thread to another without a copy. See ground.js, which draws it.
 */
import { ground, writer, reset, finish, addQuad, bytesOf } from "shared/mesh";
import Terrain from "isometrica/core/terrain";
import Climate from "isometrica/core/climate";
import { rockOf } from "isometrica/shared/gen/slopes";
import BuildingClassCode from "isometrica/data/classcode";
import { fieldOf } from "./fieldmesh";

// tiles a chunk a side (go3d/knowledge/threejs.md: ground and buildings on
// one grid); a step of height in tiles (city-data.md, Units)
export var CHUNK = 48,
  STEP = 0.25;

// chunks across the world (65536 tiles)
export var ACROSS = Math.ceil(65536 / CHUNK),
  // a chunk's corners and colours with a tile's margin round it, so walls
  // and normals on its edges see the neighbours (shared/mesh ground)
  SIDE = CHUNK + 2,
  // a chunk's texels a side: its tiles with the margin, and the grid
  // points past the last (the waterline's curve there)
  TEXELS = SIDE + 1,
  // how high a chunk not yet meshed may reach, steps
  LOW = -64;

// a texel (4 bytes a tile): r the land's kind (3 bits), a road on it
// (ROAD), the water's kind (2 bits from bit 4), grass coming up over the
// earth (GROWING); g how much snow lies (core/climate
// snowAt); b the height of the tile's grid point over the sea
// (HIGH_SCALE); a what of it is this chunk's to say: all (TILE), the
// height alone (POINT), nothing (a tile off the world)
export var ROAD = 8,
  GROWING = 64,
  TILE = 255,
  POINT = 128;

// the kinds of land in the map's order, and the water's: the shallows,
// deep water, ice
export var GRASS = 0,
  SNOW = 3,
  ROCK = 4,
  BED = 5,
  EARTH = 6,
  SANDROCK = 7,
  DEEP = 1,
  ICE = 2;

var KIND = { grass: GRASS, savannah: 1, sand_dunes: 2, snow: SNOW };

// the map's b: a grid point's height over the sea, steps, from
// -HIGH_UNDER, HIGH_SCALE to a step
export var HIGH_SCALE = 8,
  HIGH_UNDER = 4;

// the water's level in steps, and how far up a shore it is drawn (2D's
// SHORE.water of a step)
export var SEA = 0,
  SHORE_WATER = 0.3;

// how far a chunk's skirt hangs under its edge, world units: a stand-in's
// edge and the ground's beside it stood up to 9 steps apart where measured
export var SKIRT = 4;

// and how far inside the chunk's edge it hangs, tiles: more than the depth
// buffer tells apart at the furthest zoom, so a wall on the edge hides it
export var BACK = 0.125;

var LIFT = SHORE_WATER * STEP,
  // how far round a tile `rocky` reads the ground, tiles
  ROCK_REACH = 3;

var CORNERS = [0, 0, 0, 0],
  // one chunk's corners with its margin, and what the mesher shares out to
  // its vertices as a colour (snow, a wood's floor, dry land): reused
  corners = new Float32Array(SIDE * SIDE * 4),
  colours = new Uint8Array(SIDE * SIDE * 3),
  waterWriter = writer(1024, 1536);

/**
 * What tile x, y is, corners c: its texel into out at o, and what its
 * vertices share into colours at p.
 */
function tileOf(core, x, y, c, out, o, colours, p) {
  var a = c[0],
    b = c[1],
    d = c[2],
    e = c[3],
    top = Math.max(a, b, d, e),
    zone = Climate.zoneAt(x, y),
    snow = Math.round(Climate.snowAt(x, y) * 255),
    tile = Terrain.convertToIndex(x, y),
    built = core.buildingService.get(tile),
    dry = zone.id === "desert" || zone.id === "savannah",
    land,
    wood = 0;

  if (top <= SEA) land = BED;
  else {
    land = KIND[zone.ground];
    if (land === undefined) land = GRASS;
    var earth = earthOf(core.terrain, tile, x, y, land === GRASS);

    if (earth > 0) land = earth;
    else if (
      // the steepest ground bare rock (2D's steepRock), an edge of the
      // tile rising over a step
      (Math.abs(a - b) > 1 ||
        Math.abs(b - e) > 1 ||
        Math.abs(e - d) > 1 ||
        Math.abs(d - a) > 1) &&
      rocky(core.terrain, x, y, zone)
    )
      land = dry ? SANDROCK : ROCK;
    else if (
      land === GRASS &&
      built === null &&
      core.envService.getTree(tile) !== null
    )
      wood = 255;
  }
  if (built !== null && built.data.classCode === BuildingClassCode.road)
    land |= ROAD;

  out[o] =
    land | ((zone.water === "ice" ? ICE : top <= SEA - 1 ? DEEP : 0) << 4);
  out[o + 1] = snow;
  out[o + 2] = highOf(a);
  out[o + 3] = TILE;
  colours[p] = snow;
  colours[p + 1] = wood;
  colours[p + 2] = dry ? 255 : 0;
}

// a grid point's height as the map's b
function highOf(h) {
  return Math.max(
    0,
    Math.min(255, Math.round((h - SEA + HIGH_UNDER) * HIGH_SCALE)),
  );
}

/**
 * Whether steep tile x, y is bare rock (2D's client/terrain steepRock): by
 * how steep the ground is round it - its rise a tile over five tiles each
 * way - eased in and dithered (shared/gen/slopes rockOf); snow lies on all
 * but the steepest.
 */
function rocky(t, x, y, zone) {
  var p = Terrain.convertToIndex(x, y),
    dy = Terrain.convertToIndex(x, y + 1) - p,
    gx =
      (t.getGridPointHeight(p + 3) +
        t.getGridPointHeight(p + 3 + dy) -
        t.getGridPointHeight(p - 2) -
        t.getGridPointHeight(p - 2 + dy)) /
      10,
    gy =
      (t.getGridPointHeight(p + 3 * dy) +
        t.getGridPointHeight(p + 1 + 3 * dy) -
        t.getGridPointHeight(p - 2 * dy) -
        t.getGridPointHeight(p + 1 - 2 * dy)) /
      10,
    s = Math.sqrt(gx * gx + gy * gy) - (zone.ground === "snow" ? 0.5 : 0),
    k = rockOf(s, hash(x >> 2, y >> 2));

  return k > 0 && k >= hash(x, y);
}

// 2D's tileHash: 0..1 for a tile, always the same for it
function hash(x, y) {
  var h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ 0x6a09e667;

  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);

  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// 2D's share of the while the grass takes to grow back that the earth
// lies bare (client/terrain BARE_SHARE, BARE_JITTER)
var BARE_SHARE = 0.4,
  BARE_JITTER = 0.25;

/**
 * The earth tile x, y was cleared down to, as its texel says it (2D's
 * client/terrain groundOf): EARTH lying bare, EARTH | GROWING with the grass
 * coming up over it - on grass land, green - or 0: none, grown over, or
 * still waiting for the bulldozer.
 */
export function earthOf(terrain, tile, x, y, green) {
  if (typeof terrain.bareFor !== "function") return 0;

  var t = terrain.bareFor(tile);

  if (t < 0 || terrain.beingCleared(tile)) return 0;
  if (t < Terrain.REGROWS * (BARE_SHARE + BARE_JITTER * (hash(x, y) - 0.5)))
    return EARTH;

  return green ? EARTH | GROWING : 0;
}

/**
 * Chunk key of the world `core` as it is now: {key, ground, water, texels,
 * tops, bytes} - the ground's geometry (shared/mesh), the water's or null,
 * its TEXELS x TEXELS texels from tile (cx * CHUNK - 1, cy * CHUNK - 1).
 * Arrays of its own: the caller's to keep or to hand on (buffersOf).
 */
export function chunkOf(core, key) {
  var terrain = core.terrain,
    cx = key % ACROSS,
    cy = (key / ACROSS) | 0,
    x0 = cx * CHUNK - 1,
    y0 = cy * CHUNK - 1,
    texels = new Uint8Array(TEXELS * TEXELS * 4),
    i,
    j;

  for (j = 0; j < SIDE; j++) {
    for (i = 0; i < SIDE; i++) {
      var x = x0 + i,
        y = y0 + j,
        k = j * SIDE + i;

      if (x < 0 || y < 0 || x > 0xffff || y > 0xffff) {
        corners[k * 4] = corners[k * 4 + 1] = LOW;
        corners[k * 4 + 2] = corners[k * 4 + 3] = LOW;
        colours[k * 3] = colours[k * 3 + 1] = colours[k * 3 + 2] = 0;
        continue;
      }
      terrain.tileCorners(Terrain.convertToIndex(x, y), CORNERS);
      corners[k * 4] = CORNERS[0];
      corners[k * 4 + 1] = CORNERS[1];
      corners[k * 4 + 2] = CORNERS[2];
      corners[k * 4 + 3] = CORNERS[3];
      tileOf(core, x, y, CORNERS, texels, (j * TEXELS + i) * 4, colours, k * 3);
    }
    // the grid point past the row's end, for the waterline's curve there
    high(terrain, texels, x0 + SIDE, y0 + j, j * TEXELS + SIDE);
  }
  // and the row of them past the last
  for (i = 0; i <= SIDE; i++)
    high(terrain, texels, x0 + i, y0 + SIDE, SIDE * TEXELS + i);

  var w = Math.min(CHUNK, 65536 - cx * CHUNK),
    h = Math.min(CHUNK, 65536 - cy * CHUNK),
    rock = fieldOf(core, x0 + 1, y0 + 1, w, h, colours),
    g;

  if (rock !== null) g = whole(rock);
  else {
    g = ground({
      corners: corners,
      colours: colours,
      cols: SIDE,
      rows: SIDE,
      x: 1,
      y: 1,
      w: w,
      h: h,
      scale: STEP,
      smooth: true,
    });
    // (beside anything dug a chunk is out of the field)
    g = skirted(g, w, h);
  }

  var water = waterOf(w, h);

  return {
    key: key,
    ground: g,
    water: water,
    texels: texels,
    bytes:
      bytesOf(g) + (water === null ? 0 : bytesOf(water)) + texels.byteLength,
  };
}

// a rock's skin as a chunk's ground: all of it but its skirt casts (castmap.js)
// - none where the walls are only near it, in the next chunk
function whole(g) {
  g.tops = g.vertices;
  g.walls = g.walled === false ? g.cast : 0;
  g.walled = g.cast - g.walls;
  g.skirt = g.hem;

  return g;
}

// the height, steps, of the top of the tile whose corners start at k, at
// u, v across it (0..1): the two triangles shared/mesh's smooth ground
// splits it into
// @hot a chunk's ground meshed: every vertex of its skirt
function topAt(k, u, v) {
  var a = corners[k],
    b = corners[k + 1],
    c = corners[k + 2],
    d = corners[k + 3];

  if (a + d === b + c || Math.abs(a - d) > Math.abs(b - c))
    return u + v <= 1
      ? a + u * (b - a) + v * (c - a)
      : d + (1 - u) * (c - d) + (1 - v) * (b - d);

  return v >= u ? a + v * (c - a) + u * (d - c) : a + u * (b - a) + v * (d - b);
}

// skirted's own: the tops on the chunk's edge by grid point, a top for each
// height there (four at most: the tiles round a point) under the point and
// height as one number, and the arrays being filled with where the next
// vertex and index go
var EDGE = CHUNK + 1,
  edgeTop = new Int32Array(EDGE * EDGE * 4),
  edgeKey = new Float64Array(EDGE * EDGE * 4),
  hung = {
    g: null,
    positions: null,
    normals: null,
    colors: null,
    indices: null,
    v: 0,
    t: 0,
  };

// the top at grid point x, z that stands `high` steps: its vertex, or -1
// @hot a chunk's ground meshed: every vertex of its skirt
function edgeAt(x, z, high) {
  var s = (z * EDGE + x) * 4,
    key = (z * SIDE + x) * 4096 + high;

  for (var r = 0; r < 4 && edgeTop[s + r] >= 0; r++)
    if (edgeKey[s + r] === key) return edgeTop[s + r];

  return -1;
}

// whether the top of the tile whose corners start at k is two planes
// @hot a chunk's ground meshed: every tile on its edge
function twisted(k) {
  return corners[k] + corners[k + 3] !== corners[k + 1] + corners[k + 2];
}

// under the edge of tile i, j from its corner a to its corner b; far: the
// edge is the tile's far one (u or v 1)
// @hot a chunk's ground meshed: every tile on its edge
function hang(i, j, a, b, far) {
  var H = hung,
    g = H.g,
    positions = H.positions,
    normals = H.normals,
    colors = H.colors,
    indices = H.indices,
    v = H.v,
    t = H.t,
    k = ((j + 1) * SIDE + i + 1) * 4,
    along = b - a === 1,
    back = far ? 1 - BACK : BACK,
    // where the line BACK inside crosses the top's diagonal
    split =
      Math.abs(corners[k] - corners[k + 3]) >
        Math.abs(corners[k + 1] - corners[k + 2]) !==
      far
        ? 1 - BACK
        : BACK,
    count = twisted(k) ? 3 : 2,
    first = v;

  for (var q = 0; q < count * 2; q++) {
    var m = q % count,
      f = m === 0 ? 0 : m === count - 1 ? 1 : split,
      tu = along ? f : back,
      tv = along ? back : f,
      near = f < 0.5 ? a : b,
      from = edgeAt(i + (near & 1), j + (near >> 1), corners[k + near]),
      p = v * 3;

    positions[p] = i + tu;
    positions[p + 1] = topAt(k, tu, tv) * STEP;
    if (q >= count) positions[p + 1] -= SKIRT;
    positions[p + 2] = j + tv;
    if (from < 0) normals[p + 1] = 32767;
    else
      for (var c = 0; c < 3; c++) {
        normals[p + c] = g.normals[from * 3 + c];
        colors[p + c] = g.colors[from * 3 + c];
      }
    v++;
  }
  // facing out: the north and east edges' run the other way round
  for (m = 0; m < count - 1; m++) {
    var o = first + m,
      turn = along === far;

    indices[t++] = o;
    indices[t++] = turn ? o + count : o + 1;
    indices[t++] = turn ? o + 1 : o + count;
    indices[t++] = o + 1;
    indices[t++] = turn ? o + count : o + count + 1;
    indices[t++] = turn ? o + count + 1 : o + count;
  }
  H.v = v;
  H.t = t;
}

// g, the chunk gathered last (w by h tiles), with a skirt hung under its
// edge: beside a chunk that is still its stand-in (roughOf) the two edges
// stand apart, and whichever is the higher closes the slit with its own
// skirt. It hangs SKIRT down from the tops themselves, BACK inside the
// edge - behind a cliff's wall on the edge and under the ground, never in
// a wall's plane - lit and coloured as the edge's tops. 4 vertices an
// edge tile, 6 where its top is two planes. Its arrays made once, as long
// as they come out.
function skirted(g, w, h) {
  var v = g.vertices,
    t = g.triangles * 3,
    more = 0,
    i,
    j;

  // how many of the edge's tiles (a corner's counted for both its edges)
  // have a top of two planes: 2 vertices and 6 indices more each
  for (i = 0; i < w; i++) {
    if (twisted((SIDE + i + 1) * 4)) more++;
    if (twisted((h * SIDE + i + 1) * 4)) more++;
  }
  for (j = 0; j < h; j++) {
    if (twisted(((j + 1) * SIDE + 1) * 4)) more++;
    if (twisted(((j + 1) * SIDE + w) * 4)) more++;
  }

  var n = 2 * (w + h),
    vertices = v + n * 4 + more * 2,
    count = t + n * 6 + more * 6,
    positions = new Float32Array(vertices * 3),
    normals = new Int16Array(vertices * 3),
    colors = new Uint8Array(vertices * 3),
    indices =
      vertices <= 65535 ? new Uint16Array(count) : new Uint32Array(count),
    H = hung;

  positions.set(g.positions);
  normals.set(g.normals);
  colors.set(g.colors);
  indices.set(g.indices);

  // the tops on the edge, by where they are: z, x and height
  edgeTop.fill(-1);
  for (var e = 0; e < g.tops; e++) {
    var ex = g.positions[e * 3],
      ez = g.positions[e * 3 + 2];

    if (ex === 0 || ex === w || ez === 0 || ez === h) {
      var at = (ez * SIDE + ex) * 4096 + g.positions[e * 3 + 1] / STEP,
        s = (ez * EDGE + ex) * 4,
        r = 0;

      while (r < 3 && edgeTop[s + r] >= 0 && edgeKey[s + r] !== at) r++;
      edgeTop[s + r] = e;
      edgeKey[s + r] = at;
    }
  }

  H.g = g;
  H.positions = positions;
  H.normals = normals;
  H.colors = colors;
  H.indices = indices;
  H.v = v;
  H.t = t;
  for (i = 0; i < w; i++) {
    hang(i, 0, 0, 1, false);
    hang(i, h - 1, 2, 3, true);
  }
  for (j = 0; j < h; j++) {
    hang(0, j, 0, 2, false);
    hang(w - 1, j, 1, 3, true);
  }
  v = H.v;
  t = H.t;
  H.g = H.positions = H.normals = H.colors = H.indices = null;

  return {
    positions: positions,
    normals: normals,
    colors: colors,
    indices: indices,
    vertices: v,
    triangles: t / 3,
    tops: g.tops,
    // the walls' indices: the first and how many (the skirt's follow)
    walls: g.walls,
    walled: g.triangles * 3 - g.walls,
    // the first of the skirt's vertices
    skirt: g.vertices,
  };
}

// the height of grid point x, y alone into texel k (the tile's there is
// another chunk's to say)
function high(terrain, texels, x, y, k) {
  if (x < 0 || y < 0 || x > 0xffff || y > 0xffff) return;
  terrain.tileCorners(Terrain.convertToIndex(x, y), CORNERS);
  texels[k * 4 + 2] = highOf(CORNERS[0]);
  texels[k * 4 + 3] = POINT;
}

// the water over the chunk gathered last: per row, runs of tiles with
// ground under its level as one quad each
function waterOf(w, h) {
  var out = waterWriter,
    // a little over the bed lying at its level, so the two never fight
    level = SEA * STEP + LIFT,
    i,
    j;

  reset(out);
  for (j = 0; j < h; j++)
    for (i = 0; i < w; i++) {
      if (!under((j + 1) * SIDE + i + 1)) continue;

      var i0 = i;

      while (i + 1 < w && under((j + 1) * SIDE + i + 2)) i++;
      addQuad(
        out,
        i0,
        level,
        j,
        i0,
        level,
        j + 1,
        i + 1,
        level,
        j + 1,
        i + 1,
        level,
        j,
        58,
        96,
        140,
      );
    }

  return out.t > 0 ? finish(out) : null;
}

// whether the tile at k of the chunk's corners is water or a shore the
// water comes up (a corner at its level or under)
function under(k) {
  return (
    Math.min(
      corners[k * 4],
      corners[k * 4 + 1],
      corners[k * 4 + 2],
      corners[k * 4 + 3],
    ) <= SEA
  );
}

// a stand-in's cells: tiles a side, cells and grid points across (a
// height is 15-35 us: 49 a chunk, the edges' shared with the chunks
// beside it)
var CELL = 8,
  CELLS = CHUNK / CELL,
  LATTICE = CELLS + 1,
  heights = new Float32Array(LATTICE * LATTICE),
  snows = new Uint8Array(LATTICE * LATTICE),
  lands = new Uint8Array(LATTICE * LATTICE),
  dries = new Uint8Array(LATTICE * LATTICE);

// the Earth's unshaped heights lately read, by grid point: chunks side by
// side share their edges' (a height is 15-35 us), and a chunk stood in
// again has all of its own
var roughs = new Map(),
  roughsOf = null,
  ROUGHS = 8192;

function roughAt(terrain, x, y) {
  var p = (y << 16) ^ x,
    h = terrain.shapedHeight(p);

  // shaped by the player: the world's own
  if (h !== undefined) return h;
  if (roughsOf !== terrain) {
    roughs.clear();
    roughsOf = terrain;
  }
  h = roughs.get(p);
  if (h === undefined) {
    if (roughs.size >= ROUGHS) roughs.clear();
    h = terrain.getRoughHeight(x, y);
    roughs.set(p, h);
  }

  return h;
}

// roughOf's own: the stand-in being made, and where its next vertex and
// index go; its tiles' texels, read by who asked before the next is made
var rough = {
    positions: null,
    normals: null,
    colors: null,
    indices: null,
    v: 0,
    t: 0,
  },
  roughTexels = new Uint8Array(TEXELS * TEXELS * 4);

// the stand-in's vertex at lattice point i, j, drop under it; bi, bj: set
// BACK inside the edge, the sheet's height there (and what a cell's twist
// may add: its top is two planes)
// @hot a stand-in made: every vertex of it
function roughPut(i, j, drop, bi, bj) {
  var R = rough,
    positions = R.positions,
    normals = R.normals,
    colors = R.colors,
    v = R.v,
    q = j * LATTICE + i,
    // the slope across the points either side, or the one there is
    w = i > 0 ? 1 : 0,
    e = i < CELLS ? 1 : 0,
    u = j > 0 ? LATTICE : 0,
    d = j < CELLS ? LATTICE : 0,
    nx = ((heights[q - w] - heights[q + e]) * STEP) / (w + e),
    nz = ((heights[q - u] - heights[q + d]) * STEP * LATTICE) / (u + d),
    ny = CELL,
    l = 32767 / Math.sqrt(nx * nx + ny * ny + nz * nz);

  var high = heights[q];

  if (bi || bj) {
    var inner = heights[q + bi + bj * LATTICE],
      most = 0;

    // the cells either side along the edge, and the one in from it
    for (var c = -1; c < 1; c++) {
      var ci = bi ? (bi > 0 ? i : i - 1) : i + c,
        cj = bj ? (bj > 0 ? j : j - 1) : j + c;

      if (ci < 0 || cj < 0 || ci >= CELLS || cj >= CELLS) continue;

      var k = cj * LATTICE + ci;

      most = Math.max(
        most,
        Math.abs(
          heights[k] +
            heights[k + LATTICE + 1] -
            heights[k + 1] -
            heights[k + LATTICE],
        ),
      );
    }
    high += ((inner - high + most) * BACK) / CELL;
  }
  positions[v * 3] = i * CELL + bi * BACK;
  positions[v * 3 + 1] = high * STEP - drop;
  positions[v * 3 + 2] = j * CELL + bj * BACK;
  normals[v * 3] = nx * l;
  normals[v * 3 + 1] = ny * l;
  normals[v * 3 + 2] = nz * l;
  colors[v * 3] = snows[q];
  colors[v * 3 + 2] = dries[q] & 1 ? 255 : 0;
  R.v = v + 1;
}

// @hot a stand-in made: every cell of it and of its skirt
function roughQuad(a, b, c, d) {
  var R = rough,
    indices = R.indices,
    t = R.t;

  indices[t] = a;
  indices[t + 1] = b;
  indices[t + 2] = c;
  indices[t + 3] = a;
  indices[t + 4] = c;
  indices[t + 5] = d;
  R.t = t + 6;
}

/**
 * Chunk key's stand-in, for the frames before its ground comes
 * (remote.js): the Earth's height unshaped (core/terrain getRoughHeight:
 * no block of the ground worked out for it) and the climate at every
 * CELL-th grid point, the climate's ground, snow and ice there by that
 * height, rock where the sheet is steep, as a smooth sheet with a skirt hung from its edge
 * (the ground beside it, real or not, stands a step off), the sea over
 * it, and its own tiles' texels (the same array every time: read before the
 * next stand-in is made). chunkOf's shape; a tenth of its cost where the
 * blocks are there, a hundredth where they are not.
 */
export function roughOf(core, key) {
  var terrain = core.terrain,
    cx = key % ACROSS,
    cy = (key / ACROSS) | 0,
    n = CELLS + 1,
    i,
    j,
    q;

  for (j = 0; j < LATTICE; j++)
    for (i = 0; i < LATTICE; i++) {
      var x = Math.min(0xffff, cx * CHUNK + i * CELL),
        y = Math.min(0xffff, cy * CHUNK + j * CELL);

      q = j * LATTICE + i;
      // the climate by the height read here: the ground's own rule
      // (core/climate zoneAt, snowAt), no height asked of the Earth again
      var high = roughAt(terrain, x, y),
        zone = Climate.zoneFor(x, y, high),
        land = KIND[zone.ground];

      heights[q] = high;
      snows[q] = Math.round(Climate.snowAt(x, y, high) * 255);
      lands[q] =
        (land === undefined ? GRASS : land) |
        ((zone.water === "ice" ? ICE : 0) << 4);
      dries[q] =
        (zone.id === "desert" || zone.id === "savannah" ? 1 : 0) |
        (zone.ground === "snow" ? 2 : 0);
    }

  // the sheet's grid points, then the skirt's under the edge ones
  var count = n * n + 8 * n,
    positions = new Float32Array(count * 3),
    normals = new Int16Array(count * 3),
    colors = new Uint8Array(count * 3),
    indices = new Uint16Array((CELLS * CELLS + 4 * CELLS) * 6),
    R = rough;

  R.positions = positions;
  R.normals = normals;
  R.colors = colors;
  R.indices = indices;
  R.v = R.t = 0;
  for (j = 0; j < n; j++) for (i = 0; i < n; i++) roughPut(i, j, 0, 0, 0);
  for (j = 0; j < CELLS; j++)
    for (i = 0; i < CELLS; i++)
      roughQuad(j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1);
  // the skirt: BACK inside each edge as the ground's (skirted), from the
  // sheet down, facing out
  for (var side = 0; side < 4; side++) {
    var bi = side === 2 ? 1 : side === 3 ? -1 : 0,
      bj = side === 0 ? 1 : side === 1 ? -1 : 0,
      from = R.v;

    for (var drop = 0; drop < 2; drop++)
      for (i = 0; i < n; i++)
        roughPut(
          side === 2 ? 0 : side === 3 ? CELLS : i,
          side === 0 ? 0 : side === 1 ? CELLS : i,
          drop * SKIRT,
          bi,
          bj,
        );
    for (i = 0; i < CELLS; i++) {
      var a = from + i,
        b = a + 1;

      if (side === 0 || side === 3) roughQuad(a, b, b + n, a + n);
      else roughQuad(b, a, a + n, b + n);
    }
  }
  R.positions = R.normals = R.colors = R.indices = null;

  // the sea over the cells with a point at its level or under
  var out = waterWriter,
    level = SEA * STEP + LIFT;

  reset(out);
  for (j = 0; j < CELLS; j++)
    for (i = 0; i < CELLS; i++) {
      q = j * LATTICE + i;
      if (
        Math.min(
          heights[q],
          heights[q + 1],
          heights[q + LATTICE],
          heights[q + LATTICE + 1],
        ) > SEA
      )
        continue;
      addQuad(
        out,
        i * CELL,
        level,
        j * CELL,
        i * CELL,
        level,
        (j + 1) * CELL,
        (i + 1) * CELL,
        level,
        (j + 1) * CELL,
        (i + 1) * CELL,
        level,
        j * CELL,
        58,
        96,
        140,
      );
    }

  // its own tiles' texels: the margin's are the chunks' beside it to say
  var texels = roughTexels;

  for (j = 1; j <= CHUNK; j++)
    for (i = 1; i <= CHUNK; i++) {
      var fx = (i - 1) / CELL,
        fy = (j - 1) / CELL,
        ix = Math.floor(fx),
        iy = Math.floor(fy),
        o = (j * TEXELS + i) * 4;

      fx -= ix;
      fy -= iy;
      q = iy * LATTICE + ix;

      var h00 = heights[q],
        h10 = heights[q + 1],
        h01 = heights[q + LATTICE],
        h11 = heights[q + LATTICE + 1],
        h =
          (h00 * (1 - fx) + h10 * fx) * (1 - fy) +
          (h01 * (1 - fx) + h11 * fx) * fy,
        near = q + (fx >= 0.5 ? 1 : 0) + (fy >= 0.5 ? LATTICE : 0),
        kind = lands[near];

      if (h <= SEA)
        // frozen over, else deep or shallow: tileOf's rule
        kind = BED | (kind & 0xf0 ? ICE << 4 : h <= SEA - 1 ? DEEP << 4 : 0);
      else {
        // rock where the sheet rises over a step a tile (the ground's
        // steepRock, by the sheet's own slope)
        var gx = ((h10 - h00) * (1 - fy) + (h11 - h01) * fy) / CELL,
          gy = ((h01 - h00) * (1 - fx) + (h11 - h10) * fx) / CELL,
          tx = cx * CHUNK + i - 1,
          ty = cy * CHUNK + j - 1,
          steep = Math.sqrt(gx * gx + gy * gy),
          rock =
            steep > 1
              ? rockOf(
                  steep - (dries[near] & 2 ? 0.5 : 0),
                  hash(tx >> 2, ty >> 2),
                )
              : 0;

        if (rock > 0 && rock >= hash(tx, ty))
          kind = (kind & 0xf0) | (dries[near] & 1 ? SANDROCK : ROCK);
      }
      texels[o] = kind;
      texels[o + 1] = snows[near];
      texels[o + 2] = highOf(h);
      texels[o + 3] = TILE;
    }

  var g = {
      positions: positions,
      normals: normals,
      colors: colors,
      indices: indices,
      vertices: count,
      tops: n * n,
      triangles: indices.length / 3,
    },
    water = out.t > 0 ? finish(out) : null;

  return {
    key: key,
    ground: g,
    water: water,
    texels: texels,
    bytes:
      bytesOf(g) + (water === null ? 0 : bytesOf(water)) + texels.byteLength,
  };
}

/**
 * Whether anything in chunk key of the world `core` is not as the world
 * made it - ground shaped, a tile cleared or built on, earth lying bare,
 * within what the chunk's ground and trees read (its margin, the reach of
 * the rock's rule): such a chunk is the page's own to mesh; any other
 * comes out the same from the world untouched (the chunks' worker).
 */
// @hot a chunk's tiles looked over as it comes into view
export function touched(core, key) {
  var terrain = core.terrain,
    shaped = terrain.isShaped(),
    ambient = core.envService,
    buildings = core.buildingService,
    cx = key % ACROSS,
    cy = (key / ACROSS) | 0,
    x0 = Math.max(0, cx * CHUNK - ROCK_REACH),
    y0 = Math.max(0, cy * CHUNK - ROCK_REACH),
    x1 = Math.min(0xffff, cx * CHUNK + CHUNK + ROCK_REACH + 1),
    y1 = Math.min(0xffff, cy * CHUNK + CHUNK + ROCK_REACH + 1),
    x,
    y;

  if (terrain.store.isDug(x0, y0, x1, y1)) return true;
  // earth lying bare (its tiles asked together: core/terrain anyBare)
  if (terrain.anyBare(x0, y0, x1, y1)) return true;

  for (y = y0; y <= y1; y++) {
    var row = Terrain.convertToIndex(0, y);

    for (x = x0; x <= x1; x++) {
      var t = row ^ x;

      if (
        (shaped &&
          (terrain.shapedHeight(t) !== undefined ||
            terrain.ownInto(t, CORNERS))) ||
        buildings.get(t) !== null ||
        ambient.used(t)
      )
        return true;
    }
  }

  return false;
}

// what the page asks of the chunks' worker (remote.js): a chunk's ground;
// its trees at level 0 (TREES) to 3; the blocks under it alone
export var GROUND = 0,
  TREES = 1,
  BLOCKS = 5;

/** Every buffer of a geometry (shared/mesh) into list, to transfer. */
export function buffersOf(g, list) {
  if (g === null) return list;
  list.push(g.positions.buffer, g.normals.buffer, g.colors.buffer);
  list.push(g.indices.buffer);
  if (g.details) list.push(g.details.buffer);
  if (g.marks) list.push(g.marks.buffer);
  if (g.cells) list.push(g.cells.buffer);

  return list;
}
