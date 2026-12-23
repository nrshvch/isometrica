/**
 * What stands on the 3D view's ground: the world's buildings as stand-ins
 * (standin.js) at three levels of detail, sites going up and rubble and
 * ruins as simple boxes, roads as flat strips on their tiles' corners - all
 * merged per chunk of 48 (the ground's) through engine-three ChunkLod, the
 * chunks the ground streams, a chunk rebuilt when the Feed says one of its
 * buildings or its ground changed. Not art (P3/P4). See docs/view.md and
 * go3d/knowledge/threejs.md (Levels of detail).
 */
import { DoubleSide, MeshLambertMaterial } from "three";
import { ChunkLod } from "engine-three";
import { writer, reset, finish, addBox, addTurned } from "shared/mesh";
import Terrain from "../core/terrain";
import BuildingState from "../core/buildingstate";
import BuildingClassCode from "../data/classcode";
import BuildingCode from "../data/buildingcode";
import { levelled, storeysOf } from "../core/levels";
import Rotation from "../core/rotation";
import * as RoadRules from "../core/roadrules";
import { regionOf, SIZE as REGION } from "../core/persistence/regions";
import { CHANGE } from "../view/contract";
import { standin } from "./standin";
import { CHUNK, STEP, ROAD_PERIOD as ROAD } from "./ground";
import BuildingData from "../data/buildings";
import { lookModels, rubbleModel } from "./models";
import Burning from "../core/burning";
import { PARTS, lookFor } from "../shared/gen/houses";
import Surface from "../core/surface";
import { road, profile } from "./roads";

// a storey in tiles (city-data.md, Units); the walls in from the lot's edge
export var STOREY = 0.375;
var INSET = 0.06,
  // the error each level makes, world units (step 02b): frames and sills
  // lost, then bands and roofs; three levels, so two limits
  ERRORS = [0.04, 0.19],
  // pixels of error a level may make on screen
  PX = 2;

var ACROSS = Math.ceil(65536 / CHUNK),
  CORNERS = [0, 0, 0, 0],
  ONE = {},
  // standin's side (0 +y, 1 -y, 2 +x, 3 -x) by the building's turns
  FRONT = [1, 3, 0, 2];

// storeys where a building's row has none (lab/3d city.js): a box's worth
var GUESS = { house: 2, shop: 1.5, church: 4, townhall: 4 };

// the buildings drawn as their generator's own models (go3d step 09), by
// code: the looks one is drawn as (picked by its tile), and its site's
export var MODELS = {
  // the village's farms (data/houses), each drawn as the look the core
  // keeps on it or, none kept, one of its footprint's by its tile (lookOf):
  // the farmstead, the croft (the towns' commonest house; looks and site:
  // two of its looks by name, for the lab and the tests), the croft along
  // the street, the farm, the long farm, the wide farm
  4012: { footprint: "village-1x2" },
  4013: {
    footprint: "village-1x3",
    looks: ["houses/croft/field/white/thatch", "houses/croft/field/white/tile"],
    site: "houses/frame/croft/field/",
  },
  4531: { footprint: "village-3x1-side" },
  4022: { footprint: "village-2x2" },
  4023: { footprint: "village-2x3" },
  4032: { footprint: "village-3x2" },
};

// numbers that look random, the same for the same seed (2D's
// compoundbuilding seeded)
function seeded(s) {
  return function () {
    s = (s + 0x6d2b79f5) | 0;

    var t = Math.imul(s ^ (s >>> 15), 1 | s);

    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

var PICKED = new Map();

/**
 * The look a building of MODELS is drawn as: the one the core keeps on it
 * (2D picked one as it was put down and kept it) or, none kept or none of
 * the houses', one of its footprint's designs and options by its tile and
 * code - the same every time.
 */
export function lookOf(look, tile, code) {
  if (
    look &&
    look.tiles &&
    look.tiles.length > 0 &&
    look.tiles[0].parts &&
    PARTS[look.tiles[0].parts[0]] !== undefined
  )
    return look;

  var key = tile * 8192 + code,
    made = PICKED.get(key);

  if (made === undefined) {
    made = lookFor(MODELS[code].footprint, seeded(hash(tile, code)));
    if (PICKED.size > 4096) PICKED.clear();
    PICKED.set(key, made);
  }
  return made;
}

// the concrete a building stands on where the ground under it slopes
var FOUNDATION = [150, 146, 138];

// flat colours: a site, rubble, a ruin
var SITE = [196, 170, 120],
  POST = [150, 120, 80],
  RUBBLE = [130, 124, 116],
  RUIN = [62, 56, 52];

/** Where each level ends, world units from the eye (step 02b limitsFor). */
export function limitsFor(fov, height) {
  var perPixel = (2 * Math.tan((fov * Math.PI) / 360)) / height;

  return ERRORS.map(function (e) {
    return e / (PX * perPixel);
  });
}

/** How many storeys a building stands, its level's (core/levels) or a guess. */
export function storeys(data, level) {
  if (data.compound) {
    if (levelled(data)) return storeysOf(data, level || 0);
    if (data.compound.storeys > 0) return data.compound.storeys;
  }

  return GUESS[data.compound && data.compound.gen] || 2;
}

function isRubble(data) {
  return data.variantOf === BuildingCode.rubble;
}

// a cheap hash of a tile, 0..2^16
function hash(tile, code) {
  var h = Math.imul(tile ^ (code * 668265263), 1274126177);

  return (h ^ (h >>> 16)) & 0xffff;
}

/**
 * @param core {Object} the world (core/logic Logic)
 * @param fov {number} the camera's, degrees; height its canvas's, CSS px
 */
export default function Buildings(core, fov, height) {
  this.core = core;
  this.material = new MeshLambertMaterial({ vertexColors: true });
  // what is built casts by all of its faces: by the far ones alone (three's
  // way for a one-sided material) a wall the sun runs along casts a ragged
  // edge - the whitish smear on the pavements of streets along the sun
  this.material.shadowSide = DoubleSide;
  this.writer = writer(1 << 14, 1 << 15);
  this.lod = new ChunkLod({
    material: this.material,
    limits: limitsFor(fov, height),
    hysteresis: 0.1,
    budget: 96 * 1048576,
    maxBuilds: 4,
    castShadow: true,
    // the simplified level casts too: shadows do not stop at a chunk's edge
    // where the houses get plainer
    shadowLevels: 2,
    receiveShadow: true,
    build: this.build.bind(this),
  });
  this.group = this.lod.group;
  // the lod's slot of each chunk with anything on it, by chunk key
  this.slots = new Map();
  this.keys = new Int32Array(64);
  // what each slot's shown level holds: buildings, road tiles, sites, rubble
  this.counts = new Int32Array(64 * 4);
  // slots whose chunk changed, rebuilt next update
  this.stale = new Set();
  // the sites drawn as a model's stage: tile -> the stage drawn (update
  // has the chunk rebuilt when the core's progress is past it)
  this.sites = new Map();
  // the cities' road networks last drawn by (networks)
  this.network = 0;
}

// every building whose corner tile is in chunk key, into out (the regions
// the chunk is made of: core/persistence/regions, 24 tiles)
function inChunk(self, key, out) {
  var cx = (key % ACROSS) * CHUNK,
    cy = ((key / ACROSS) | 0) * CHUNK,
    buildings = self.core.buildings,
    n = 0;

  for (var ry = cy; ry < cy + CHUNK; ry += REGION)
    for (var rx = cx; rx < cx + CHUNK; rx += REGION) {
      var list = buildings.inRegion(regionOf(rx, ry));

      for (var i = 0; i < list.length; i++) out[n++] = list[i];
    }
  out.length = n;

  return out;
}

var LIST = [];

// the ground's highest corner under a tile, steps
function top(terrain, tile) {
  var c = terrain.tileCorners(tile, CORNERS);

  return Math.max(c[0], c[1], c[2], c[3]);
}

/** Chunk slot i's level k: shared/mesh geometry, or null with nothing. */
Buildings.prototype.build = function (i, k) {
  var key = this.keys[i],
    cx = (key % ACROSS) * CHUNK,
    cy = ((key / ACROSS) | 0) * CHUNK,
    terrain = this.core.terrain,
    w = this.writer,
    list = inChunk(this, key, LIST),
    nb = 0,
    nr = 0,
    ns = 0,
    nu = 0;

  reset(w);
  for (var j = 0; j < list.length; j++) {
    var b = list[j],
      data = b.data,
      tile = b.tile,
      x = Terrain.extractX(tile) - cx,
      y = Terrain.extractY(tile) - cy,
      sx = Rotation.sizeX(data, b.rotation),
      sy = Rotation.sizeY(data, b.rotation),
      state = b.getState(),
      base = top(terrain, tile) * STEP;

    var made = MODELS[data.buildingCode];

    if (data.classCode !== BuildingClassCode.road) {
      span(terrain, tile, sx, sy, SPAN);
      // its own surface where it keeps one (core/surface), else the
      // highest corner under it
      if (Array.isArray(b.surface)) SPAN[1] = Math.max.apply(null, b.surface);
      base = SPAN[1] * STEP;
      if (SPAN[0] < SPAN[1] && !isRubble(data))
        addBox(
          w,
          x + 0.02,
          SPAN[0] * STEP - 0.05,
          y + 0.02,
          x + sx - 0.02,
          base,
          y + sy - 0.02,
          FOUNDATION[0],
          FOUNDATION[1],
          FOUNDATION[2],
        );
    }
    if (made !== undefined) {
      var going = state === BuildingState.underConstruction,
        look = lookOf(b.look, tile, data.buildingCode);

      addTurned(
        w,
        lookModels(
          look,
          going ? stageOf(b) : 0,
          // burnt down: a ruin of itself, by what it was built of (2D's
          // client/ruin)
          state === BuildingState.ruin ? ruinOf(b, look) : null,
        )[k],
        x,
        base,
        y,
        Rotation.turns(b.rotation),
        data.sizeX,
        data.sizeY,
      );
      if (going) {
        this.sites.set(tile, stageOf(b));
        ns++;
      } else nb++;
    } else if (data.classCode === BuildingClassCode.road) {
      var v0 = w.v;

      road(
        w,
        k,
        terrain.tileCorners(tile, CORNERS),
        surfaceOf(terrain, b),
        x,
        y,
        pieceAt(this.core, b),
      );
      // a road's vertices say so (their details' period, ROAD over it):
      // snow lies packed on a road (ground.js snowed)
      for (var rv = v0; rv < w.v; rv++)
        w.details[rv * 4 + 3] =
          ROAD + (w.details[rv * 4 + 2] > 0 ? w.details[rv * 4 + 3] % ROAD : 0);
      w.detailed = true;
      // one being laid: dug, then its bed (redrawn as the core gets on)
      if (state === BuildingState.underConstruction)
        this.sites.set(tile, stageOf(b));
      nr++;
    } else if (isRubble(data)) {
      if (!fell(w, b, tile, cx, cy, base))
        addBox(
          w,
          x + 0.1,
          base,
          y + 0.1,
          x + sx - 0.1,
          base + 0.12,
          y + sy - 0.1,
          RUBBLE[0],
          RUBBLE[1],
          RUBBLE[2],
        );
      nu++;
    } else if (state === BuildingState.underConstruction) {
      site(w, x, y, sx, sy, base, storeys(data, b.level) * STOREY);
      ns++;
    } else if (state === BuildingState.ruin) {
      addBox(
        w,
        x + INSET,
        base,
        y + INSET,
        x + sx - INSET,
        base + 0.4 * storeys(data, b.level) * STOREY,
        y + sy - INSET,
        RUIN[0],
        RUIN[1],
        RUIN[2],
      );
      nb++;
    } else {
      building(
        w,
        k,
        data,
        b.level,
        x,
        y,
        sx,
        sy,
        base,
        hash(tile, b.buildingCode),
        Rotation.turns(b.rotation),
      );
      nb++;
    }
  }

  var c = this.counts;

  c[i * 4] = nb;
  c[i * 4 + 1] = nr;
  c[i * 4 + 2] = ns;
  c[i * 4 + 3] = nu;

  return w.t > 0 ? finish(w) : null;
};

// the ruin a building burns down to (core/burning outcome), as isobox
// ruined names it: gutted to its frame, its walls standing, fallen in
var RUINS = { frame: "k", walls: "s", fallen: "b" };

function ruinOf(b, look) {
  return (
    RUINS[Burning.outcome({ data: b.data, tile: b.tile, look: look })] || "s"
  );
}

// which of its site's stages a building going up is drawn as
function stageOf(b) {
  return b.getProgress() < 0.5 ? 1 : 2;
}

// the rubble on tile of a converted building (its look.of: core/city
// citybuildings leaveRubble) as that building's own boxes come down, the
// part on this tile (models rubbleModel); false where it was no such one
function fell(w, b, tile, cx, cy, base) {
  var of = b.look ? b.look.of : undefined,
    made = of ? MODELS[of.code] : undefined;

  if (made === undefined) return false;

  var data = BuildingData[of.code],
    t = Rotation.turns(of.rotation),
    dx = Terrain.extractX(tile) - Terrain.extractX(of.tile),
    dy = Terrain.extractY(tile) - Terrain.extractY(of.tile),
    // the tile of the model, unturned, that lies here (mesh addTurned)
    i =
      t === 0
        ? dx
        : t === 1
          ? data.sizeX - 1 - dy
          : t === 2
            ? data.sizeX - 1 - dx
            : dy,
    j =
      t === 0
        ? dy
        : t === 1
          ? dx
          : t === 2
            ? data.sizeY - 1 - dy
            : data.sizeY - 1 - dx;

  if (i < 0 || j < 0 || i >= data.sizeX || j >= data.sizeY) return false;

  var g = rubbleModel(
    lookOf(of.look, of.tile, of.code),
    data.sizeX,
    data.sizeY,
    i,
    j,
  );

  if (g !== null)
    addTurned(
      w,
      g,
      Terrain.extractX(of.tile) - cx,
      base,
      Terrain.extractY(of.tile) - cy,
      t,
      data.sizeX,
      data.sizeY,
    );
  return true;
}

// the lowest and highest corner under a footprint, steps, into out: a
// building's floor is the highest, concrete under it down to the lowest
var SPAN = [0, 0];

function span(terrain, tile, sx, sy, out) {
  var tx = Terrain.extractX(tile),
    ty = Terrain.extractY(tile),
    low = Infinity,
    high = -Infinity;

  for (var j = 0; j < sy; j++)
    for (var i = 0; i < sx; i++) {
      var c = terrain.tileCorners(
        Terrain.convertToIndex(tx + i, ty + j),
        CORNERS,
      );

      low = Math.min(low, c[0], c[1], c[2], c[3]);
      high = Math.max(high, c[0], c[1], c[2], c[3]);
    }
  out[0] = low;
  out[1] = high;
  return out;
}

/**
 * A building's stand-in at level k into writer w: its footprint sx by sy
 * tiles from x, y (world units, its chunk's), standing on base, its door
 * on the side a building turned so many times faces (core/replacement
 * FACES: -y, -x, +y, +x).
 */
export function building(w, k, data, level, x, y, sx, sy, base, seed, turns) {
  var s = storeys(data, level);

  ONE.x0 = x + INSET;
  ONE.z0 = y + INSET;
  ONE.x1 = x + sx - INSET;
  ONE.z1 = y + sy - INSET;
  ONE.base = base;
  ONE.storey = STOREY;
  ONE.storeys = s;
  ONE.pitched = s <= 3 && sx * sy <= 4 ? 1 : 0;
  ONE.seed = seed;
  ONE.front = FRONT[turns & 3];
  ONE.grey = 170 + (seed % 60);

  return standin(w, k, ONE, null);
}

// a road's surface (core/surface): its own, or the one it has on its own
function surfaceOf(terrain, b) {
  return Array.isArray(b.surface)
    ? b.surface
    : Surface.natural(terrain, b.tile);
}

function roadAt(core, tile) {
  var b = core.buildingService.get(tile);

  return b !== null && b.data.classCode === BuildingClassCode.road ? b : null;
}

/**
 * Whether the road on tile is a street, with pavements (2D's Roadman
 * paved): one of a city's road network with a building next to it,
 * alongside or at a corner. Out in the country it is plain.
 */
export function paved(core, tile) {
  var cities = core.cities.getCities(),
    tx = Terrain.extractX(tile),
    ty = Terrain.extractY(tile),
    i;

  for (i = 0; i < cities.length; i++)
    if (cities[i].roads.inNetwork(tile)) break;
  if (i === cities.length) return false;

  for (var dy = -1; dy <= 1; dy++)
    for (var dx = -1; dx <= 1; dx++) {
      var o = core.buildingService.get(
        Terrain.convertToIndex(tx + dx, ty + dy),
      );

      if (
        o !== null &&
        o.data.classCode !== BuildingClassCode.road &&
        o.data.classCode !== BuildingClassCode.tree
      )
        return true;
    }
  return false;
}

/** What road b is laid as (2D's Road.kindOf): the generator's kind. */
export function kindOf(core, b) {
  if (b.getState() === BuildingState.underConstruction)
    return b.getProgress() < 0.5 ? "dug" : "bed";

  var material = RoadRules.materialOf(b);

  if (material === "gravel") return "gravel";
  if (material === "cobble")
    return paved(core, b.tile) ? "cobble-paved" : "cobble";
  return paved(core, b.tile) ? "paved" : "plain";
}

// the tiles at a tile's sides, -x, -y, +x, +y (core/roadrules)
var SIDES = [
  [-1, 0],
  [0, -1],
  [1, 0],
  [0, 1],
];

/** The piece road b is drawn as (roads.js profile), by the roads round it. */
export function pieceAt(core, b) {
  var tx = Terrain.extractX(b.tile),
    ty = Terrain.extractY(b.tile);

  return profile(
    surfaceOf(core.terrain, b),
    function (side) {
      var o = roadAt(
        core,
        Terrain.convertToIndex(tx + SIDES[side][0], ty + SIDES[side][1]),
      );

      return o === null
        ? null
        : { surface: surfaceOf(core.terrain, o), kind: kindOf(core, o) };
    },
    kindOf(core, b),
    RoadRules.wayOf(b),
  );
}

// a site: its ground staked out, posts at the corners as tall as it will be
function site(w, x, y, sx, sy, base, height) {
  var p = 0.08;

  addBox(
    w,
    x + INSET,
    base,
    y + INSET,
    x + sx - INSET,
    base + 0.05,
    y + sy - INSET,
    SITE[0],
    SITE[1],
    SITE[2],
  );
  for (var k = 0; k < 4; k++) {
    var px = k & 1 ? x + sx - INSET - p : x + INSET,
      py = k & 2 ? y + sy - INSET - p : y + INSET;

    addBox(
      w,
      px,
      base,
      py,
      px + p,
      base + height,
      py + p,
      POST[0],
      POST[1],
      POST[2],
    );
  }
}

// whether chunk key has anything standing on it
function any(self, key) {
  return inChunk(self, key, LIST).length > 0;
}

function slotOf(self, key) {
  var cx = (key % ACROSS) * CHUNK,
    cy = ((key / ACROSS) | 0) * CHUNK,
    i = self.lod.add(
      cx,
      0,
      cy,
      cx,
      -16 * STEP,
      cy,
      cx + CHUNK,
      400 * STEP,
      cy + CHUNK,
    );

  if (i >= self.keys.length) {
    var keys = new Int32Array(self.keys.length * 2),
      counts = new Int32Array(self.keys.length * 8);

    keys.set(self.keys);
    counts.set(self.counts);
    self.keys = keys;
    self.counts = counts;
  }
  self.keys[i] = key;
  self.counts.fill(0, i * 4, i * 4 + 4);
  self.slots.set(key, i);

  return i;
}

/**
 * The chunks the ground wants (ground.js: keys, count, state's WANTED bit)
 * taken on where anything stands on them, let go where no longer wanted.
 */
Buildings.prototype.follow = function (ground) {
  var self = this;

  this.slots.forEach(function (i, key) {
    if (!ground.isWanted(key)) {
      self.lod.remove(i);
      self.slots.delete(key);
      self.stale.delete(i);
    }
  });
  for (var n = 0; n < ground.count; n++) {
    var key = ground.wanted[n];

    if (!this.slots.has(key) && any(this, key)) slotOf(this, key);
  }
};

/**
 * The Feed's rows read: a building's chunk (its corner tile's), or one whose
 * ground changed, rebuilt next update; a chunk wanted with nothing on it
 * yet taken on.
 */
Buildings.prototype.read = function (feed, ground) {
  for (var r = 0; r < feed.count; r++) {
    var kind = feed.kinds[r];

    if (kind !== CHANGE.BUILDING && kind !== CHANGE.GROUND) continue;

    var t = feed.tiles[r],
      tx = t & 0xffff,
      ty = t >>> 16,
      key = ((ty / CHUNK) | 0) * ACROSS + ((tx / CHUNK) | 0),
      i = this.slots.get(key);

    if (i === undefined) {
      if (!ground.isWanted(key) || !any(this, key)) continue;
      i = slotOf(this, key);
    }
    this.stale.add(i);
    // on a chunk's edge: the roads beside it in the next chunk join it,
    // or are streets by it (pieceAt)
    var u = tx % CHUNK,
      v = ty % CHUNK;

    if (u === 0 || v === 0 || u === CHUNK - 1 || v === CHUNK - 1)
      for (var dy = -1; dy <= 1; dy++)
        for (var dx = -1; dx <= 1; dx++) {
          var other = this.slots.get(
            (((ty + dy) / CHUNK) | 0) * ACROSS + (((tx + dx) / CHUNK) | 0),
          );

          if (other !== undefined) this.stale.add(other);
        }
  }
};

// the cities' road networks as one number: changed when a road joined one
// or left it, and with it which roads are streets (paved)
function networks(core) {
  var cities = core.cities.getCities(),
    v = cities.length;

  for (var i = 0; i < cities.length; i++)
    v = (Math.imul(v, 31) + cities[i].roads.version()) | 0;
  return v;
}

/**
 * Levels picked for the eye at (x, y, z), changed chunks rebuilt. Whether
 * anything drawn changed.
 */
Buildings.prototype.update = function (x, y, z) {
  var changed = false,
    lod = this.lod,
    self = this;

  // a road in or out of a city's network: plain or a street from now on
  var net = networks(this.core);

  if (net !== this.network) {
    this.network = net;
    this.slots.forEach(function (i) {
      if (self.counts[i * 4 + 1] > 0) self.stale.add(i);
    });
  }
  // a site's stage follows the core's construction progress
  this.sites.forEach(function (stage, tile) {
    var b = self.core.buildingService.get(tile),
      i = self.slots.get(
        (((tile >>> 16) / CHUNK) | 0) * ACROSS +
          (((tile & 0xffff) / CHUNK) | 0),
      );

    if (
      i === undefined ||
      b === null ||
      b.tile !== tile ||
      b.getState() !== BuildingState.underConstruction
    )
      self.sites.delete(tile);
    else if (stageOf(b) !== stage) {
      self.sites.set(tile, stageOf(b));
      self.stale.add(i);
    }
  });
  if (this.stale.size > 0) {
    this.stale.forEach(function (i) {
      lod.invalidate(i);
    });
    this.stale.clear();
    changed = true;
  }

  return lod.update(x, y, z) > 0 || changed;
};

/** What the chunks shown hold now: buildings, roads, sites, rubble. */
Buildings.prototype.totals = function () {
  var t = {
      buildings: 0,
      roads: 0,
      sites: 0,
      rubble: 0,
      chunks: 0,
      pending: this.lod.pending,
    },
    c = this.counts,
    lod = this.lod;

  this.slots.forEach(function (i) {
    if (lod.shown[i] < 0) return;
    t.buildings += c[i * 4];
    t.roads += c[i * 4 + 1];
    t.sites += c[i * 4 + 2];
    t.rubble += c[i * 4 + 3];
    t.chunks++;
  });

  return t;
};

/** Whether a building of tile's is drawn (its chunk shown). */
Buildings.prototype.shows = function (tile) {
  var b = this.core.buildingService.get(tile);

  if (b === null) return false;

  var t = b.tile,
    i = this.slots.get(
      (((t >>> 16) / CHUNK) | 0) * ACROSS + (((t & 0xffff) / CHUNK) | 0),
    );

  return i !== undefined && this.lod.shown[i] >= 0 && !this.stale.has(i);
};

Buildings.prototype.dispose = function () {
  this.lod.dispose();
  this.material.dispose();
  this.slots.clear();
};

/**
 * One building as it would stand on tile - code's model or stand-in at
 * its nearest level, turned by rotation, on its foundation over sloping
 * ground - into writer w, its place taken from ox, oy (tiles): for a
 * ghost of what is being placed, or a copy of one looked at (ghost.js).
 * surface: the building's own (core/surface), where it keeps one.
 */
export function standing(
  w,
  terrain,
  code,
  tile,
  rotation,
  level,
  surface,
  ox,
  oy,
) {
  var data = BuildingData[code],
    x = Terrain.extractX(tile) - ox,
    y = Terrain.extractY(tile) - oy,
    sx = Rotation.sizeX(data, rotation),
    sy = Rotation.sizeY(data, rotation),
    made = MODELS[data.buildingCode],
    base;

  span(terrain, tile, sx, sy, SPAN);
  if (Array.isArray(surface)) SPAN[1] = Math.max.apply(null, surface);
  base = SPAN[1] * STEP;
  if (SPAN[0] < SPAN[1])
    addBox(
      w,
      x + 0.02,
      SPAN[0] * STEP - 0.05,
      y + 0.02,
      x + sx - 0.02,
      base,
      y + sy - 0.02,
      FOUNDATION[0],
      FOUNDATION[1],
      FOUNDATION[2],
    );
  if (made !== undefined)
    addTurned(
      w,
      lookModels(lookOf(null, tile, code), 0)[0],
      x,
      base,
      y,
      Rotation.turns(rotation),
      data.sizeX,
      data.sizeY,
    );
  else
    building(
      w,
      0,
      data,
      level || 0,
      x,
      y,
      sx,
      sy,
      base,
      hash(tile, code),
      Rotation.turns(rotation),
    );
}

/** A road's surface: its own, or the one it has on its own (core/surface). */
export { surfaceOf };
