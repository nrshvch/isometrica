/**
 * What stood on a tile being cleared, standing until the bulldozer gets
 * there, and the trees going over - pushed by its blade or knocked down by
 * a blast - with the dust of it, as 2D's client/clearworks, felling and
 * explosion had them, without a view: rows of typed columns, told by the
 * core's own events and works.view, stepped by whoever draws them
 * (view3d/felling.js). See packages/isometrica/.claude/skills/buildings/going-up.md
 * (Clearing ground).
 */
import Events from "shared/events";
import { Store } from "shared/typed";
import Random from "shared/random";
import Ambient from "isometrica/core/ambient";
import Buildings from "isometrica/core/buildings";
import Terrain from "isometrica/core/terrain";
import Rotation from "isometrica/core/rotation";
import Works from "isometrica/core/works";
import BuildingClassCode from "isometrica/data/classcode";
import BuildingCode from "isometrica/data/buildingcode";
import TREES from "isometrica/data/trees";
import { FALLING } from "isometrica/shared/gen/trees";
import { DUST, UP } from "./puffs";

// what a row is doing: held till a blade gets there; a tree a blast will
// get to, standing yet; going over (and lying, and fading)
export var HELD = 0,
  DUE = 1,
  GOING = 2;

// how long a tree shudders before it goes, ms, how far, tiles (2D's pixel),
// and how long each way; how long it takes to go over; how long it lies
// there, and takes going, a pixel at a time
export var SHUDDER_MS = 260,
  SHAKE = 1 / 32,
  SHAKE_MS = 45,
  FALL_MS = 700,
  LIE_MS = 1300,
  GO_MS = 600;

// how long after it is pushed it lies on the ground, ms
export var LANDS = SHUDDER_MS + FALL_MS;

// the ways a tree goes, by number, and each along x and y
export var WAYS = ["x+", "x-", "y+", "y-"],
  ALONG = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

// a blast's fuse, then how long it takes to get to a tree next to what blew
// up, and a tile more, ms (2D client/explosion, buildman)
var FUSE_MS = 500,
  GETS_MS = 220,
  TILE_MS = 240 * 0.6,
  // how often what is held is looked over for a tile nobody is coming to, ms
  LOOK_MS = 500,
  // puffs along a tree as it lands, and how far along; puffs where what
  // stood on a tile goes
  PUFFS = 5,
  LONG = 1.4,
  BURST = 9,
  SEED = 0xfe11;

// the codes of the trees that stand tall, to go over
var KIND = new Map();

TREES.TREES.forEach(function (t) {
  KIND.set(t.code, t.kind);
});

/**
 * @param core {Object} the client's world (core/logic Logic)
 * @param puffs {Puffs} where the dust goes (view/puffs)
 * @param height {function(number, number): number} the ground's height at
 *        x, y, tiles up
 */
export default function Fells(core, puffs, height) {
  this.core = core;
  this.puffs = puffs;
  this.height = height;
  // a row a thing: its tile; its code, a tree's or a rock's; its quarter
  // turns; which way it goes or lies (WAYS), 4 for neither; what it is
  // doing, and how far into it, ms (DUE: below nought till the blast is
  // there); whether it stays lying once it is down
  this.rows = Store(
    {
      tile: Float64Array,
      code: Int32Array,
      rock: Uint8Array,
      turns: Uint8Array,
      way: Uint8Array,
      state: Uint8Array,
      t: Float32Array,
      stays: Uint8Array,
    },
    32,
  );
  // tile -> its row's handle
  this.on = new Map();
  // changed since whoever draws them last looked: what stands (still), and
  // the chunks' own plants on these tiles, to be looked at again
  this.still = false;
  this.tiles = [];
  // told since the last step: trees a blast knocked over, the rubble laid,
  // tiles cleared
  this.knocked = [];
  this.rubble = [];
  this.cleared = [];
  this.looked = 0;
  this.now = 0;
  this.random = Random(SEED);
  this._subs = [];
  listen(this);
}

function listen(self) {
  var core = self.core,
    works = core.works;

  function on(host, id, fn) {
    self._subs.push([host, id, Events.on(host, id, fn)]);
  }

  on(core.envService, Ambient.events.sceneryRemove, function (sender, tile) {
    if (!coming(self, tile)) return;

    var had = core.envService.had(tile);

    if (had.rock !== null) hold(self, tile, had.rock, 1, 0, 4);
    else if (had.tree !== null)
      hold(self, tile, had.tree, 0, TREES.tileTurns(tile), 4);
  });
  on(core.buildings, Buildings.events.buildingRemoved, function (sender, m) {
    var b = m.building || m,
      fallen = b.look && b.look.fallen;

    if (
      !b.data ||
      b.data.classCode !== BuildingClassCode.tree ||
      !coming(self, b.tile)
    )
      return;
    if (fallen)
      hold(
        self,
        b.tile,
        fallen.code,
        0,
        turnsOf(b.tile, fallen),
        WAYS.indexOf(fallen.way),
      );
    else if (KIND.has(b.data.buildingCode))
      hold(self, b.tile, b.data.buildingCode, 0, Rotation.turns(b.rotation), 4);
  });
  on(core.buildings, Buildings.events.buildingBuilt, function (sender, m) {
    var b = m.building || m;

    if (!b.data || b.data.variantOf !== BuildingCode.rubble) return;
    if (b.look && b.look.fallen) self.knocked.push(b);
    else if (b.look && b.look.of) self.rubble.push(b.tile);
  });
  on(core.terrain, Terrain.events.tileCleared, function (sender, tile) {
    if (coming(self, tile)) self.cleared.push(tile);
  });
  if (!works) return;
  // what the works are asked and tell (core/works view), nobody else
  // showing them
  self.view = {
    added: nothing,
    leaving: nothing,
    removed: nothing,
    knocked: function () {
      return -1;
    },
    reaching: function (tile, heading) {
      reaching(self, tile, heading);
    },
    reached: function (tile) {
      burst(self, tile);
    },
  };
  if (works.view === null) works.view = self.view;
}

function nothing() {}

function turnsOf(tile, fallen) {
  return fallen.world
    ? TREES.tileTurns(tile)
    : Rotation.turns(fallen.rotation || 0);
}

// whether a bulldozer is on its way to tile
function coming(self, tile) {
  var works = self.core.works;

  return (!!works && works.waits(tile)) || self.core.terrain.beingCleared(tile);
}

function hold(self, tile, code, rock, turns, way) {
  var s = row(self, tile),
    c = self.rows.cols;

  c.code[s] = code;
  c.rock[s] = rock;
  c.turns[s] = turns;
  c.way[s] = way < 0 ? 4 : way;
  c.state[s] = HELD;
  self.still = true;
}

function row(self, tile) {
  drop(self, tile);

  var h = self.rows.add(),
    s = self.rows.slot(h);

  self.on.set(tile, h);
  self.rows.cols.tile[s] = tile;

  return s;
}

function slotOn(self, tile) {
  var h = self.on.get(tile);

  return h === undefined ? -1 : self.rows.slot(h);
}

function drop(self, tile) {
  var h = self.on.get(tile);

  if (h === undefined) return;
  self.on.delete(tile);
  if (self.rows.cols.state[self.rows.slot(h)] !== GOING) self.still = true;
  self.rows.remove(h);
}

// the way along the tiles nearest a heading (core/works HEADINGS): aslant,
// one way or the other of it, by the tile (2D felling)
export function wayOf(heading, tile) {
  var h = Works.HEADINGS[heading];

  return WAYS.indexOf(
    h.length <= 2 ? h : (tile | 0) & 1 ? h.slice(0, 2) : h.slice(2),
  );
}

// a blade got to tile, going heading (-1: none did, it is built over): a
// tree standing there goes over the way it is pushed, anything else is gone
// in the dust
function reaching(self, tile, heading) {
  var s = slotOn(self, tile),
    c = self.rows.cols;

  if (s < 0 || c.state[s] !== HELD) return;
  if (
    heading < 0 ||
    c.rock[s] ||
    c.way[s] !== 4 ||
    FALLING.indexOf(KIND.get(c.code[s])) < 0
  )
    return drop(self, tile);
  c.way[s] = wayOf(heading, tile);
  c.state[s] = GOING;
  c.t[s] = 0;
  self.still = true;
}

// a cloud of dust going up all over a tile
function burst(self, tile) {
  var x = Terrain.extractX(tile),
    y = Terrain.extractY(tile),
    r = self.random;

  for (var k = 0; k < BURST; k++)
    dust(
      self,
      x + (r.next() - 0.5) * 0.8,
      y + (r.next() - 0.5) * 0.8,
      r.next() * 6,
      0,
      0,
    );
}

function dust(self, x, y, up, vx, vy) {
  self.puffs.out(DUST, x, y, self.height(x, y) + up / UP, self.now, vx, vy);
}

// down on the ground: dust along the length of it, thrown out from under
function landed(self, s) {
  var c = self.rows.cols,
    v = ALONG[c.way[s]],
    x = Terrain.extractX(c.tile[s]),
    y = Terrain.extractY(c.tile[s]),
    r = self.random;

  for (var i = 0; i < PUFFS; i++) {
    var d = 0.25 + (LONG * (i + r.next() * 0.5)) / PUFFS,
      side = (r.next() - 0.5) * 0.5;

    dust(
      self,
      x + v[0] * d - v[1] * side,
      y + v[1] * d + v[0] * side,
      r.next() * 4,
      -v[1] * side * 16,
      v[0] * side * 16,
    );
  }
}

// the trees a blast knocked over since the last step, standing till it gets
// to them: from the middle of what blew up - the heaps it left first
function blast(self) {
  var x = 0,
    y = 0,
    n = self.rubble.length,
    c = self.rows.cols;

  self.rubble.forEach(function (t) {
    x += Terrain.extractX(t) / n;
    y += Terrain.extractY(t) / n;
  });
  self.knocked.forEach(function (b) {
    if (self.core.buildingService.get(b.tile) !== b) return;

    var f = b.look.fallen,
      s = row(self, b.tile),
      d =
        n === 0
          ? 1
          : Math.max(
              Math.abs(Terrain.extractX(b.tile) - x),
              Math.abs(Terrain.extractY(b.tile) - y),
            );

    c = self.rows.cols;
    c.code[s] = f.code;
    c.turns[s] = turnsOf(b.tile, f);
    c.way[s] = WAYS.indexOf(f.way);
    c.stays[s] = 1;
    c.state[s] = DUE;
    c.t[s] = -(FUSE_MS + GETS_MS + d * TILE_MS);
    self.still = true;
    self.tiles.push(b.tile);
  });
}

/**
 * Whether the plant of tile is one of these, not the chunk's own: a tree a
 * blast knocked down, till it is down.
 */
Fells.prototype.has = function (tile) {
  return this.on.has(tile);
};

/**
 * What was told since taken in, then dt ms more, at now (ms, the clock of
 * the puffs). seen(tile): whether it is in reach of the eye - a tree out of
 * it is just gone, or down. Whether anything moves, or changed.
 */
Fells.prototype.step = function (now, dt, seen) {
  var rows = this.rows,
    self = this,
    changed = this.still,
    i;

  this.now = now;
  if (this.knocked.length > 0) blast(this);
  if (this.cleared.length > 0)
    this.cleared.forEach(function (tile) {
      // nothing there to wait for a bulldozer: in its dust, there and then
      if (
        !self.on.has(tile) &&
        self.core.buildingService.get(tile) === null &&
        seen(tile)
      )
        burst(self, tile);
    });
  this.knocked.length = this.rubble.length = this.cleared.length = 0;
  this.looked += dt;
  if (this.looked >= LOOK_MS) {
    this.looked = 0;
    for (i = rows.count - 1; i >= 0; i--) {
      var h = rows.live[i];

      if (rows.cols.state[h] === HELD && !coming(this, rows.cols.tile[h]))
        drop(this, rows.cols.tile[h]);
    }
  }
  for (i = rows.count - 1; i >= 0; i--) {
    var s = rows.live[i],
      c = rows.cols,
      tile = c.tile[s];

    if (c.state[s] === HELD) continue;
    changed = true;
    if (!seen(tile)) {
      if (c.stays[s]) this.tiles.push(tile);
      drop(this, tile);
      continue;
    }

    var was = c.t[s],
      t = (c.t[s] += dt);

    if (c.state[s] === DUE) {
      if (t < 0) continue;
      c.state[s] = GOING;
      this.still = true;
    }
    if (was < LANDS && t >= LANDS) landed(this, s);
    if (t >= (c.stays[s] ? LANDS : LANDS + LIE_MS + GO_MS)) {
      // the chunk's own from here on, lying as it does
      if (c.stays[s]) this.tiles.push(tile);
      drop(this, tile);
    }
  }

  return changed || this.still;
};

/**
 * How the tree going over in slot s is now, into out: how far over
 * (radians), how far to a side it shakes (tiles), how much of it is gone
 * (0..1).
 */
Fells.prototype.pose = function (s, out) {
  var t = this.rows.cols.t[s],
    k = Math.min(1, Math.max(0, (t - SHUDDER_MS) / FALL_MS));

  out[0] = (k * k * Math.PI) / 2;
  out[1] =
    t < SHUDDER_MS && t > 0
      ? Math.floor(t / SHAKE_MS) % 2
        ? SHAKE
        : -SHAKE
      : 0;
  out[2] = Math.min(1, Math.max(0, (t - LANDS - LIE_MS) / GO_MS));

  return out;
};

Fells.prototype.dispose = function () {
  this._subs.forEach(function (s) {
    Events.off(s[0], s[1], s[2]);
  });
  this._subs = [];
  if (this.core.works && this.core.works.view === this.view)
    this.core.works.view = null;
};
