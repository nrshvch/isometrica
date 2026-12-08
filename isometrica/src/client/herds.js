import engine from "engine";
import Config from "./config";
import View from "./view";
import RenderLayer from "./renderlayer";
import CoreTerrain from "../core/terrain";
import TerrainType from "../core/terraintype";
import Climate from "../core/climate";
import { COARSE, NEAR, VIEW } from "shared/interest";
import { Store } from "shared/typed";
import { DrawList, Pictures, Visible } from "shared/draw";
import Random, { toss } from "shared/random";

/**
 * The animals - the farms' cows and sheep walking about their pens, and the
 * wild bears roaming the land of a region near the camera (ranges): rows of
 * typed columns stepped once a frame near the camera, not at all further
 * off (nothing there looks at them), drawn only in view, as rows of a draw
 * list after the buildings, each pixel hidden behind what stands nearer.
 * A farm's building view hands in its pens as it is drawn
 * (client/buildingview, the painter's pens in shared/gen/houses) and lets
 * go of them as it goes; its animals come and go with them, the same ones
 * in the same places each time for its tile.
 * See isometrica/.claude/skills/generators/roads-vehicles-smoke.md (Animals).
 */

//what an animal is doing: head down eating, looking about, walking on to
//somewhere else in its pen
var GRAZE = 0,
  STAND = 1,
  WALK = 2;

//its poses as painted (shared/gen/animals POSES), by number
var POSES = ["stand", "step0", "step1", "graze"],
  STANDING = 0,
  STEP = 1,
  EATING = 3;

//the eight ways it faces in the world, anticlockwise from +x
var HEADINGS = ["x+", "x+y+", "y+", "x-y+", "x-", "x-y-", "y-", "x+y-"];

//the kinds, by number, and which of them a pen of cows or sheep is
//made of: mostly the first, now and then the second
var KINDS = ["cow", "brown", "sheep", "black", "polar", "bear"],
  HERDS = {
    cows: { kinds: [0, 1], odd: 0.4 },
    sheep: { kinds: [2, 3], odd: 0.08 },
    polar: { kinds: [4, 4], odd: 0 },
    bear: { kinds: [5, 5], odd: 0 },
  };

//the wild ones' ranges, by number (0 is a farm's pen): no fence, the land of
//a whole region - only the tiles of the zones (core/climate) each lives in,
//never one people cleared or built on, over the water only where it is
//frozen; how likely a region is to have any, and how many at most
var RANGES = [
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

//a region's rolls apart from any farm's
var WILD = 1 << 20;

//how long it grazes, stands, and walks at most, ms; how long a step of its
//legs lasts as it walks; how far it walks at most and at least, tiles
var GRAZE_MS = [5000, 16000],
  STAND_MS = [1500, 5000],
  STEP_MS = 280,
  FAR = 0.9,
  NEAR_ENOUGH = 0.12;

//how many places it tries before it settles for grazing on where it is
var TRIES = 6;

//animals of a pen keep this far apart, as much again as each is long
var APART = 1.1;

var SEED = 0x4e7d;

var ANIMALS = engine.Stats.counter("animals", true),
  ANIMAL_VIEWS = engine.Stats.counter("animals drawn", true),
  TIME = engine.Stats.section("herds"),
  DRAW_TIME = engine.Stats.section("herds: drawn");

function Herds(root) {
  this.root = root;
  //every animal: where it is and where it walks to, in tiles (the middle
  //of tile x, y is x, y); the ground under it, world units; the way it
  //faces (HEADINGS) and what it is (KINDS); what it is doing and for how
  //much longer, ms; how far into its steps; and its pen's slot
  this.animals = Store(
    {
      x: Float64Array,
      y: Float64Array,
      tx: Float64Array,
      ty: Float64Array,
      z: Float32Array,
      heading: Uint8Array,
      kind: Uint8Array,
      state: Uint8Array,
      left: Float32Array,
      gait: Float32Array,
      pen: Uint32Array,
    },
    64,
  );
  //the pens, by slot: the region each is in and its level, and the rest -
  //its grass as [x0, x1, y0, y1] in tiles, its animals' handles - by slot
  this.pens = Store(
    { region: Float64Array, level: Uint8Array, range: Uint8Array },
    16,
  );
  //the regions whose wild ones were rolled: each its range's pen, or null
  this.wild = new Map();
  this.grass = [];
  this.herd = [];
  //each owner's pens - its building view - and what they were made from
  this.owners = new Map();
  //what is drawn a frame: the animals in view, as rows; their pictures by
  //number (pictureOf), whether each is ready this frame and the floats it
  //is drawn from; what of them is on the screen
  this.list = DrawList(64);
  this.pictures = Pictures(PICTURES);
  for (var p = 0; p < PICTURES; p++) this.pictures.add(0, 0, 0, 0);
  this.ready = new Int8Array(PICTURES);
  this.src = new Float32Array(PICTURES * 16);
  this.scratch = new Float32Array(24);
  this.visible = Visible(64);
  this.random = Random(SEED);
  this.listening = false;
}

Herds.prototype.init = function () {
  var go = new engine.GameObject("herds"),
    self = this;

  go.addComponent(new HerdsScript(this));
  this.root.game.logic.world.addGameObject(go);

  //the regions round the camera, as their levels change: each pen's level
  this.root.tilesman.listen(function (key, from, to) {
    var pens = self.pens;

    for (var i = 0; i < pens.count; i++) {
      var p = pens.live[i];

      if (pens.cols.region[p] === key) pens.cols.level[p] = to;
    }

    if (to >= COARSE && !self.wild.has(key)) roam(self, key, to);
    else if (to < COARSE && self.wild.has(key)) {
      var h = self.wild.get(key);

      self.wild.delete(key);
      if (h !== null) drop(self, h);
    }
  });
  this.listening = true;
};

//how many animals there are
Herds.prototype.count = function () {
  return this.animals.count;
};

/**
 * The pens of a farm as owner draws it (client/buildingview), in the world:
 * {kind, n, rects: [x0, x1, y0, y1]} in tiles - and z, how high its ground
 * is, world units - in place of any it had. The same pens again keep the
 * same animals where they are.
 *
 * @param house {Object} the core building: its tile seeds its animals
 */
Herds.prototype.penned = function (owner, house, pens, z) {
  var made = JSON.stringify(pens) + "@" + z,
    had = this.owners.get(owner);

  if (had !== undefined && had.made === made) return;

  this.release(owner);
  if (pens.length === 0) return;

  var tile = house && house.tile !== undefined ? house.tile : 0,
    handles = [],
    self = this;

  pens.forEach(function (pen, k) {
    handles.push(fill(self, pen, z, tile, k));
  });
  this.owners.set(owner, { made: made, pens: handles });
};

//owner's pens gone, and their animals with them: its farm drawn again
//without them, or let go of
Herds.prototype.release = function (owner) {
  var had = this.owners.get(owner),
    self = this;

  if (had === undefined) return;

  had.pens.forEach(function (h) {
    drop(self, h);
  });
  this.owners.delete(owner);
};

//a pen gone, and its animals with it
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
 * The wild ones of a region come near the camera, the same each time: the
 * range of the zone at its middle, its whole land, rolled to have a bear or
 * two on it - or none (null).
 */
function roam(self, key, level) {
  var tm = self.root.tilesman,
    core = self.root.core;

  self.wild.set(key, null);
  if (key < 0 || !core || !core.world || !core.world.terrain) return;

  var n = tm.chunkSize,
    x0 = tm.cornerX(key),
    y0 = tm.cornerY(key),
    zone = Climate.zoneAt(x0 + (n >> 1), y0 + (n >> 1)),
    r;

  for (r = 1; r < RANGES.length; r++) if (RANGES[r].zones[zone.id]) break;
  if (r === RANGES.length || roll(key, WILD, 0) >= RANGES[r].chance) return;

  var pen = {
      kind: RANGES[r].herd,
      n: 1 + Math.floor(roll(key, WILD, 1) * RANGES[r].most),
      rects: [[x0, x0 + n - 1, y0, y0 + n - 1]],
    },
    h = fill(self, pen, 0, key, 0, r);

  self.pens.cols.level[self.pens.slot(h)] = level;
  self.wild.set(key, h);
}

//whether an animal of pen p may stand at x, y: anywhere in a farm's pen; on
//a range, only on its land
function walks(self, p, x, y) {
  var range = RANGES[self.pens.cols.range[p]];

  if (range === null) return true;

  var tx = Math.round(x),
    ty = Math.round(y),
    terrain = self.root.core.world.terrain,
    tile = CoreTerrain.convertToIndex(tx, ty);

  if (!range.zones[Climate.zoneAt(tx, ty).id]) return false;
  if (terrain.clearedTiles[tile]) return false;

  return range.water || terrain.getTerrainType(tile) === TerrainType.grass;
}

//whether its way from x0, y0 to x1, y1 keeps to the land it may stand on
function walksTo(self, p, x0, y0, x1, y1) {
  if (self.pens.cols.range[p] === 0) return true;

  for (var k = 1; k <= 4; k++)
    if (!walks(self, p, x0 + ((x1 - x0) * k) / 4, y0 + ((y1 - y0) * k) / 4))
      return false;

  return true;
}

//how high the ground is at x, y in tiles, world units - the water's
//surface where it is under it (client Terrain draws it at 0)
function groundAt(self, x, y) {
  var terrain = self.root.core.world.terrain,
    gx = x + 0.5,
    gy = y + 0.5,
    ix = Math.floor(gx),
    iy = Math.floor(gy),
    fx = gx - ix,
    fy = gy - iy,
    h =
      (terrain.getGridPointHeight(ix, iy) * (1 - fx) +
        terrain.getGridPointHeight(ix + 1, iy) * fx) *
        (1 - fy) +
      (terrain.getGridPointHeight(ix, iy + 1) * (1 - fx) +
        terrain.getGridPointHeight(ix + 1, iy + 1) * fx) *
        fy;

  return Math.max(h, 0) * Config.tileZStep;
}

/**
 * A pen and its animals: each its kind and its place by the farm's tile,
 * the same every time - put down apart from one another - grazing, the
 * most of them, or about to look up. On a range (RANGES), only where its
 * land is: one with nowhere to stand is left out.
 */
function fill(self, pen, z, tile, k, range) {
  var tm = self.root.tilesman,
    h = self.pens.add(),
    p = self.pens.slot(h),
    rects = pen.rects,
    first = rects[0],
    region = tm.regionOf(
      Math.round((first[0] + first[1]) / 2),
      Math.round((first[2] + first[3]) / 2),
    ),
    herd = HERDS[pen.kind] || HERDS.cows,
    total = 0,
    i;

  self.pens.cols.region[p] = region;
  self.pens.cols.range[p] = range || 0;
  self.pens.cols.level[p] = self.listening ? tm.levelOf(region) : VIEW;
  self.grass[p] = rects;
  self.herd[p] = [];

  rects.forEach(function (r) {
    total += area(r);
  });

  for (i = 0; i < pen.n; i++) {
    var a = self.animals.add(),
      s = self.animals.slot(a),
      c = self.animals.cols,
      n = k * 64 + i;

    c.kind[s] = herd.kinds[roll(tile, n, 1) < herd.odd ? 1 : 0];
    c.pen[s] = p;
    c.z[s] = z;
    c.heading[s] = Math.floor(roll(tile, n, 2) * 8);
    c.state[s] = roll(tile, n, 3) < 0.75 ? GRAZE : STAND;
    c.left[s] = between(GRAZE_MS, roll(tile, n, 4));

    //somewhere on its grass, not on top of another: the first of a few
    //tries clear of them, or the last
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

//a chance for the n-th animal of the farm on tile, the same every time
function roll(tile, n, salt) {
  return toss(SEED, tile, n, 0, salt);
}

function area(r) {
  return Math.max(r[1] - r[0], 0.01) * Math.max(r[3] - r[2], 0.01);
}

function between(range, u) {
  return range[0] + (range[1] - range[0]) * u;
}

//a point on the grass, u and v 0..1: a rect by how much of the grass it
//is, then anywhere in it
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

//how close two of a kind may come, tiles
function apartOf(self, s) {
  var kinds = self.root.generated && self.root.generated.animals,
    k = kinds && kinds[KINDS[self.animals.cols.kind[s]]];

  return (k ? k.length : 0.26) * APART;
}

/**
 * Whether walking from x0, y0 to x1, y1 keeps clear of the others of its
 * pen: of where each stands, and of the way each walking is going.
 */
function clear(self, p, s, x0, y0, x1, y1) {
  var c = self.animals.cols,
    herd = self.herd[p],
    d = apartOf(self, s);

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

//how far point px, py is from the segment a-b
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

//how near two segments come: none if they cross, else the nearest of an
//end of one to the other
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

/**
 * Somewhere else to go: a little way off on the grass it stands on, clear
 * of the others - or, none found, nowhere (false).
 */
function wander(self, s) {
  var c = self.animals.cols,
    p = c.pen[s],
    rects = self.grass[p],
    x = c.x[s],
    y = c.y[s],
    random = self.random;

  for (var t = 0; t < TRIES; t++) {
    var r = rects[Math.floor(random.next() * rects.length)];

    //only on grass it stands on, so its way never leaves the pen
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
    c.heading[s] = headingOf(dx, dy);

    return true;
  }

  return false;
}

function headingOf(dx, dy) {
  return (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8;
}

/**
 * An animal's next ms: grazing, standing about - turning its head another
 * way now and then - or walking on, its legs stepping, till it gets there,
 * or stopping short of one that has come into its way.
 */
function step(self, s, dt, kinds) {
  var c = self.animals.cols,
    random = self.random,
    state = c.state[s];

  if (state === WALK) {
    var kind = kinds[KINDS[c.kind[s]]],
      speed = (kind ? kind.speed : 0.1) / 1000,
      dx = c.tx[s] - c.x[s],
      dy = c.ty[s] - c.y[s],
      left = Math.sqrt(dx * dx + dy * dy),
      by = speed * dt;

    c.gait[s] += dt;

    if (by >= left) {
      c.x[s] = c.tx[s];
      c.y[s] = c.ty[s];
      c.state[s] = random.next() < 0.6 ? GRAZE : STAND;
      c.left[s] = between(
        c.state[s] === GRAZE ? GRAZE_MS : STAND_MS,
        random.next(),
      );
      return;
    }

    var nx = c.x[s] + (dx / left) * by,
      ny = c.y[s] + (dy / left) * by;

    //another come into its way since it set off: it stops and looks
    if (!clear(self, c.pen[s], s, nx, ny, nx, ny)) {
      c.tx[s] = c.x[s];
      c.ty[s] = c.y[s];
      c.state[s] = STAND;
      c.left[s] = between(STAND_MS, random.next());
      return;
    }

    c.x[s] = nx;
    c.y[s] = ny;
    //up and down the hills of its range, out over the ice
    if (self.pens.cols.range[c.pen[s]] !== 0) c.z[s] = groundAt(self, nx, ny);
    return;
  }

  c.left[s] -= dt;
  if (c.left[s] > 0) {
    //looking about
    if (state === STAND && random.next() < dt / 2500)
      c.heading[s] = (c.heading[s] + (random.next() < 0.5 ? 1 : 7)) % 8;
    return;
  }

  //done: off somewhere, or up from grazing to look about, or down again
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

//its pose now, by number (POSES)
function poseOf(c, s) {
  if (c.state[s] === GRAZE) return EATING;
  if (c.state[s] === STAND) return STANDING;

  return STEP + (Math.floor(c.gait[s] / STEP_MS) & 1);
}

function HerdsScript(herds) {
  engine.Component.call(this);
  this.herds = herds;
}

HerdsScript.prototype = Object.create(engine.Component.prototype);
HerdsScript.prototype.profileName = "herds";

/**
 * Once a frame: the animals of the pens near the camera stepped - not a long
 * pause all at once, or they would walk through one another.
 */
HerdsScript.prototype.tick = function (time) {
  var self = this.herds,
    animals = self.animals,
    c = animals.cols,
    levels = self.pens.cols.level,
    kinds = (self.root.generated && self.root.generated.animals) || null,
    dt = Math.min(time.dt, 100);

  if (animals.count === 0 || kinds === null) return;

  engine.Stats.begin(TIME);
  for (var i = animals.count - 1; i >= 0; i--) {
    var s = animals.live[i];

    if (levels[c.pen[s]] >= NEAR) step(self, s, dt, kinds);
  }
  engine.Stats.end(TIME);

  engine.Stats.gauge(ANIMALS, animals.count);
};

/* --- Drawn ------------------------------------------------------------- */

//drawn among the buildings, after them (client/lighting particles): each
//pixel as near as it stands, hidden behind whatever of them stands nearer -
//a barn, a shed, the farmhouse - and over whatever stands behind. Sorted in
//among them, one would be drawn over the whole tile it stands on, or under
//it
Herds.prototype.layer = RenderLayer.buildingsLayer;

//a picture's number: which kind, pose and way it faces as it is seen
//(HEADINGS), and from above or from the side
function pictureOf(kind, pose, seen, top) {
  return ((top ? KINDS.length : 0) + kind) * 32 + pose * 8 + seen;
}

var PICTURES = 2 * KINDS.length * 32;

/**
 * Draws the animals in view through lighting (Lighting particles): each in
 * the pose it is in, the way it faces as it is seen, culled, and put on the
 * screen as the engine would a sprite.
 */
Herds.prototype.draw = function (lighting) {
  var animals = this.animals,
    c = animals.cols,
    levels = this.pens.cols.level,
    kinds = (this.root.generated && this.root.generated.animals) || null,
    list = this.list,
    top = View.top(),
    i;

  list.clear();
  if (animals.count === 0 || kinds === null) return;

  engine.Stats.begin(DRAW_TIME);
  for (i = 0; i < animals.count; i++) {
    var s = animals.live[i];

    if (levels[c.pen[s]] !== VIEW) continue;

    var seen = SEEN_AS[View.heading(HEADINGS[c.heading[s]])];

    list.add(
      c.x[s] * Config.tileSize,
      c.z[s],
      c.y[s] * Config.tileSize,
      pictureOf(c.kind[s], poseOf(c, s), seen, top),
      0,
      s,
    );
  }

  prepare(this, lighting, kinds);

  var visible = this.visible,
    pictures = this.pictures,
    ready = this.ready,
    drawn = 0;

  visible.clear();
  visible.cull(
    list,
    pictures,
    lighting.M,
    lighting.width,
    lighting.height,
    engine.Config.cullMargin || 0,
  );

  for (i = 0; i < visible.count; i++) {
    var r = visible.rows[i],
      p = list.picture[r];

    if (ready[p] !== 1) continue;
    //standing on its ground with heights of its own: over -1 (engine render/deferred)
    lighting.particle(
      visible.sx[i],
      visible.sy[i],
      pictures.width[p],
      pictures.height[p],
      1,
      list.y[r],
      -1,
      this.src,
      p * 16,
    );
    drawn++;
  }
  engine.Stats.end(DRAW_TIME);

  engine.Stats.gauge(ANIMAL_VIEWS, drawn);
};

//the way each heading is seen, by number (HEADINGS)
var SEEN_AS = {};

HEADINGS.forEach(function (h, k) {
  SEEN_AS[h] = k;
});

//what glQuad is told it is drawing for: nothing of an animal shines
var NOBODY = {};

/**
 * Every picture the list uses sized and found on its page, this frame: its
 * size and pivot, and the floats it is drawn from - or not ready.
 */
function prepare(self, lighting, kinds) {
  var list = self.list,
    ready = self.ready,
    scratch = self.scratch,
    sprites = self.root.sprites,
    i;

  ready.fill(-1);

  for (i = 0; i < list.count; i++) {
    var p = list.picture[i];

    if (ready[p] !== -1) continue;

    var top = p >= KINDS.length * 32,
      kind = Math.floor(p / 32) % KINDS.length,
      pose = Math.floor(p / 8) % 4,
      look = kinds[KINDS[kind]],
      seen = look && look.poses[POSES[pose]][HEADINGS[p % 8]];

    ready[p] = 0;
    if (!seen) continue;

    var sprite = top
      ? sprites.topOf(seen.sprite)
      : sprites.getSprite(seen.sprite);

    if (
      !sprite ||
      sprite.width === 0 ||
      sprite.glQuad === undefined ||
      !sprite.glQuad(
        NOBODY,
        lighting.flat,
        lighting.lit,
        lighting.lit && lighting.night,
        scratch,
        8,
      )
    )
      continue;

    self.pictures.set(
      p,
      sprite.width,
      sprite.height,
      top ? sprite.pivotX : seen.pivotX,
      top ? sprite.pivotY : seen.pivotY,
    );
    self.src.set(scratch.subarray(8, 24), p * 16);
    ready[p] = 1;
  }
}

/**
 * Every animal in view, for whatever listens to them (client/audio): its
 * kind's name, where it is in tiles, whether it is looking up - out of the
 * grass - and the call it makes (shared/gen/animals: "moo", "baa").
 */
Herds.prototype.inView = function (fn) {
  var animals = this.animals,
    c = animals.cols,
    levels = this.pens.cols.level,
    kinds = (this.root.generated && this.root.generated.animals) || null;

  for (var i = 0; i < animals.count; i++) {
    var s = animals.live[i],
      name = KINDS[c.kind[s]];

    if (levels[c.pen[s]] === VIEW)
      fn(
        name,
        c.x[s],
        c.y[s],
        c.state[s] !== GRAZE,
        kinds && kinds[name] ? kinds[name].call : null,
      );
  }
};

Herds.POSES = POSES;
Herds.KINDS = KINDS;

export default Herds;
