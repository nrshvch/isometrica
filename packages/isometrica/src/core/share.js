import Server from "./server";
import { refusal } from "./persistence/refusal";
import { Feed, Shares } from "world-sync/shares";
import {
  TREE,
  assemble,
  decode,
  encode,
  readRow,
  regionOfTile,
  split,
  splittable,
} from "./persistence/regions";

/**
 * A server's share of the world: the regions of a node of the regions'
 * quadtree UP levels above them, in a world (Logic) of their own moved on
 * by a server (core/server) - commands in, frames out - and kept a record a
 * region (core/persistence/regions), only those changed written. Copies
 * come in from its last whole copy and the frames since (world-sync/shares
 * Feed). A bulldozer whose next tile is another share's is let go of there
 * (Works#release) and handed to that one (adopt). Nothing of where it runs:
 * the hub in a thread (core/sharehub) or a server's (apps/server's Durable
 * Object). See packages/isometrica/.claude/skills/buildings/shares.md.
 */

//a share is 16 by 16 regions, 384 tiles across
export var UP = 4;

export var SHARES = Shares(TREE, UP);

//names counted apart: a share's every this many, from its index
var EVERY = Math.pow(4, SHARES.level);

//a Storage with nothing in it, that keeps nothing: a share's rows go where
//its keeper says (#keep)
var NOWHERE = {
  length: 0,
  getItem: function () {
    return null;
  },
  setItem: function () {},
  removeItem: function () {},
  key: function () {
    return null;
  },
};

/**
 * The share a tile is in.
 *
 * @param tile {number} (y << 16) ^ x
 * @returns {number}
 */
export function shareOfTile(tile) {
  return SHARES.shareOf(regionOfTile(tile));
}

/**
 * What a share's world is made with - and every copy of it: the game's
 * options, the tiles it owns, its names apart from the other shares'.
 *
 * @param key {number} the share
 * @param options {Object} Logic options
 * @returns {Object}
 */
export function worldOptions(key, options) {
  return Object.assign({}, options, {
    storage: NOWHERE,
    api: null,
    initialCity: null,
    owns: function (tile) {
      return shareOfTile(tile) === key;
    },
    names: { every: EVERY, at: SHARES.index(key) },
  });
}

/**
 * A whole save (CityPersistence#snapshot) by share: its header, and each
 * share's rows, region key -> [version, bytes]. One there is no opening
 * (refusal) throws: nothing of it is dropped without a word.
 *
 * @param data {Object}
 * @returns {{header: Object, shares: Map<number, Map<number, Array>>}}
 */
export function byShare(data) {
  var no = refusal(data);

  if (no !== null) throw new Error(no);

  var parts = split(data),
    shares = new Map();

  parts.regions.forEach(function (p, key) {
    var share = SHARES.shareOf(key),
      rows = shares.get(share),
      bytes = encode(p);

    if (bytes === null) return;
    if (rows === undefined) shares.set(share, (rows = new Map()));
    rows.set(key, [1, bytes.slice()]);
  });

  return { header: parts.header, shares: shares };
}

/**
 * A city's save as the shares are cut from it: one of today's shape as it
 * is, any other (a save of a build before, a game's city to start on)
 * opened in a world of its own and saved - null for no city.
 *
 * @param id {string} the city's
 * @param data {Object|null} a save, or a city ({city} or as data/initialcity)
 * @param options {Object} the game's Logic options
 * @param make {function(Object): Logic} the game's way of making a world
 * @param now {number} the real time, ms
 * @returns {Object|null} as CityPersistence#snapshot
 */
export function wholeSave(id, data, options, make, now) {
  if (data === null || data === undefined) return null;
  if (splittable(data)) return data;

  var world = make(
    Object.assign({}, options, {
      storage: NOWHERE,
      api: null,
      initialCity: null,
      now: function () {
        return now;
      },
    }),
  );

  world.driveBy();
  world.start();
  world.persistence.saver = function () {};
  world.persistence.put({
    id: id,
    data: data.city === undefined ? { city: data } : data,
    saved: false,
    now: now,
    regions: [],
  });

  var whole = world.persistence.snapshot();

  world.pause();
  world.persistence.halt();

  return whole;
}

/**
 * A world's records, region key -> its frame (core/persistence/regions
 * encode): what a share and every copy of it are compared by, to the byte.
 *
 * @param world {Logic}
 * @returns {Map<number, Uint8Array>}
 */
export function recordsOf(world) {
  var data = world.persistence.snapshot(),
    out = new Map();

  if (data === null) return out;
  split(data).regions.forEach(function (p, key) {
    var bytes = encode(p);

    if (bytes !== null) out.set(key, bytes.slice());
  });

  return out;
}

/**
 * A command a player sent, as the shares do it: in the share of the tile it
 * is on - a clear or a terraform over a share's edge in each share its
 * tiles are in, the share of the first tile last (it crews them all: the
 * tiles the others cleared go to it as beyond). null for what a player may
 * not send (release, adopt: between shares only).
 *
 * @param c {Object} a command (core/commands)
 * @returns {{share: number, command: Object, beyond: boolean}[]|null}
 */
export function plan(c) {
  if (c === null || typeof c !== "object") return null;
  if (c.type === "release" || c.type === "adopt") return null;
  //the hollows are not in shares yet
  if (c.type === "dig" || c.type === "fill") return null;

  if (
    (c.type === "clear" || c.type === "terraform") &&
    Array.isArray(c.tiles) &&
    c.tiles.length > 0
  ) {
    var order = [],
      by = new Map();

    c.tiles.forEach(function (t) {
      var s = shareOfTile(t),
        list = by.get(s);

      if (list === undefined) {
        by.set(s, (list = []));
        order.push(s);
      }
      list.push(t);
    });

    if (order.length === 1)
      return [{ share: order[0], command: c, beyond: false }];

    var parts = order.slice(1).map(function (s) {
      var part = Object.assign({}, c, { tiles: by.get(s) });

      if (c.type === "clear") part.crew = false;

      return { share: s, command: part, beyond: false };
    });

    parts.push({
      share: order[0],
      command: Object.assign({}, c, { tiles: by.get(order[0]) }),
      beyond: c.type === "clear",
    });

    return parts;
  }

  var tile = typeof c.tile === "number" ? c.tile : 0;

  return [{ share: shareOfTile(tile), command: c, beyond: false }];
}

/**
 * @param key {number} the share
 * @param options {Object} the game's Logic options (tick, saves, catchUp)
 * @param make {function(Object): Logic} the game's way of making a world
 * @param now {function(): number} the real clock
 * @param [most] {number} bytes of frames since its base before it is
 *        opened again (#rebase; world-sync/shares Feed: 1 MB)
 * @constructor
 */
export function Share(key, options, make, now, most) {
  this.key = key;
  this.options = options || {};
  this.make = make;
  this.now = now || Date.now;
  this.world = null;
  this.server = null;
  //what a copy is opened from, and the frames since (world-sync/shares)
  this.feed = Feed(most);
  //what is kept of it: the header, and the rows by region
  this.header = null;
  this.rows = new Map();
  //where its rows are written as they change: function(batch), batch as
  //CityRegions#save makes it - or null
  this.keep = null;
  //times opened (a copy's base names it)
  this.opens = 0;
}

/**
 * Opens the share's world from what is kept of it, as of now: the base a
 * copy is opened from too, the same way at the same time.
 *
 * @param header {Object} the save's header (core/persistence/regions)
 * @param rows {Map<number, Array>} region key -> [version, bytes]
 * @returns {Object} the base: {share, open, opened}
 */
Share.prototype.open = function (header, rows) {
  var self = this,
    keys = Array.from(rows.keys()).sort(function (a, b) {
      return a - b;
    }),
    parts = keys.map(function (k) {
      return decode(rows.get(k)[1]);
    }),
    at = this.now(),
    pinned = at;

  this.header = header;
  this.rows = rows;

  var opened = {
      id: header.id,
      data: assemble(header, parts),
      saved: true,
      now: at,
      regions: [],
    },
    world = this.make(
      Object.assign(worldOptions(this.key, this.options), {
        now: function () {
          return pinned !== null ? pinned : self.now();
        },
      }),
    );

  world.driveBy();
  world.start();
  world.persistence.saver = function (batch) {
    self.saved(batch);
  };
  world.persistence.put(
    Object.assign({}, opened, {
      regions: keys.map(function (k) {
        return [k, rows.get(k)[0], rows.get(k)[1]];
      }),
    }),
  );
  pinned = null;

  if (this.world !== null) {
    this.world.pause();
    this.world.persistence.halt();
  }
  this.world = world;
  this.server = new Server(world);
  this.opens++;

  var base = { share: this.key, open: this.opens, opened: opened };

  this.feed.rebase(base);
  this.flush();

  return base;
};

//rows written by the world's save (CityPersistence#save): kept, and handed
//on to be written somewhere slow
Share.prototype.saved = function (batch) {
  var rows = this.rows;

  this.header = batch.header;
  batch.rows.forEach(function (r) {
    var row = r[1] === null ? null : readRow(r[1]);

    if (row === null) rows.delete(r[0]);
    else rows.set(r[0], row);
  });
  if (this.keep !== null) this.keep(batch);
};

/**
 * Moves the share on by ms of real time (Server#run); the bulldozers that
 * came up to another share's edge let go of, to be handed over.
 *
 * @param ms {number}
 * @returns {{to: number, dozer: Object}[]} where each is to go
 */
Share.prototype.run = function (ms) {
  this.server.run(ms);

  return this.handOver();
};

Share.prototype.handOver = function () {
  var held = this.world.works.held(),
    out = [];

  for (var i = 0; i < held.length; i++) {
    var d = this.command({ type: "release", name: held[i] }, 0);

    if (d !== null) out.push({ to: shareOfTile(d.queue[0]), dozer: d });
  }

  return out;
};

/**
 * Does a command (JSON's worth) between steps.
 *
 * @param c {Object}
 * @param id {number} whose answer it is, in the frame (0: nobody's)
 * @returns {*} what it came to
 */
Share.prototype.command = function (c, id) {
  return this.server.receive(JSON.stringify(c), id || 0);
};

/**
 * The frame since the last, kept for copies coming in (#feed).
 *
 * @returns {ArrayBuffer|null}
 */
Share.prototype.flush = function () {
  if (this.server.flush() === null) return null;

  var bytes = this.server.writer.copy();

  this.feed.push(bytes);

  return bytes;
};

/**
 * Saved and opened again as of now, when the frames since the base come to
 * too much (Feed due): every copy opened again from the new base.
 *
 * @returns {Object} the base
 */
Share.prototype.rebase = function () {
  this.flush();
  this.world.persistence.save();

  return this.open(this.header, this.rows);
};

//the names of the bulldozers it has
Share.prototype.dozers = function () {
  var store = this.world.works.store,
    out = [];

  for (var i = 0; i < store.count; i++)
    out.push(store.cols.name[store.live[i]]);

  return out;
};

//let go of: saved, its clock stopped
Share.prototype.close = function () {
  this.flush();
  this.world.persistence.save();
  this.world.pause();
  this.world.persistence.halt();
};

/**
 * A copy of a share's world, opened from its base (Share#open) - its frames
 * then played by a core/mirror on it.
 *
 * @param base {Object}
 * @param options {Object} the game's Logic options
 * @param make {function(Object): Logic} the game's way of making a world
 * @param [world] {Logic} the world to put it in (a page's), made otherwise
 * @returns {Logic}
 */
export function copyOf(base, options, make, world) {
  var o = worldOptions(base.share, options);

  if (world === undefined || world === null) world = make(o);
  else {
    world.owns = o.owns;
    world.nameEvery = o.names.every;
    world.nameAt = o.names.at;
  }

  world.follows = true;
  world.driveBy();
  world.start();
  world.persistence.saver = function () {};
  world.persistence.put(base.opened);

  return world;
}

export default Share;
