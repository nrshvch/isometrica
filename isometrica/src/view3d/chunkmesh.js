/**
 * A chunk of the world's ground as numbers, with no three about - the
 * page and the chunks' worker (world.worker.js) both make it: its tiles'
 * corners gathered from a world, meshed smooth (shared/mesh ground), the
 * water over it, and its texels of the ground's map (what each tile is:
 * ground.js reads them in its shaders). All of it typed arrays, to hand
 * from a thread to another without a copy. See ground.js, which draws it.
 */
import { ground, writer, reset, finish, addQuad, bytesOf } from "shared/mesh";
import Terrain from "../core/terrain";
import Climate from "../core/climate";
import { rockOf } from "../shared/gen/slopes";
import BuildingClassCode from "../data/classcode";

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
// (ROAD), the water's kind (from bit 4); g how much snow lies (core/climate
// snowAt); b the height of the tile's grid point over the sea
// (HIGH_SCALE); a what of it is this chunk's to say: all (TILE), the
// height alone (POINT), nothing (a tile off the world)
export var ROAD = 8,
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
    // cleared down to the earth, not yet grown over (2D's BARE)
    if (bare(core.terrain, tile, x, y)) land = EARTH;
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

function bare(terrain, tile, x, y) {
  if (typeof terrain.bareFor !== "function") return false;

  var t = terrain.bareFor(tile);

  return (
    t >= 0 &&
    t < Terrain.REGROWS * (BARE_SHARE + BARE_JITTER * (hash(x, y) - 0.5))
  );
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
    }),
    water = waterOf(w, h);

  return {
    key: key,
    ground: g,
    water: water,
    texels: texels,
    bytes:
      bytesOf(g) + (water === null ? 0 : bytesOf(water)) + texels.byteLength,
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

/**
 * Whether anything in chunk key of the world `core` is not as the world
 * made it - ground shaped, a tile cleared or built on, earth lying bare,
 * within what the chunk's ground and trees read (its margin, the reach of
 * the rock's rule): such a chunk is the page's own to mesh; any other
 * comes out the same from the world untouched (the chunks' worker).
 */
export function touched(core, key) {
  var terrain = core.terrain,
    points = terrain.gridPoints,
    bareSince = terrain.bareSince,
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

  for (y = y0; y <= y1; y++) {
    var row = Terrain.convertToIndex(0, y);

    for (x = x0; x <= x1; x++) {
      var t = row ^ x;

      if (
        points[t] !== undefined ||
        bareSince[t] !== undefined ||
        buildings.get(t) !== null ||
        ambient.used(t)
      )
        return true;
    }
  }

  return false;
}

// what the page asks of the chunks' worker (remote.js): a chunk's ground;
// its trees at level 0 (TREES), 1 and 2; the blocks under it alone
export var GROUND = 0,
  TREES = 1,
  BLOCKS = 4;

/** Every buffer of a geometry (shared/mesh) into list, to transfer. */
export function buffersOf(g, list) {
  if (g === null) return list;
  list.push(g.positions.buffer, g.normals.buffer, g.colors.buffer);
  list.push(g.indices.buffer);
  if (g.details) list.push(g.details.buffer);

  return list;
}
