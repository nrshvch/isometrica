/**
 * Levels of detail by chunk, not by object: each chunk is one Mesh that
 * draws one of its levels' merged geometries, picked by the distance from a
 * point (the camera) to the chunk's bounds, with hysteresis. A level's
 * geometry is built when first wanted (build callback) and kept until a
 * byte budget drops the least recently shown. Chunk state is typed arrays.
 * Layout and budgets: go3d/knowledge/threejs.md.
 */
import { BufferGeometry, Group, Mesh } from "three";
import { geometryOf } from "./chunkbatch.js";

/**
 * What build gives for a level that is not there yet (it is being made
 * elsewhere): the chunk keeps the level it shows and build is asked again
 * the next update.
 */
export var WAIT = { wait: true };

// what a mesh with nothing to show holds: never the last level's arrays,
// let go of already
var NONE = new BufferGeometry();

/**
 * The level for distance d, given the one shown now (-1 none): limits[k]
 * is where level k ends; a switch waits until d is past the limit by the
 * hysteresis fraction, so a chunk on the line does not flicker.
 */
export function levelFor(d, current, limits, hysteresis) {
  var n = limits.length,
    k = current;

  if (k < 0) {
    for (k = 0; k < n && d >= limits[k]; k++);
    return k;
  }
  while (k < n && d > limits[k] * (1 + hysteresis)) k++;
  while (k > 0 && d < limits[k - 1] * (1 - hysteresis)) k--;
  return k;
}

// distance from (px, py, pz) to the box at b[o..o+5] (x0 y0 z0 x1 y1 z1)
function distance(b, o, px, py, pz) {
  var dx = Math.max(b[o] - px, 0, px - b[o + 3]),
    dy = Math.max(b[o + 1] - py, 0, py - b[o + 4]),
    dz = Math.max(b[o + 2] - pz, 0, pz - b[o + 5]);

  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * @param {{material: import("three").Material, limits: number[],
 *   build: (chunk: number, level: number) => object|null,
 *   hysteresis?: number, budget?: number, maxBuilds?: number,
 *   castShadow?: boolean, unit?: number, shadowLevels?: number, receiveShadow?: boolean,
 *   onShow?: (chunk: number, level: number, was: number) => void}} o
 *   limits: where each level but the last ends (levels = limits.length + 1);
 *   build: shared/mesh geometry for a chunk's level (null: nothing there;
 *   WAIT: not yet);
 *   budget: bytes of geometry kept; maxBuilds: builds an update may do;
 *   unit: world units a unit of the geometries' positions (whole numbers in
 *   an Int16Array, say: half the bytes), 1 without;
 *   shadowLevels: only levels under it cast (the far ones' shadows unseen)
 */
export default function ChunkLod(o) {
  this.material = o.material;
  this.limits = Float64Array.from(o.limits);
  this.levels = o.limits.length + 1;
  this.build = o.build;
  this.hysteresis = o.hysteresis === undefined ? 0.1 : o.hysteresis;
  this.budget = o.budget === undefined ? Infinity : o.budget;
  this.maxBuilds = o.maxBuilds === undefined ? Infinity : o.maxBuilds;
  this.castShadow = !!o.castShadow;
  this.unit = o.unit || 1;
  this.shadowLevels =
    o.shadowLevels === undefined ? this.levels : o.shadowLevels;
  this.receiveShadow = !!o.receiveShadow;
  this.onShow = o.onShow || null;
  this.group = new Group();
  // -1: no level forced
  this.forced = -1;
  this.count = 0;
  this.bytes = 0;
  this.builds = 0;
  this.pending = 0;
  this.stamp = 0;
  this.capacity = 0;
  // chunks removed, their slots for add to take again
  this.free = [];
  this.grow(64);
}

ChunkLod.prototype.grow = function (n) {
  var L = this.levels,
    old = this;

  function more(a, size) {
    var b = new a.constructor(size);

    b.set(a);
    return b;
  }

  if (!this.capacity) {
    this.box = new Float32Array(n * 6);
    this.shown = new Int8Array(n).fill(-1);
    this.geometry = new Array(n * L).fill(null);
    // 0 not built, 1 built (geometry may be null: an empty level)
    this.built = new Uint8Array(n * L);
    this.size = new Float64Array(n * L);
    this.used = new Uint32Array(n * L);
    this.meshes = new Array(n).fill(null);
    this.gone = new Uint8Array(n);
  } else {
    this.box = more(old.box, n * 6);
    var shown = new Int8Array(n).fill(-1);

    shown.set(old.shown);
    this.shown = shown;
    this.geometry = old.geometry.concat(
      new Array((n - this.capacity) * L).fill(null),
    );
    this.built = more(old.built, n * L);
    this.size = more(old.size, n * L);
    this.used = more(old.used, n * L);
    this.meshes = old.meshes.concat(new Array(n - this.capacity).fill(null));
    this.gone = more(old.gone, n);
  }
  this.capacity = n;
};

/**
 * A chunk whose geometry sits at (x, y, z) and whose contents span the box
 * x0..x1, y0..y1, z0..z1 in world units. Returns its index.
 */
ChunkLod.prototype.add = function (x, y, z, x0, y0, z0, x1, y1, z1) {
  if (this.free.length > 0)
    return this.reuse(this.free.pop(), x, y, z, x0, y0, z0, x1, y1, z1);
  if (this.count === this.capacity) this.grow(this.capacity * 2);

  var i = this.count++,
    b = this.box,
    mesh = new Mesh(NONE, this.material);

  b.set([x0, y0, z0, x1, y1, z1], i * 6);
  mesh.castShadow = this.castShadow;
  mesh.receiveShadow = this.receiveShadow;
  mesh.matrixAutoUpdate = false;
  mesh.visible = false;
  mesh.position.set(x, y, z);
  mesh.scale.setScalar(this.unit);
  mesh.updateMatrix();
  this.meshes[i] = mesh;
  this.group.add(mesh);

  return i;
};

// a removed chunk's slot taken by another
ChunkLod.prototype.reuse = function (i, x, y, z, x0, y0, z0, x1, y1, z1) {
  var mesh = this.meshes[i];

  this.box.set([x0, y0, z0, x1, y1, z1], i * 6);
  this.gone[i] = 0;
  this.shown[i] = -1;
  mesh.visible = false;
  mesh.position.set(x, y, z);
  mesh.updateMatrix();

  return i;
};

/**
 * Chunk i gone (out of sight for good): its levels dropped, its mesh
 * hidden, its slot for the next add.
 */
ChunkLod.prototype.remove = function (i) {
  var L = this.levels;

  if (this.gone[i]) return;
  for (var l = 0; l < L; l++) if (this.built[i * L + l]) this.drop(i * L + l);
  this.gone[i] = 1;
  this.shown[i] = -1;
  this.hide(i);
  this.free.push(i);
};

ChunkLod.prototype.hide = function (i) {
  this.meshes[i].visible = false;
  this.meshes[i].geometry = NONE;
};

/** Chunk i's bounds changed (its contents did): x0 y0 z0 x1 y1 z1. */
ChunkLod.prototype.bound = function (i, x0, y0, z0, x1, y1, z1) {
  this.box.set([x0, y0, z0, x1, y1, z1], i * 6);
};

/** Every chunk drawn at level k (0..levels-1), or by distance again (-1). */
ChunkLod.prototype.force = function (k) {
  this.forced = k;
};

// builds chunk i's level k if it is not yet; false: it is not there yet
ChunkLod.prototype.ensure = function (i, k) {
  var e = i * this.levels + k;

  if (this.built[e]) return true;

  var g = this.build(i, k);

  if (g === WAIT) return false;

  var geometry = g && g.triangles ? geometryOf(g) : null;

  this.geometry[e] = geometry;
  this.size[e] = geometry ? sizeOf(geometry) : 0;
  this.bytes += this.size[e];
  this.built[e] = 1;
  this.builds++;

  return true;
};

function sizeOf(geometry) {
  var n = geometry.index ? geometry.index.array.byteLength : 0;

  for (var name in geometry.attributes)
    n += geometry.attributes[name].array.byteLength;
  return n;
}

ChunkLod.prototype.show = function (i, k) {
  var was = this.shown[i],
    geometry = this.geometry[i * this.levels + k],
    mesh = this.meshes[i];

  this.shown[i] = k;
  mesh.visible = !!geometry;
  mesh.castShadow = this.castShadow && k < this.shadowLevels;
  mesh.geometry = geometry || NONE;
  if (this.onShow) this.onShow(i, k, was);
};

/**
 * Picks each chunk's level for the camera at (px, py, pz): builds what is
 * newly wanted (at most maxBuilds; the rest keep their level and wait),
 * then drops what the budget cannot keep. Returns how many chunks changed.
 */
ChunkLod.prototype.update = function (px, py, pz) {
  var L = this.levels,
    changed = 0,
    builds = 0,
    stamp = ++this.stamp;

  this.pending = 0;
  for (var i = 0; i < this.count; i++) {
    if (this.gone[i]) continue;

    var was = this.shown[i],
      k =
        this.forced >= 0
          ? this.forced
          : levelFor(
              distance(this.box, i * 6, px, py, pz),
              was,
              this.limits,
              this.hysteresis,
            );

    if (k !== was) {
      if (!this.built[i * L + k]) {
        if (builds >= this.maxBuilds && was >= 0) {
          this.pending++;
          this.used[i * L + was] = stamp;
          continue;
        }
        if (!this.ensure(i, k)) {
          this.pending++;
          if (was >= 0) this.used[i * L + was] = stamp;
          continue;
        }
        builds++;
      }
      this.show(i, k);
      changed++;
    }
    this.used[i * L + k] = stamp;
  }
  if (this.bytes > this.budget) this.evict();

  return changed;
};

// drops built levels not shown, least recently shown first, to the budget
ChunkLod.prototype.evict = function () {
  var L = this.levels,
    order = [];

  for (var e = 0; e < this.count * L; e++)
    if (this.built[e] && this.shown[(e / L) | 0] !== e % L) order.push(e);
  order.sort(
    function (a, b) {
      return this.used[a] - this.used[b];
    }.bind(this),
  );
  for (var j = 0; j < order.length && this.bytes > this.budget; j++)
    this.drop(order[j]);
};

ChunkLod.prototype.drop = function (e) {
  var geometry = this.geometry[e];

  if (geometry) geometry.dispose();
  this.bytes -= this.size[e];
  this.geometry[e] = null;
  this.size[e] = 0;
  this.built[e] = 0;
};

/**
 * Chunk i's contents changed: its levels are dropped, and the one shown is
 * built again now. Returns the bytes of what was built (what goes up).
 */
ChunkLod.prototype.invalidate = function (i) {
  var L = this.levels,
    k = this.shown[i];

  for (var l = 0; l < L; l++) if (this.built[i * L + l]) this.drop(i * L + l);
  if (k < 0) return 0;
  if (!this.ensure(i, k)) {
    // not there yet: nothing shown until an update finds it
    this.shown[i] = -1;
    this.hide(i);

    return 0;
  }
  this.show(i, k);

  return this.size[i * L + k];
};

/** How many chunks show each level, and what is held. */
ChunkLod.prototype.stats = function () {
  var at = new Array(this.levels).fill(0);

  for (var i = 0; i < this.count; i++)
    if (this.shown[i] >= 0) at[this.shown[i]]++;

  return {
    at: at,
    bytes: this.bytes,
    builds: this.builds,
    pending: this.pending,
  };
};

ChunkLod.prototype.dispose = function () {
  for (var e = 0; e < this.count * this.levels; e++)
    if (this.built[e]) this.drop(e);
};
