/**
 * What the world tells a view: the tiles whose buildings, ground or scenery
 * changed, as rows in typed arrays, read by the view once a frame and
 * cleared. Fed from the core's own events (each at most a build or an edit
 * at a time); the view reads what is there now from the core. See
 * packages/isometrica-view/docs/view.md (The world to a view).
 */
import Events from "shared/events";
import Buildings from "isometrica/core/buildings";
import Terrain from "isometrica/core/terrain";
import Ambient from "isometrica/core/ambient";
import { CHANGE } from "./contract";

var B = Buildings.events,
  T = Terrain.events;

/**
 * @param core {Object} the client's world (core/logic Logic)
 */
export default function Feed(core) {
  this.core = core;
  // rows: tile (core/terrain index, or a hollow's cell) and CHANGE kind; count in use
  this.tiles = new Float64Array(256);
  this.kinds = new Uint8Array(256);
  this.count = 0;
  this._subs = [];

  var self = this;

  function building(sender, b) {
    self.add(b.building ? b.building.tile : b.tile, CHANGE.BUILDING);
  }

  listen(this, core.buildings, B.buildingBuilt, building);
  listen(this, core.buildings, B.buildingUpdated, building);
  listen(this, core.buildings, B.buildingRemoved, building);
  listen(this, core.buildings, B.buildingCollapsed, building);
  listen(this, core.buildings, B.buildingDemolish, building);
  listen(this, core.terrain, T.gridUpdate, function (sender, plan) {
    for (var i = 0; i < plan.tiles.length; i++)
      self.add(plan.tiles[i], CHANGE.GROUND);
  });
  listen(this, core.terrain, T.hollowed, function (sender, plan) {
    for (var i = 0; i < plan.tiles.length; i++)
      self.add(plan.tiles[i], CHANGE.GROUND);
  });
  listen(this, core.terrain, T.tileCleared, function (sender, tile) {
    self.add(tile, CHANGE.GROUND);
  });
  listen(this, core.terrain, T.clearingEnded, function (sender, tile) {
    self.add(tile, CHANGE.GROUND);
  });
  listen(this, core.envService, Ambient.events.sceneryRemove, function (s, t) {
    self.add(t, CHANGE.SCENERY);
  });
}

function listen(self, host, id, fn) {
  self._subs.push([host, id, Events.on(host, id, fn)]);
}

/** A row: tile changed in kind's way. Grows the arrays when full. */
Feed.prototype.add = function (tile, kind) {
  if (this.count === this.tiles.length) {
    var tiles = new Float64Array(this.count * 2),
      kinds = new Uint8Array(this.count * 2);

    tiles.set(this.tiles);
    kinds.set(this.kinds);
    this.tiles = tiles;
    this.kinds = kinds;
  }

  this.tiles[this.count] = tile;
  this.kinds[this.count] = kind;
  this.count++;
};

/** The rows read: gone. */
Feed.prototype.clear = function () {
  this.count = 0;
};

/** Whether a row says tile changed in kind's way (tests). */
Feed.prototype.has = function (tile, kind) {
  for (var i = 0; i < this.count; i++)
    if (this.tiles[i] === tile && this.kinds[i] === kind) return true;

  return false;
};

/** Stops listening to the world. */
Feed.prototype.dispose = function () {
  this._subs.forEach(function (s) {
    Events.off(s[0], s[1], s[2]);
  });
  this._subs = [];
};
