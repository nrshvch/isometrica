/**
 * The world's trees on 3D (go3d step 09, to the owner's notes in STYLE.md):
 * where core/ambient getTree says, conifers as the fir - two or three
 * three-sided pyramids stacked and pulled over each other on a tall
 * three-sided trunk - and broadleaves as the oak, a few low-poly blobs on a
 * trunk. Merged per chunk of 48 through ChunkLod at three levels: 0 the
 * trees, 1 each one pyramid or one blob, 2 a flat patch of wood colour on
 * its tile. Gone where something was built or cleared (the Feed's rows).
 */
import { MeshLambertMaterial } from "three";
import { ChunkLod } from "engine-three";
import { writer, reset, finish, addTriangle, addQuad } from "shared/mesh";
import Terrain from "../core/terrain";
import TREES from "../data/trees";
import { CHANGE } from "../view/contract";
import { CHUNK, STEP } from "./ground";

var ACROSS = Math.ceil(65536 / CHUNK),
  CORNERS = [0, 0, 0, 0],
  // where each level ends, world units from the eye
  LIMITS = [30, 80];

function linear(c) {
  return c.map(function (v) {
    return Math.round(Math.pow(v / 255, 2.2) * 255);
  });
}

var NEEDLES = linear([52, 104, 70]),
  SNOWY = linear([200, 214, 210]),
  LEAVES = linear([92, 146, 62]),
  BARK = linear([108, 80, 56]),
  WOOD = linear([58, 92, 52]);

// a tree's shape by its kind (data/trees): 1 the fir, 2 the oak, 0 none
var SHAPE = new Map();

TREES.TREES.forEach(function (t) {
  var k = t.kind;

  SHAPE.set(
    t.code,
    /pine|spruce/.test(k)
      ? /snow/.test(k)
        ? 3
        : 1
      : /oak|beech|ash|alder|birch|deadtree/.test(k)
        ? 2
        : 0,
  );
});

function hash(x, y, k) {
  var h =
    Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(k, 83492791);

  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

// a three-sided pyramid on (x, y, z), radius r, height h, turned a; base
// too when it may be seen from under
function pyramid(w, x, y, z, r, h, a, rgb, base) {
  var p = [];

  for (var i = 0; i < 3; i++) {
    var t = a + (i * Math.PI * 2) / 3;

    p.push(x + Math.cos(t) * r, z + Math.sin(t) * r);
  }
  for (i = 0; i < 3; i++) {
    var j = (i + 1) % 3;

    // counter-clockwise from outside: round the base the other way
    addTriangle(
      w,
      p[j * 2],
      y,
      p[j * 2 + 1],
      p[i * 2],
      y,
      p[i * 2 + 1],
      x,
      y + h,
      z,
      rgb[0],
      rgb[1],
      rgb[2],
    );
  }
  if (base)
    addTriangle(
      w,
      p[0],
      y,
      p[1],
      p[2],
      y,
      p[3],
      p[4],
      y,
      p[5],
      rgb[0],
      rgb[1],
      rgb[2],
    );
}

// a blob: a four-sided bipyramid (8 triangles) round (x, y, z)
function blob(w, x, y, z, r, h, a, rgb) {
  var p = [];

  for (var i = 0; i < 4; i++) {
    var t = a + (i * Math.PI) / 2;

    p.push(x + Math.cos(t) * r, z + Math.sin(t) * r);
  }
  for (i = 0; i < 4; i++) {
    var j = (i + 1) % 4;

    addTriangle(
      w,
      p[j * 2],
      y,
      p[j * 2 + 1],
      p[i * 2],
      y,
      p[i * 2 + 1],
      x,
      y + h * 0.6,
      z,
      rgb[0],
      rgb[1],
      rgb[2],
    );
    addTriangle(
      w,
      p[i * 2],
      y,
      p[i * 2 + 1],
      p[j * 2],
      y,
      p[j * 2 + 1],
      x,
      y - h * 0.4,
      z,
      rgb[0],
      rgb[1],
      rgb[2],
    );
  }
}

function shade(rgb, k, out) {
  out[0] = Math.min(255, Math.round(rgb[0] * k));
  out[1] = Math.min(255, Math.round(rgb[1] * k));
  out[2] = Math.min(255, Math.round(rgb[2] * k));
  return out;
}

var TINT = [0, 0, 0];

/**
 * A tree of shape s (1 fir, 2 oak, 3 a snowy fir) at level k, its foot at
 * (x, y, z), `size` tall, `a` its turn, `t` 0..1 for its tint - 13 and 19
 * triangles at level 0, 3 and 8 at level 1, 2 at level 2.
 */
export function tree(w, k, s, x, y, z, size, a, t) {
  if (k >= 2) {
    var r = 0.32;

    addQuad(
      w,
      x - r,
      y + 0.03,
      z - r,
      x - r,
      y + 0.03,
      z + r,
      x + r,
      y + 0.03,
      z + r,
      x + r,
      y + 0.03,
      z - r,
      WOOD[0],
      WOOD[1],
      WOOD[2],
    );
    return;
  }
  var leaves = shade(
    s === 2 ? LEAVES : s === 3 ? SNOWY : NEEDLES,
    0.85 + t * 0.3,
    TINT,
  );

  if (s === 2) {
    if (k === 1) {
      blob(w, x, y + size * 0.6, z, size * 0.34, size * 0.7, a, leaves);
      return;
    }
    pyramid(w, x, y, z, size * 0.07, size * 0.62, a, BARK, false);
    blob(w, x, y + size * 0.62, z, size * 0.32, size * 0.62, a, leaves);
    blob(
      w,
      x + size * 0.12 * Math.cos(a),
      y + size * 0.8,
      z + size * 0.12 * Math.sin(a),
      size * 0.22,
      size * 0.42,
      a + 0.6,
      shade(leaves, 1.1, [0, 0, 0]),
    );
    return;
  }
  if (k === 1) {
    pyramid(w, x, y + size * 0.1, z, size * 0.28, size * 0.9, a, leaves, false);
    return;
  }
  // the fir: a tall trunk, three tiers each pulled a little over the last
  pyramid(w, x, y, z, size * 0.07, size * 0.55, a, BARK, false);
  var dx = Math.cos(a + 1) * size * 0.03,
    dz = Math.sin(a + 1) * size * 0.03;

  pyramid(w, x, y + size * 0.18, z, size * 0.3, size * 0.42, a, leaves, true);
  pyramid(
    w,
    x + dx,
    y + size * 0.4,
    z + dz,
    size * 0.23,
    size * 0.36,
    a + 0.5,
    shade(leaves, 1.06, [0, 0, 0]),
    false,
  );
  pyramid(
    w,
    x + 2 * dx,
    y + size * 0.6,
    z + 2 * dz,
    size * 0.15,
    size * 0.4,
    a + 1,
    shade(leaves, 1.12, [0, 0, 0]),
    false,
  );
}

/**
 * @param core {Object} the world (core/logic Logic): its ambient's trees
 */
export default function Trees(core) {
  this.core = core;
  this.material = new MeshLambertMaterial({ vertexColors: true });
  this.writer = writer(1 << 14, 1 << 15);
  this.lod = new ChunkLod({
    material: this.material,
    limits: LIMITS,
    hysteresis: 0.1,
    budget: 64 * 1048576,
    maxBuilds: 3,
    castShadow: true,
    shadowLevels: 1,
    receiveShadow: true,
    build: this.build.bind(this),
  });
  this.group = this.lod.group;
  this.slots = new Map();
  this.keys = new Int32Array(64);
  this.counts = new Int32Array(64);
  this.stale = new Set();
}

/** Chunk slot i's level k: its trees, or null with none. */
Trees.prototype.build = function (i, k) {
  var key = this.keys[i],
    cx = (key % ACROSS) * CHUNK,
    cy = ((key / ACROSS) | 0) * CHUNK,
    core = this.core,
    ambient = core.envService,
    terrain = core.terrain,
    w = this.writer,
    n = 0;

  // far off, a tree is its wood's floor on the ground (view3d/ground)
  if (k >= 2) return null;
  reset(w);
  for (var j = 0; j < CHUNK; j++)
    for (var i2 = 0; i2 < CHUNK; i2++) {
      var tx = cx + i2,
        ty = cy + j,
        tile = Terrain.convertToIndex(tx, ty);

      if (core.buildingService.get(tile) !== null) continue;
      var code = ambient.getTree(tile);

      if (code === null) continue;
      var s = SHAPE.get(code) || 0;

      if (s === 0) continue;
      var c = terrain.tileCorners(tile, CORNERS),
        h0 = hash(tx, ty, 1),
        h1 = hash(tx, ty, 2),
        ox = 0.5 + (h0 - 0.5) * 0.4,
        oz = 0.5 + (h1 - 0.5) * 0.4,
        y =
          (c[0] * (1 - ox) * (1 - oz) +
            c[1] * ox * (1 - oz) +
            c[2] * (1 - ox) * oz +
            c[3] * ox * oz) *
          STEP;

      tree(
        w,
        k,
        s,
        i2 + ox,
        y,
        j + oz,
        0.75 + hash(tx, ty, 3) * 0.5,
        h0 * 6.283,
        h1,
      );
      n++;
    }
  this.counts[i] = n;
  return w.t > 0 ? finish(w) : null;
};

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
      counts = new Int32Array(self.keys.length * 2);

    keys.set(self.keys);
    counts.set(self.counts);
    self.keys = keys;
    self.counts = counts;
  }
  self.keys[i] = key;
  self.counts[i] = 0;
  self.slots.set(key, i);
  return i;
}

/** The chunks the ground wants taken on, those it let go of let go. */
Trees.prototype.follow = function (ground) {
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

    if (!this.slots.has(key)) slotOf(this, key);
  }
};

/** The Feed's rows: a chunk where scenery, a building or ground changed. */
Trees.prototype.read = function (feed) {
  for (var r = 0; r < feed.count; r++) {
    var kind = feed.kinds[r];

    if (
      kind !== CHANGE.SCENERY &&
      kind !== CHANGE.BUILDING &&
      kind !== CHANGE.GROUND
    )
      continue;
    var t = feed.tiles[r],
      i = this.slots.get(
        (((t >>> 16) / CHUNK) | 0) * ACROSS + (((t & 0xffff) / CHUNK) | 0),
      );

    if (i !== undefined) this.stale.add(i);
  }
};

/** Levels for the eye at (x, y, z), changed chunks rebuilt: whether drawn changed. */
Trees.prototype.update = function (x, y, z) {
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

/** Trees in the chunks shown now. */
Trees.prototype.total = function () {
  var t = 0,
    self = this;

  this.slots.forEach(function (i) {
    if (self.lod.shown[i] >= 0) t += self.counts[i];
  });
  return t;
};

Trees.prototype.dispose = function () {
  this.lod.dispose();
  this.material.dispose();
  this.slots.clear();
};
