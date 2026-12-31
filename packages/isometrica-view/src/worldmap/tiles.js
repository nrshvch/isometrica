/**
 * The map's tiles for whoever draws it: asked for by urgency, read from the
 * world's files or from what this browser kept, worked out on a worker
 * where neither has them - and on the page, a few ms a frame, while that
 * worker is still making its Earth. What came is kept by a budget of bytes.
 */
import Jobs from "shared/jobs";
import Lru from "shared/lru";
import Terrain from "isometrica/core/terrain";
import { Sampling, printOf } from "./sample";
import { across, levelsOf, nameOf } from "./levels";
import { madeOf } from "./made";

// bytes of tiles kept on the page; ms a frame the page works tiles out for;
// how long the workers are left once the map is put away, ms
var BUDGET = 48 << 20,
  SLICE = 6,
  LINGER = 60000;

var one = null;

/** The page's Tiles, for the world its ground is of - null without one. */
export function tiles() {
  var ground = Terrain.ground();

  if (ground === null || typeof Worker === "undefined") return null;
  if (one === null || one.ground !== ground) one = new Tiles(ground);

  return one;
}

function Tiles(ground) {
  this.ground = ground;
  this.print = printOf(ground.seed, ground.height);
  this.url = madeOf(this.print);
  this.levels = levelsOf(this.url !== null);
  this.kept = new Lru(BUDGET);
  // who hears a tile came: fn(key)
  this.onTile = null;
  this.reader = null;
  this.makers = [];
  this.warm = false;
  this.missed = new Set();
  this.wanted = new Map();
  this.own = null;
  this.closing = 0;

  var self = this;

  this.reads = new Jobs(
    function (w, key) {
      self.post(self.reader, key, false);
    },
    { flight: 6 },
  );
  // an Earth each: a few, and cores left for the game
  this.many = Math.max(
    1,
    Math.min(3, (navigator.hardwareConcurrency || 2) >> 1),
  );
  this.makes = new Jobs(
    function (w, key) {
      self.post(self.makers[w], key, true);
    },
    { workers: this.many, flight: 1 },
  );
}

export function keyOf(l, i, j) {
  return l * 65536 + j * 256 + i;
}

Tiles.prototype.about = function (key) {
  var level = this.levels[Math.floor(key / 65536)],
    i = key & 255,
    j = (key >> 8) & 255,
    span = level.step * level.size;

  return {
    key: key,
    print: this.print,
    seed: this.ground.seed,
    name: nameOf(level, i, j),
    step: level.step,
    size: level.size,
    x: i * span,
    y: j * span,
  };
};

/** Whether level l comes from the world's files. */
Tiles.prototype.made = function (l) {
  return this.url !== null && this.levels.length - l > 4;
};

Tiles.prototype.post = function (worker, key, make) {
  var m = this.about(key);

  m.make = make;
  if (!make && this.made(key / 65536)) m.url = this.url(m.name);
  worker.postMessage(m);
};

Tiles.prototype.start = function () {
  var worker = new Worker(new URL("./map.worker.js", import.meta.url), {
      type: "module",
    }),
    self = this;

  worker.onmessage = function (e) {
    var m = e.data;

    if (m.warm) {
      self.warm = true;
      return;
    }
    (m.make ? self.makes : self.reads).done(m.key);
    if (m.make) self.warm = true;
    if (m.data !== null) self.came(m.key, m.data);
    else if (!m.make) self.missed.add(m.key);
    self.pump();
  };

  return worker;
};

Tiles.prototype.came = function (key, data) {
  this.missed.delete(key);
  this.kept.set(key, data, data.length);
  if (this.onTile !== null) this.onTile(key);
};

/** The tile's texels, or undefined till they come. */
Tiles.prototype.get = function (key) {
  return this.kept.get(key);
};

/** What is wanted now, all of it: key -> urgency, the lowest first. */
Tiles.prototype.want = function (wanted) {
  this.wanted = wanted;
  this.pump();
};

Tiles.prototype.pump = function () {
  var self = this,
    wanted = this.wanted;

  function still(key) {
    return wanted.has(key);
  }

  this.reads.prune(still);
  this.makes.prune(still);
  wanted.forEach(function (urgency, key) {
    if (self.kept.has(key)) return;
    (self.missed.has(key) ? self.makes : self.reads).ask(key, urgency);
  });
  if (this.reads.waiting && this.reader === null) this.reader = this.start();
  this.reads.pump();
  if (this.makers.length) this.makes.pump();
};

/**
 * A frame's worth of the page's own work, till the worker has its Earth:
 * the most urgent tile no worker is at yet. Whether there is more to do.
 */
Tiles.prototype.work = function () {
  if (this.warm || this.makes.flying === 0) {
    this.own = null;
    return false;
  }

  var self = this,
    key = -1,
    least = Infinity;

  if (this.own === null || !this.wanted.has(this.own.key)) {
    this.own = null;
    this.missed.forEach(function (k) {
      var urgency = self.wanted.get(k);

      if (urgency !== undefined && urgency < least && !self.kept.has(k)) {
        least = urgency;
        key = k;
      }
    });
    if (key < 0) return false;

    var a = this.about(key);

    this.own = {
      key: key,
      about: a,
      sampling: new Sampling(this.ground.height, a.x, a.y, a.step, a.size),
    };
  }
  if (this.own.sampling.run(performance.now() + SLICE)) {
    var done = this.own;

    this.own = null;
    this.reader.postMessage(
      Object.assign({ keep: done.sampling.data }, done.about),
    );
    this.makes.drop(done.key);
    this.came(done.key, done.sampling.data);
  }

  return true;
};

/** The map up, or put away: the workers go a while after. */
Tiles.prototype.show = function (on) {
  var self = this;

  clearTimeout(this.closing);
  if (on) {
    // seconds each, making their Earths: begun before a tile needs one
    while (this.makers.length < this.many) {
      var worker = this.start();

      worker.postMessage({ warm: true, seed: this.ground.seed });
      this.makers.push(worker);
    }
    return;
  }

  this.onTile = null;
  this.own = null;
  this.want(new Map());
  this.closing = setTimeout(function () {
    if (self.reader !== null) self.reader.terminate();
    self.makers.forEach(function (w) {
      w.terminate();
    });
    self.reader = null;
    self.makers = [];
    self.warm = false;
    // what was in flight will not be answered
    self.reads.sent.clear();
    self.reads.load.fill(0);
    self.makes.sent.clear();
    self.makes.load.fill(0);
  }, LINGER);
};

/** The keys of level l's tiles over x0..x1, y0..y1 (tiles), to fn. */
Tiles.prototype.over = function (l, x0, y0, x1, y1, fn) {
  var level = this.levels[l],
    span = level.step * level.size,
    n = across(level),
    i0 = Math.max(0, Math.floor(x0 / span)),
    j0 = Math.max(0, Math.floor(y0 / span)),
    i1 = Math.min(n - 1, Math.floor(x1 / span)),
    j1 = Math.min(n - 1, Math.floor(y1 / span));

  for (var j = j0; j <= j1; j++)
    for (var i = i0; i <= i1; i++) fn(keyOf(l, i, j), i * span, j * span, span);
};
