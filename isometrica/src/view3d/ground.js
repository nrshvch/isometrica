/**
 * The 3D view's ground: the world's own tiles (core/terrain tileCorners,
 * Terragen's where it is used) meshed by shared/mesh ground() in chunks of
 * CHUNK tiles, coloured flat by what the ground is, streamed by what the
 * camera sees up to full fog, re-meshed when the world's Feed says a tile
 * changed. Chunk state is one byte a chunk. See isometrica/docs/view.md.
 */
import { Box3, Frustum, Matrix4, MeshLambertMaterial } from "three";
import { ChunkBatch } from "engine-three";
import { ground, writer, reset, finish, addQuad } from "shared/mesh";
import Terrain from "../core/terrain";
import Climate from "../core/climate";
import { CHANGE } from "../view/contract";

// tiles a chunk a side (go3d/knowledge/threejs.md: ground and buildings on
// one grid); a step of height in tiles (city-data.md, Units)
export var CHUNK = 48,
  STEP = 0.25;

// chunks across the world (65536 tiles)
var ACROSS = Math.ceil(65536 / CHUNK),
  // a chunk's corners and colours with a tile's margin round it, so walls on
  // its edges see the neighbours (shared/mesh ground)
  SIDE = CHUNK + 2,
  // how high a chunk not yet meshed may reach, steps: its box for the
  // frustum test until its own is known
  LOW = -64,
  HIGH = 400,
  // what one update may mesh at most, chunks and ms
  BUILDS = 6,
  BUILD_MS = 12;

// state a chunk: wanted, meshed (its mesh up), stale (the world changed it)
var WANTED = 1,
  MESHED = 2,
  STALE = 4;

// flat colours by what the ground is
var COLOURS = {
  grass: [104, 140, 72],
  snow: [232, 236, 240],
  sand_dunes: [212, 188, 128],
  savannah: [174, 160, 92],
  rock: [124, 118, 112],
  shore: [196, 182, 140],
  water: [58, 96, 140],
  ice: [196, 214, 230],
};

// as linear light, which three takes vertex colours to be (its output is
// sRGB): the colours above as they are meant to look
Object.keys(COLOURS).forEach(function (k) {
  COLOURS[k] = COLOURS[k].map(function (v) {
    return Math.round(Math.pow(v / 255, 2.2) * 255);
  });
});

// a wood's floor, where a tree stands: the trees' far level, on the ground
var FLOOR = [40, 70, 38].map(function (v) {
    return Math.round(Math.pow(v / 255, 2.2) * 255);
  }),
  UNDER = 0.35;

// the water's surface, and its level in steps (2D draws it flat at 0)
var WATER = 0x3f78a8,
  SEA = 0,
  LIFT = 0.05;

// steps a tile's corners may differ by and still be ground, not rock
var STEEP = 3;

var CORNERS = [0, 0, 0, 0],
  BOX = new Box3(),
  FRUSTUM = new Frustum(),
  M = new Matrix4();

/**
 * @param core {Object} the world (core/logic Logic): its terrain is read
 */
export default function Ground(core) {
  this.core = core;
  this.material = new MeshLambertMaterial({ vertexColors: true });
  this.batch = new ChunkBatch(this.material, { receiveShadow: true });
  this.group = this.batch.group;
  // the sea and rivers: a flat surface at the water's level, a chunk a mesh
  this.waterMaterial = new MeshLambertMaterial({ color: WATER });
  this.water = new ChunkBatch(this.waterMaterial, { receiveShadow: false });
  this.group.add(this.water.group);
  this.waterWriter = writer(1024, 1536);
  this.state = new Uint8Array(ACROSS * ACROSS);
  // the chunks wanted now, nearest the point looked at first
  this.wanted = new Int32Array(256);
  this.order = new Float64Array(256);
  this.count = 0;
  // the chunks meshed (keys), for letting go of what is no longer wanted
  this.meshed = new Int32Array(256);
  this.meshedCount = 0;
  // the corners and colours of one chunk with its margin, reused
  this.corners = new Float32Array(SIDE * SIDE * 4);
  this.colours = new Uint8Array(SIDE * SIDE * 3);
  // the tile box of what is wanted: x0, y0, x1, y1
  this.box = new Float64Array(4);
  this.builds = 0;
}

function colourOf(core, x, y, c, out, o) {
  var a = c[0],
    b = c[1],
    d = c[2],
    e = c[3],
    rgb;

  if (a <= 0 && b <= 0 && d <= 0 && e <= 0)
    rgb = Climate.frozenAt(x, y) ? COLOURS.ice : COLOURS.water;
  else if (a <= 0 || b <= 0 || d <= 0 || e <= 0) rgb = COLOURS.shore;
  else if (
    Math.max(a, b, d, e) - Math.min(a, b, d, e) >= STEEP &&
    Climate.groundAt(x, y) !== "snow"
  )
    rgb = COLOURS.rock;
  else rgb = COLOURS[Climate.groundAt(x, y)] || COLOURS.grass;

  // a little lighter up high and a tile's own shade, so slopes and plains
  // are not one flat green
  var f = 0.94 + Math.min(0.12, (a + b + d + e) * 0.002) + jitter(x, y) * 0.06,
    t = rgb !== COLOURS.grass ? 0 : wooded(core, x, y) ? UNDER : 0;

  out[o] = Math.min(255, (rgb[0] * (1 - t) + FLOOR[0] * t) * f);
  out[o + 1] = Math.min(255, (rgb[1] * (1 - t) + FLOOR[1] * t) * f);
  out[o + 2] = Math.min(255, (rgb[2] * (1 - t) + FLOOR[2] * t) * f);
}

function jitter(x, y) {
  var h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1);

  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) & 0xff) / 255;
}

// a tree on tile x, y with nothing built there (view3d/trees draws it)
function wooded(core, x, y) {
  var tile = Terrain.convertToIndex(x, y);

  return (
    core.envService.getTree(tile) !== null &&
    core.buildingService.get(tile) === null
  );
}

/** Chunk key's ground meshed now, into the batch. */
Ground.prototype.mesh = function (key) {
  var terrain = this.core.terrain,
    cx = key % ACROSS,
    cy = (key / ACROSS) | 0,
    x0 = cx * CHUNK - 1,
    y0 = cy * CHUNK - 1,
    corners = this.corners,
    colours = this.colours,
    i,
    j;

  for (j = 0; j < SIDE; j++)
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
      colourOf(this.core, x, y, CORNERS, colours, k * 3);
    }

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
    });

  this.batch.set(key, g, cx * CHUNK, 0, cy * CHUNK);
  meshWater(this, key, w, h);
  this.builds++;
};

// the water over chunk key: per row, runs of tiles with ground under its
// level as one quad each
function meshWater(self, key, w, h) {
  var corners = self.corners,
    out = self.waterWriter,
    // a little over the bed lying at its level, so the two never fight
    level = SEA * STEP + LIFT,
    i,
    j;

  reset(out);
  for (j = 0; j < h; j++)
    for (i = 0; i < w; i++) {
      if (!under(corners, (j + 1) * SIDE + i + 1)) continue;

      var i0 = i;

      while (i + 1 < w && under(corners, (j + 1) * SIDE + i + 2)) i++;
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
  if (out.t > 0) {
    var cx = key % ACROSS,
      cy = (key / ACROSS) | 0;

    self.water.set(key, finish(out), cx * CHUNK, 0, cy * CHUNK);
  } else self.water.remove(key);
}

// whether the tile at k of a chunk's corners is water (core/terrain
// getTerrainType: no corner over its level) or dips under it
function under(corners, k) {
  var a = corners[k * 4],
    b = corners[k * 4 + 1],
    c = corners[k * 4 + 2],
    d = corners[k * 4 + 3];

  return (
    Math.min(a, b, c, d) < SEA || (a <= SEA && b <= SEA && c <= SEA && d <= SEA)
  );
}

function push(self, key, d) {
  if (self.count === self.wanted.length) {
    var w = new Int32Array(self.count * 2),
      o = new Float64Array(self.count * 2);

    w.set(self.wanted);
    o.set(self.order);
    self.wanted = w;
    self.order = o;
  }
  self.wanted[self.count] = key;
  self.order[self.count] = d;
  self.count++;
}

// the wanted list sorted nearest first (insertion sort: a few hundred)
function sort(self) {
  var w = self.wanted,
    o = self.order;

  for (var i = 1; i < self.count; i++) {
    var k = w[i],
      d = o[i],
      j = i - 1;

    for (; j >= 0 && o[j] > d; j--) {
      w[j + 1] = w[j];
      o[j + 1] = o[j];
    }
    w[j + 1] = k;
    o[j + 1] = d;
  }
}

/**
 * The chunks the camera sees up to full fog: within `reach` tiles of the
 * eye along the ground (nothing nearer than that is fogged out, whatever
 * its height) and inside camera's frustum. tx, ty the point looked at.
 */
Ground.prototype.want = function (camera, ex, ey, reach, tx, ty) {
  var state = this.state,
    c0x = Math.max(0, Math.floor((ex - reach) / CHUNK)),
    c0y = Math.max(0, Math.floor((ey - reach) / CHUNK)),
    c1x = Math.min(ACROSS - 1, Math.floor((ex + reach) / CHUNK)),
    c1y = Math.min(ACROSS - 1, Math.floor((ey + reach) / CHUNK)),
    box = this.box,
    cx,
    cy,
    i;

  for (i = 0; i < this.count; i++) state[this.wanted[i]] &= ~WANTED;
  this.count = 0;

  camera.updateMatrixWorld();
  M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  FRUSTUM.setFromProjectionMatrix(M);
  box[0] = box[1] = Infinity;
  box[2] = box[3] = -Infinity;

  for (cy = c0y; cy <= c1y; cy++)
    for (cx = c0x; cx <= c1x; cx++) {
      var x0 = cx * CHUNK,
        y0 = cy * CHUNK,
        x1 = x0 + CHUNK,
        y1 = y0 + CHUNK,
        nx = Math.max(x0 - ex, 0, ex - x1),
        ny = Math.max(y0 - ey, 0, ey - y1);

      if (nx * nx + ny * ny > reach * reach) continue;

      var key = cy * ACROSS + cx,
        mesh = state[key] & MESHED ? this.batch.meshes.get(key) : null;

      if (mesh && mesh.geometry.boundingBox) {
        BOX.copy(mesh.geometry.boundingBox);
        BOX.min.x += x0;
        BOX.max.x += x0;
        BOX.min.z += y0;
        BOX.max.z += y0;
      } else {
        BOX.min.set(x0, LOW * STEP, y0);
        BOX.max.set(x1, HIGH * STEP, y1);
      }
      if (!FRUSTUM.intersectsBox(BOX)) continue;

      var mx = Math.max(x0 - tx, 0, tx - x1),
        my = Math.max(y0 - ty, 0, ty - y1);

      state[key] |= WANTED;
      push(this, key, mx * mx + my * my);
      if (x0 < box[0]) box[0] = x0;
      if (y0 < box[1]) box[1] = y0;
      if (x1 > box[2]) box[2] = x1;
      if (y1 > box[3]) box[3] = y1;
    }

  sort(this);
  if (this.count === 0) box[0] = box[1] = box[2] = box[3] = 0;
};

/**
 * Meshes what is wanted and not meshed, or stale, nearest first (a few an
 * update), and lets go of what is no longer wanted. Whether it changed
 * anything drawn.
 */
Ground.prototype.update = function () {
  var state = this.state,
    changed = false,
    built = 0,
    start = performance.now(),
    i,
    n;

  // let go of what is meshed and no longer wanted
  for (i = 0, n = 0; i < this.meshedCount; i++) {
    var m = this.meshed[i];

    if (state[m] & WANTED) this.meshed[n++] = m;
    else {
      this.batch.remove(m);
      this.water.remove(m);
      state[m] = 0;
      changed = true;
    }
  }
  this.meshedCount = n;

  for (i = 0; i < this.count; i++) {
    var key = this.wanted[i],
      s = state[key];

    if (s & MESHED && !(s & STALE)) continue;
    if (built >= BUILDS || performance.now() - start > BUILD_MS) break;
    this.mesh(key);
    built++;
    changed = true;
    if (!(s & MESHED)) {
      if (this.meshedCount === this.meshed.length) {
        var more = new Int32Array(this.meshedCount * 2);

        more.set(this.meshed);
        this.meshed = more;
      }
      this.meshed[this.meshedCount++] = key;
    }
    state[key] = WANTED | MESHED;
  }

  return changed;
};

/** 0..1: the chunks wanted that are meshed as the world is now. */
Ground.prototype.progress = function () {
  if (this.count === 0) return 0;

  var done = 0;

  for (var i = 0; i < this.count; i++)
    if ((this.state[this.wanted[i]] & (MESHED | STALE)) === MESHED) done++;

  return done / this.count;
};

/** Whether chunk key is wanted now. */
Ground.prototype.isWanted = function (key) {
  return (this.state[key] & WANTED) !== 0;
};

/** Whether tile's chunk is meshed. */
Ground.prototype.shows = function (tile) {
  var key =
    (((tile >>> 16) / CHUNK) | 0) * ACROSS + (((tile & 0xffff) / CHUNK) | 0);

  return (this.state[key] & MESHED) !== 0;
};

function stale(self, x, y) {
  if (x < 0 || y < 0 || x > 0xffff || y > 0xffff) return;

  var key = ((y / CHUNK) | 0) * ACROSS + ((x / CHUNK) | 0);

  if (self.state[key] & MESHED) self.state[key] |= STALE;
}

/**
 * The Feed's rows read: chunks whose ground changed marked stale, and the
 * neighbour across an edge (its walls read this tile's corners).
 */
Ground.prototype.read = function (feed) {
  var any = false;

  for (var i = 0; i < feed.count; i++) {
    var kind = feed.kinds[i],
      t = feed.tiles[i],
      x = t & 0xffff,
      y = t >>> 16;

    // a tree gone or built over: the wood's floor under it too
    if (kind === CHANGE.SCENERY || kind === CHANGE.BUILDING) {
      stale(this, x, y);
      any = true;
    }
    if (kind !== CHANGE.GROUND) continue;

    stale(this, x, y);
    stale(this, x - 1, y);
    stale(this, x + 1, y);
    stale(this, x, y - 1);
    stale(this, x, y + 1);
    any = true;
  }

  return any;
};

Ground.prototype.dispose = function () {
  this.batch.dispose();
  this.water.dispose();
  this.material.dispose();
  this.waterMaterial.dispose();
  this.state.fill(0);
  this.count = this.meshedCount = 0;
};
