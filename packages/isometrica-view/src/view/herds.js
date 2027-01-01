/**
 * The farms' animals - cows and sheep walking about their pens - and the
 * wild ones, a bear or two on the land of a region, as 2D's client/herds
 * had them, without a view: rows of typed columns (where,
 * where to, the way it faces, its kind, what it is doing and for how long,
 * how far into its steps, its pen), filled from the farm's tile (toss:
 * the same ones in the same places each time), stepped by whoever draws
 * them, and only while it does. A view hands in a farm's pens (penned) and
 * the regions near (roam), and lets go of them (release, tame);
 * view3d/animals.js draws the rows.
 * See packages/isometrica/.claude/skills/generators/roads-vehicles-smoke.md (Animals).
 */
import { Store } from "shared/typed";
import Random, { toss } from "shared/random";
import { SIZE, cornerX, cornerY } from "isometrica/core/persistence/regions";

// what an animal is doing: head down eating, looking about, walking on
export var GRAZE = 0,
  STAND = 1,
  WALK = 2;

// its poses as modelled (shared/gen/animals POSES), by number
export var STANDING = 0,
  STEP = 1,
  EATING = 3;

// the kinds, by number, and which of them a pen of cows or sheep is made
// of: mostly the first, now and then the second
export var KINDS = ["cow", "brown", "sheep", "black", "polar", "bear"];

var HERDS = {
  cows: { kinds: [0, 1], odd: 0.4 },
  sheep: { kinds: [2, 3], odd: 0.08 },
  polar: { kinds: [4, 4], odd: 0 },
  bear: { kinds: [5, 5], odd: 0 },
};

// the wild ones' ranges, by number (0 is a farm's pen): no fence, the land
// of a whole region - only the tiles of the zones (core/climate) each lives
// in, never one people cleared or built on, over the water only where it is
// frozen; how likely a region is to have any, and how many at most
export var RANGES = [
  null,
  {
    herd: "polar",
    zones: { arctic: true, polar: true },
    water: true,
    chance: 0.3,
    most: 2,
  },
  {
    herd: "bear",
    zones: { temperate: true },
    water: false,
    chance: 0.1,
    most: 2,
  },
];

// a region's rolls apart from any farm's
var WILD = 1 << 20;

// how long it grazes, stands, ms; how long a step of its legs lasts as it
// walks; how far it walks at most and at least, tiles
var GRAZE_MS = [5000, 16000],
  STAND_MS = [1500, 5000],
  STEP_MS = 280,
  FAR = 0.9,
  NEAR_ENOUGH = 0.12,
  // how many places it tries before it settles for grazing where it is
  TRIES = 6,
  // animals of a pen keep this far apart, as much again as each is long
  APART = 1.1,
  SEED = 0x4e7d,
  EIGHTH = Math.PI / 4;

/**
 * @param kinds {Object} shared/gen/animals KINDS: each kind's length
 *        (units, 32 a tile) and speed (tiles a second)
 * @param [land] {Object} the ground the wild ones range over: zone(tx, ty)
 *        a tile's climate zone's id, cleared(tx, ty) whether people did,
 *        dry(tx, ty) whether it is land, height(x, y) the ground there,
 *        steps
 */
export default function Herds(kinds, land) {
  this.land = land || null;
  // every animal: where it is and where it walks to, tiles (the middle of
  // tile x, y is x, y); the ground under it, steps; the way it faces,
  // radians anticlockwise from +x; its kind (KINDS); what it is doing and
  // for how much longer, ms; how far into its steps, ms; its pen's slot
  this.animals = Store(
    {
      x: Float64Array,
      y: Float64Array,
      tx: Float64Array,
      ty: Float64Array,
      z: Float32Array,
      heading: Float32Array,
      kind: Uint8Array,
      state: Uint8Array,
      left: Float32Array,
      gait: Float32Array,
      pen: Uint32Array,
    },
    64,
  );
  this.pens = Store({ owner: Float64Array, range: Uint8Array }, 16);
  // the regions whose wild ones were rolled: each its range's pen, or null
  this.wild = new Map();
  // by pen slot: its grass as [x0, x1, y0, y1] in tiles, its animals
  this.grass = [];
  this.herd = [];
  // by pen slot: the box round its grass, tiles, and its ground, steps -
  // x0, x1, y0, y1, z - for a view to cull a whole pen by
  this.boxes = new Float32Array(16 * 5);
  // each owner's pens (a farm, by its tile) and what they were made from
  this.owners = new Map();
  this.random = Random(SEED);
  this.speeds = new Float32Array(KINDS.length);
  this.apart = new Float32Array(KINDS.length);
  for (var k = 0; k < KINDS.length; k++) {
    var kind = kinds[KINDS[k]];

    this.speeds[k] = kind.speed / 1000;
    this.apart[k] = (kind.length / 32) * APART;
  }
}

Herds.prototype.count = function () {
  return this.animals.count;
};

/**
 * The pens of a farm: [{kind, n, rects: [x0, x1, y0, y1]}] in tiles, on
 * ground z - in place of any the owner (a number: the farm's tile, which
 * seeds its animals) had. The same pens again keep the same animals where
 * they are.
 */
Herds.prototype.penned = function (owner, pens, z) {
  var had = this.owners.get(owner);

  // the very pens it has, on the same ground: nothing to put into words
  if (had !== undefined && had.from === pens && had.z === z) return;

  var made = JSON.stringify(pens) + "@" + z;

  if (had !== undefined && had.made === made) {
    had.from = pens;
    had.z = z;
    return;
  }

  this.release(owner);
  if (pens.length === 0) return;

  var handles = [],
    self = this;

  pens.forEach(function (pen, k) {
    handles.push(fill(self, pen, z, owner, k));
  });
  this.owners.set(owner, { made: made, from: pens, z: z, pens: handles });
};

/** The owner's pens gone, and their animals. */
Herds.prototype.release = function (owner) {
  var had = this.owners.get(owner),
    self = this;

  if (had === undefined) return;

  had.pens.forEach(function (h) {
    drop(self, h);
  });
  this.owners.delete(owner);
};

// a pen gone, and its animals with it
function drop(self, h) {
  var p = self.pens.slot(h);

  if (p < 0) return;
  self.herd[p].forEach(function (a) {
    self.animals.remove(a);
  });
  self.herd[p] = null;
  self.grass[p] = null;
  self.pens.remove(h);
}

/**
 * The wild ones of a region (core/persistence/regions) come near, the same
 * each time: the range of the zone at its middle, its whole land, rolled to
 * have a bear or two on it - or none.
 */
Herds.prototype.roam = function (key) {
  if (this.wild.has(key)) return;
  this.wild.set(key, null);
  if (key < 0 || this.land === null) return;

  var x0 = cornerX(key),
    y0 = cornerY(key),
    zone = this.land.zone(x0 + (SIZE >> 1), y0 + (SIZE >> 1)),
    r;

  for (r = 1; r < RANGES.length; r++) if (RANGES[r].zones[zone]) break;
  if (r === RANGES.length || roll(key, WILD, 0) >= RANGES[r].chance) return;

  this.wild.set(
    key,
    fill(
      this,
      {
        kind: RANGES[r].herd,
        n: 1 + Math.floor(roll(key, WILD, 1) * RANGES[r].most),
        rects: [[x0, x0 + SIZE - 1, y0, y0 + SIZE - 1]],
      },
      0,
      key,
      0,
      r,
    ),
  );
};

/** A region out of reach again: its wild ones gone, until it is near. */
Herds.prototype.tame = function (key) {
  var h = this.wild.get(key);

  this.wild.delete(key);
  if (h !== null && h !== undefined) drop(this, h);
};

/** Whether pen slot p is a range, its animals wild. */
Herds.prototype.ranges = function (p) {
  return this.pens.cols.range[p] > 0;
};

// whether an animal of pen p may stand at x, y: anywhere in a farm's pen;
// on a range, only on its land
function walks(self, p, x, y) {
  var range = RANGES[self.pens.cols.range[p]],
    land = self.land;

  if (range === null) return true;

  var tx = Math.round(x),
    ty = Math.round(y);

  if (!range.zones[land.zone(tx, ty)]) return false;
  if (land.cleared(tx, ty)) return false;

  return range.water || land.dry(tx, ty);
}

// whether its way from x0, y0 to x1, y1 keeps to the land it may stand on
function walksTo(self, p, x0, y0, x1, y1) {
  if (self.pens.cols.range[p] === 0) return true;
  for (var k = 1; k <= 4; k++)
    if (!walks(self, p, x0 + ((x1 - x0) * k) / 4, y0 + ((y1 - y0) * k) / 4))
      return false;

  return true;
}

// the ground at x, y, or the water's face where it is under it
function groundAt(self, x, y) {
  return Math.max(0, self.land.height(x, y));
}

// a pen and its animals: each its kind and its place by the farm's tile,
// the same every time - put down apart from one another - grazing, the
// most of them, or about to look up. On a range (RANGES), only where its
// land is: one with nowhere to stand is left out
function fill(self, pen, z, tile, k, range) {
  var h = self.pens.add(),
    p = self.pens.slot(h),
    rects = pen.rects,
    herd = HERDS[pen.kind] || HERDS.cows,
    total = 0;

  self.pens.cols.owner[p] = tile;
  self.pens.cols.range[p] = range || 0;
  self.grass[p] = rects;
  self.herd[p] = [];
  if ((p + 1) * 5 > self.boxes.length) {
    var grown = new Float32Array((p + 1) * 10);

    grown.set(self.boxes);
    self.boxes = grown;
  }
  self.boxes.set([Infinity, -Infinity, Infinity, -Infinity, z], p * 5);
  rects.forEach(function (r) {
    var b = self.boxes;

    total += area(r);
    b[p * 5] = Math.min(b[p * 5], r[0]);
    b[p * 5 + 1] = Math.max(b[p * 5 + 1], r[1]);
    b[p * 5 + 2] = Math.min(b[p * 5 + 2], r[2]);
    b[p * 5 + 3] = Math.max(b[p * 5 + 3], r[3]);
  });

  for (var i = 0; i < pen.n; i++) {
    var a = self.animals.add(),
      s = self.animals.slot(a),
      c = self.animals.cols,
      n = k * 64 + i;

    c.kind[s] = herd.kinds[roll(tile, n, 1) < herd.odd ? 1 : 0];
    c.pen[s] = p;
    c.z[s] = z;
    c.heading[s] = Math.floor(roll(tile, n, 2) * 8) * EIGHTH;
    c.state[s] = roll(tile, n, 3) < 0.75 ? GRAZE : STAND;
    c.left[s] = between(GRAZE_MS, roll(tile, n, 4));
    c.gait[s] = 0;

    for (var t = 0; t < 8; t++) {
      var at = pointIn(
        rects,
        total,
        roll(tile, n, 10 + 2 * t),
        roll(tile, n, 11 + 2 * t),
      );

      c.x[s] = at[0];
      c.y[s] = at[1];
      if (
        walks(self, p, at[0], at[1]) &&
        clear(self, p, s, at[0], at[1], at[0], at[1])
      )
        break;
    }
    if (!walks(self, p, c.x[s], c.y[s])) {
      self.animals.remove(a);
      continue;
    }
    if (range) c.z[s] = groundAt(self, c.x[s], c.y[s]);
    c.tx[s] = c.x[s];
    c.ty[s] = c.y[s];
    self.herd[p].push(a);
  }

  return h;
}

function roll(tile, n, salt) {
  return toss(SEED, tile, n, 0, salt);
}

function area(r) {
  return Math.max(r[1] - r[0], 0.01) * Math.max(r[3] - r[2], 0.01);
}

function between(range, u) {
  return range[0] + (range[1] - range[0]) * u;
}

// a spot on the rects, as likely on each as it is big
function pointIn(rects, total, u, v) {
  var pick = u * total;

  for (var i = 0; i < rects.length; i++) {
    var r = rects[i],
      a = area(r);

    if (pick < a || i === rects.length - 1) {
      var w = Math.min(1, Math.max(0, pick / a));

      return [r[0] + (r[1] - r[0]) * w, r[2] + (r[3] - r[2]) * v];
    }
    pick -= a;
  }

  return [rects[0][0], rects[0][2]];
}

// whether walking from x0, y0 to x1, y1 keeps clear of the others of its
// pen: of where each stands, and of the way each walking is going
function clear(self, p, s, x0, y0, x1, y1) {
  var c = self.animals.cols,
    herd = self.herd[p],
    d = self.apart[c.kind[s]];

  for (var i = 0; i < herd.length; i++) {
    var o = self.animals.slot(herd[i]);

    if (o < 0 || o === s) continue;

    var near =
      c.state[o] === WALK
        ? segments(x0, y0, x1, y1, c.x[o], c.y[o], c.tx[o], c.ty[o])
        : toSegment(c.x[o], c.y[o], x0, y0, x1, y1);

    if (near < d) return false;
  }

  return true;
}

function toSegment(px, py, ax, ay, bx, by) {
  var dx = bx - ax,
    dy = by - ay,
    l = dx * dx + dy * dy,
    t = l > 0 ? ((px - ax) * dx + (py - ay) * dy) / l : 0;

  t = t < 0 ? 0 : t > 1 ? 1 : t;

  var ex = ax + t * dx - px,
    ey = ay + t * dy - py;

  return Math.sqrt(ex * ex + ey * ey);
}

function segments(ax, ay, bx, by, cx, cy, dx, dy) {
  var d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax),
    d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax),
    d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx),
    d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);

  if (d1 * d2 < 0 && d3 * d4 < 0) return 0;

  return Math.min(
    toSegment(ax, ay, cx, cy, dx, dy),
    toSegment(bx, by, cx, cy, dx, dy),
    toSegment(cx, cy, ax, ay, bx, by),
    toSegment(dx, dy, ax, ay, bx, by),
  );
}

// somewhere else to go: a little way off on the grass it stands on, clear
// of the others - or, none found, nowhere (false)
function wander(self, s) {
  var c = self.animals.cols,
    p = c.pen[s],
    rects = self.grass[p],
    x = c.x[s],
    y = c.y[s],
    random = self.random;

  for (var t = 0; t < TRIES; t++) {
    var r = rects[Math.floor(random.next() * rects.length)];

    if (
      x < r[0] - 1e-6 ||
      x > r[1] + 1e-6 ||
      y < r[2] - 1e-6 ||
      y > r[3] + 1e-6
    )
      continue;

    var a = random.next() * Math.PI * 2,
      far = NEAR_ENOUGH + random.next() * (FAR - NEAR_ENOUGH),
      tx = Math.min(r[1], Math.max(r[0], x + Math.cos(a) * far)),
      ty = Math.min(r[3], Math.max(r[2], y + Math.sin(a) * far)),
      dx = tx - x,
      dy = ty - y;

    if (dx * dx + dy * dy < NEAR_ENOUGH * NEAR_ENOUGH) continue;
    if (!walksTo(self, p, x, y, tx, ty)) continue;
    if (!clear(self, p, s, x, y, tx, ty)) continue;

    c.tx[s] = tx;
    c.ty[s] = ty;
    // the way it goes (2D turned it to the nearest of eight pictures)
    c.heading[s] = Math.atan2(dy, dx);

    return true;
  }

  return false;
}

// an animal's next ms: grazing, standing about - turning its head another
// way now and then - or walking on, its legs stepping, till it gets there,
// or stopping short of one that has come into its way
function step(self, s, dt) {
  var c = self.animals.cols,
    random = self.random,
    state = c.state[s];

  if (state === WALK) {
    var dx = c.tx[s] - c.x[s],
      dy = c.ty[s] - c.y[s],
      left = Math.sqrt(dx * dx + dy * dy),
      by = self.speeds[c.kind[s]] * dt;

    c.gait[s] += dt;

    if (by >= left) {
      c.x[s] = c.tx[s];
      c.y[s] = c.ty[s];
      if (self.pens.cols.range[c.pen[s]] > 0)
        c.z[s] = groundAt(self, c.x[s], c.y[s]);
      c.state[s] = random.next() < 0.6 ? GRAZE : STAND;
      c.left[s] = between(
        c.state[s] === GRAZE ? GRAZE_MS : STAND_MS,
        random.next(),
      );
      return;
    }

    var nx = c.x[s] + (dx / left) * by,
      ny = c.y[s] + (dy / left) * by;

    if (!clear(self, c.pen[s], s, nx, ny, nx, ny)) {
      c.tx[s] = c.x[s];
      c.ty[s] = c.y[s];
      c.state[s] = STAND;
      c.left[s] = between(STAND_MS, random.next());
      return;
    }

    c.x[s] = nx;
    c.y[s] = ny;
    if (self.pens.cols.range[c.pen[s]] > 0) c.z[s] = groundAt(self, nx, ny);
    return;
  }

  c.left[s] -= dt;
  if (c.left[s] > 0) {
    if (state === STAND && random.next() < dt / 2500)
      c.heading[s] += random.next() < 0.5 ? EIGHTH : -EIGHTH;
    return;
  }

  if (random.next() < 0.55 && wander(self, s)) {
    c.state[s] = WALK;
    c.gait[s] = 0;
  } else {
    c.state[s] = state === GRAZE ? STAND : GRAZE;
    c.left[s] = between(
      c.state[s] === GRAZE ? GRAZE_MS : STAND_MS,
      random.next(),
    );
  }
}

/** Every animal's next dt ms. */
Herds.prototype.step = function (dt) {
  var animals = this.animals,
    live = animals.live,
    n = animals.count;

  for (var i = 0; i < n; i++) step(this, live[i], dt);
};

/** The pose (shared/gen/animals POSES) the animal in slot s is in now. */
Herds.prototype.poseOf = function (s) {
  var c = this.animals.cols;

  return c.state[s] === GRAZE
    ? EATING
    : c.state[s] === WALK
      ? STEP + (Math.floor(c.gait[s] / STEP_MS) & 1)
      : STANDING;
};
