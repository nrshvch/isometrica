/**
 * What stands on the 3D view's ground: the world's buildings as stand-ins
 * (standin.js) at three levels of detail, sites going up and rubble and
 * ruins as simple boxes, roads as flat strips on their tiles' corners - all
 * merged per chunk of 48 (the ground's) through engine-three ChunkLod, the
 * chunks the ground streams, a chunk rebuilt when the Feed says one of its
 * buildings or its ground changed. Not art (P3/P4). See docs/view.md and
 * go3d/knowledge/threejs.md (Levels of detail).
 */
import { MeshLambertMaterial } from "three";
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
import { CHUNK, STEP } from "./ground";
import { houseModels } from "./models";
import { road, N, E, S, W, NW, NE, SE, SW } from "./roads";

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
  ONE = {};

// storeys where a building's row has none (lab/3d city.js): a box's worth
var GUESS = { house: 2, shop: 1.5, church: 4, townhall: 4 };

// the buildings drawn as their generator's own models (go3d step 09), by
// code: the looks one is drawn as (picked by its tile), and its site's
export var MODELS = {
  // the croft (village-1x3), the towns' commonest house: its roof thatch
  // or red tiles
  4013: {
    looks: ["houses/croft/field/white/thatch", "houses/croft/field/white/tile"],
    site: "houses/frame/croft/field/",
  },
};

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
  this.writer = writer(1 << 14, 1 << 15);
  this.lod = new ChunkLod({
    material: this.material,
    limits: limitsFor(fov, height),
    hysteresis: 0.1,
    budget: 96 * 1048576,
    maxBuilds: 4,
    castShadow: true,
    shadowLevels: 1,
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
    if (made !== undefined && state !== BuildingState.ruin) {
      var going = state === BuildingState.underConstruction,
        name = going
          ? made.site + (b.getProgress() < 0.5 ? 1 : 2)
          : made.looks[hash(tile, b.buildingCode) % made.looks.length];

      addTurned(
        w,
        houseModels(name)[k],
        x,
        base,
        y,
        Rotation.turns(b.rotation),
        data.sizeX,
        data.sizeY,
      );
      if (going) ns++;
      else nb++;
    } else if (data.classCode === BuildingClassCode.road) {
      road(
        w,
        terrain.tileCorners(tile, CORNERS),
        Array.isArray(b.surface) ? b.surface : null,
        x,
        y,
        neighbours(this.core, tile),
        RoadRules.materialOf(b),
      );
      nr++;
    } else if (isRubble(data)) {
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
 * tiles from x, y (world units, its chunk's), standing on base.
 */
export function building(w, k, data, level, x, y, sx, sy, base, seed) {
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
  ONE.grey = 170 + (seed % 60);

  return standin(w, k, ONE, null);
}

// which of a road tile's eight neighbours are roads (roads.js bits)
var AROUND = [
  [0, -1, N],
  [1, 0, E],
  [0, 1, S],
  [-1, 0, W],
  [-1, -1, NW],
  [1, -1, NE],
  [1, 1, SE],
  [-1, 1, SW],
];

function neighbours(core, tile) {
  var tx = Terrain.extractX(tile),
    ty = Terrain.extractY(tile),
    near = 0;

  for (var k = 0; k < 8; k++) {
    var b = core.buildingService.get(
      Terrain.convertToIndex(tx + AROUND[k][0], ty + AROUND[k][1]),
    );

    if (b !== null && b.data.classCode === BuildingClassCode.road)
      near |= AROUND[k][2];
  }
  return near;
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
      key = (((t >>> 16) / CHUNK) | 0) * ACROSS + (((t & 0xffff) / CHUNK) | 0),
      i = this.slots.get(key);

    if (i === undefined) {
      if (!ground.isWanted(key) || !any(this, key)) continue;
      i = slotOf(this, key);
    }
    this.stale.add(i);
  }
};

/**
 * Levels picked for the eye at (x, y, z), changed chunks rebuilt. Whether
 * anything drawn changed.
 */
Buildings.prototype.update = function (x, y, z) {
  var changed = false,
    lod = this.lod;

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
