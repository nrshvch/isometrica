/**
 * Keeps the player's city in localStorage, and on the server too for a game
 * that has one (CitySync); decides which city opens (#open).
 * See packages/isometrica/.claude/skills/buildings/city.md (Saves).
 */
import Events from "shared/events";
import CityStore from "./citystore";
import { CityRegions } from "./regions";
import { VERSION, refusal } from "./refusal";
import Config from "../config";
import InitialCity from "../../data/initialcity";
import namespace from "../namespace.js";

var Core = namespace("Isometrica.Core");
Core.CityPersistence = CityPersistence;

//a tick is a second of game time, and a save is a few hundred bytes
var SAVE_EVERY_TICKS = 5;

function onTick(sender, args, self) {
  if (self._section === null) return;

  //what the world makes up for at once is saved once it has (catchUp)
  if (self.world.catchingUp) return;

  //a copy of a world on a worker: saved by that world (core/serve)
  if (self.world.follows) return;

  if (++self._ticks < SAVE_EVERY_TICKS) return;

  self._ticks = 0;
  self.save();
}

/**
 * @param world {Logic}
 * @param [store] {CityStore}
 * @param [sync] {CitySync} the server the city is kept on as well, if any
 * @param [initial] {Object|null} the city a brand new player starts on, for
 *        a game that has one of its own - data/initialcity otherwise
 * @constructor
 */
function CityPersistence(world, store, sync, initial) {
  this.world = world;
  this._store = store || new CityStore();
  this._sync = sync || null;
  this._initial = initial === undefined ? InitialCity : initial;
  this._id = null;
  //what of the save is the game's (#keep), or null for nothing to save
  this._section = null;
  //how the game puts that back out of a save (its city: function(Object)), the
  //game's to say - or null, for a world with no game
  this.opens = null;
  //how the player was looking at the city - the client's, kept as it is
  //(see #view)
  this._view = null;
  this._ticks = 0;
  this._watching = null;
  this._onUnload = null;
  this._onHide = null;
  //what the city did while the game was closed, made up for when it was
  //opened (#open): {ticks, money, away, capped} - or null, for nothing
  this.caughtUp = null;
  //what the city was opened from (#open, #put), or null
  this.opened = null;
  //why the player's save was not opened, in words - another city is, under
  //another id, the save left as it is (#pick) - or null
  this.refused = null;
  //where saves go in place of the store, or null: a world on a worker
  //hands them to the page (core/serve)
  this.saver = null;
  //the regions of the world changed since they were last saved, and what
  //was written of each (core/persistence/regions; Logic#touch marks them)
  this.regions = new CityRegions();
}

CityPersistence.VERSION = VERSION;

/**
 * The city the game is playing, whether it has been saved yet or not.
 *
 * @returns {string|null}
 */
CityPersistence.prototype.cityId = function () {
  return this._id;
};

/**
 * How the player was looking at the city when it was saved - {turns, at},
 * the camera's quarter turns (client/view) and the tile x, y it was over
 * (client/cityman) - for the client to open it the same way, where it was
 * left. Core does not look into it. null for a save from before it was kept,
 * or a city never looked at: the client's own default, then.
 *
 * @returns {Object|null}
 */
CityPersistence.prototype.view = function () {
  return this._view;
};

/**
 * How the player is looking at the city now, to go into the next save.
 *
 * @param view {Object|null}
 */
CityPersistence.prototype.setView = function (view) {
  this._view = view;
};

/**
 * @returns {CityStore} for a saves listing to read and manage
 */
CityPersistence.prototype.store = function () {
  return this._store;
};

/**
 * What of a save is the game's, from now on: the "city" of it, one a save - so
 * whoever comes first, once the saving is on (#watch), and no other. There is
 * nothing to save till then.
 *
 * @param section {{head: function(): Object, whole: function(): Object,
 *        numberOf: function(Building): number, made: function(): number}} head
 *        its part of a save by region, whole of a save in one; numberOf what it
 *        keeps of a building beside its row - who lives in it -, by the region
 *        it stands in, 0 for nothing; made the money it has, for what was made
 *        while it was away
 */
CityPersistence.prototype.keep = function (section) {
  if (this._watching !== null && this._section === null)
    this._section = section;
};

/**
 * Gets the city the url asks for - or, asking for none, the one played last -
 * from the server, when it has a newer save of it than there is here. Before
 * #open, which opens what is here.
 *
 * @param [requestedId] {string} the city id out of the url, if there was one
 * @returns {Promise} resolved when the city can be opened, whatever the
 *          server said - or failed to
 */
CityPersistence.prototype.prepare = function (requestedId) {
  var id = CityStore.isValidId(requestedId)
    ? requestedId
    : this._store.activeCityId();

  if (this._sync === null || id === null) return Promise.resolve();

  return this._sync.reconcile(id);
};

/**
 * Picks the city to play and puts it into the world.
 *
 * @param [requestedId] {string} the city id out of the url, if there was one
 * @param [fromInitial] {boolean|Object} a city nobody has saved to start
 *        from the initial city, rather than from nothing - a new game
 *        started over on it - or from the city given, in its place: a save
 *        as data/initialcity is
 * @returns {string} the id the game is now playing under - for the address bar
 */
CityPersistence.prototype.open = function (requestedId, fromInitial) {
  var store = this._store,
    opened = this.pick(requestedId, fromInitial);

  this.put(opened);
  this.opened = opened;

  //a save of a build before step 8, one row: by region from now on - the
  //same save, so nothing for the server (CityStore#writeRegions)
  if (opened.saved && this._section !== null && !store.byRegion(opened.id))
    this.save(true);

  return this._id;
};

/**
 * The city #open would put into the world, without putting it: what a
 * world on a server is first opened from, if the server has none of it
 * (client/host OnServer).
 *
 * @returns {{id: string, data: Object|null, saved: boolean, now: number,
 *          regions: Array[]}}
 */
CityPersistence.prototype.pick = function (requestedId, fromInitial) {
  var store = this._store,
    id = CityStore.isValidId(requestedId) ? requestedId : null,
    active = id === null && !fromInitial ? store.activeCityId() : null,
    //the player's own save there is to open: the one they followed a link to,
    //or the one played last
    kept = id !== null ? id : active,
    data = null,
    //a save of the player's, rather than the city everybody starts on
    saved = kept !== null && store.has(kept);

  this.refused = null;

  if (saved) {
    data = store.read(kept);
    this.refused = refusal(data);
    saved = this.refused === null;
  }

  if (this.refused !== null) {
    //an empty land in its place, under an id of its own: the save stays
    data = null;
    id = store.newId();
  } else if (saved) {
    //what they are playing from now on
    id = kept;
    store.setActiveCityId(id);
  } else if (id === null || fromInitial) {
    //nothing of the player's own to come back to - or the initial city
    //asked for, or another in its place
    var initial =
      fromInitial && typeof fromInitial === "object"
        ? fromInitial
        : this._initial;

    if (id === null) id = store.newId();
    //the template may be a whole save row or just the city in it
    data =
      initial === null
        ? null
        : initial.city === undefined
          ? { city: initial }
          : initial;
  }

  //what it was opened from and when, real time: what a copy of the world
  //is opened from as well, to come out the same (core/serve) - and what of
  //it is written by region already, not to be written again
  var opened = {
    id: id,
    data: data === null ? null : structuredClone(data),
    saved: saved,
    now: this.world.realNow(),
    regions: saved ? store.regions(id) : [],
  };

  return opened;
};

/**
 * Puts a city into the world as #open picked it ({id, data, saved, now}):
 * the same city, the same way, wherever it is put - here, or in a copy of
 * the world on a worker (core/serve) given what #open picked here.
 *
 * @param opened {{id: string, data: Object|null, saved: boolean, now: number}}
 */
CityPersistence.prototype.put = function (opened) {
  var id = opened.id,
    data = opened.data === null ? null : structuredClone(opened.data),
    saved = opened.saved,
    refused = refusal(data);

  //(#pick lets none by; one a server was handed)
  if (refused !== null) throw new Error(refused);

  this._id = id;

  //what is written already, by region: made again from the world at the
  //first save, and written only if it came out different
  this.regions = new CityRegions();
  (opened.regions || []).forEach(function (r) {
    this.regions.known(r[0], r[1], r[2]);
  }, this);

  //the world's chance (Logic#chance) from the save's seed - or, for a save
  //from before it kept one and for a new city, from its id: the same every
  //time it is opened, and kept from then on
  this.world.seed =
    data !== null && data.seed >= 0 ? data.seed >>> 0 : seedOf(id);

  //everything below has to hear about the city the restoring brings in
  this.watch();

  if (data !== null) restore(this, data, opened.now);

  //a city of the player's goes on from when it was last saved, as far as
  //the world goes on while it is away (Logic#catchUp)
  if (saved && data !== null && this._section !== null)
    this.caughtUp = catchUp(this, data, opened.now);

  if (this._sync !== null) this._sync.start(this._id);
};

/**
 * Writes the city out, by region: the regions changed since the last save,
 * and the header (core/persistence/regions). Does nothing until there is a
 * city to write.
 *
 * @param [same] {boolean} the save opened, moved over from an older form:
 *        not a change (CityStore#writeRegions)
 * @returns {boolean} whether it went to storage
 */
CityPersistence.prototype.save = function (same) {
  var section = this._section;

  if (section === null || this._id === null) return false;

  var batch = this.regions.save(this.world, section, this.header());

  //a world on a worker hands its save to the page, which has the storage
  //(core/serve, #writeBatch)
  if (this.saver !== null) {
    this.saver(batch);
    return true;
  }

  return this.writeBatch(batch, same === true);
};

/**
 * Writes a save by region made here or elsewhere - the world's on a worker
 * (core/serve) - to the storage.
 *
 * @param batch {{header: Object, rows: Array[], keys: number[]|null}}
 * @param [same] {boolean} see #save
 * @returns {boolean} whether it went to storage
 */
CityPersistence.prototype.writeBatch = function (batch, same) {
  if (
    this._id === null ||
    !this._store.writeRegions(
      this._id,
      batch,
      batch.header.city.name,
      same === true ? true : undefined,
    )
  ) {
    //written again, whole, at the next save
    var regions = this.regions;

    batch.rows.forEach(function (r) {
      regions.forget(r[0]);
    });

    return false;
  }

  //a city is only really the player's once it has been written, so this is
  //where it becomes the one they come back to
  this._store.setActiveCityId(this._id);

  if (this._sync !== null && same !== true) this._sync.changed();

  return true;
};

/**
 * What of a save is not by region (core/persistence/regions): the time,
 * the seed, the last name, the city's own totals.
 *
 * @returns {Object|null} null until there is a city
 */
CityPersistence.prototype.header = function () {
  var section = this._section;

  if (section === null || this._id === null) return null;

  var data = {
    version: VERSION,
    id: this._id,
    savedAt: this.world.realNow(),
    time: this.world.time.now,
    seed: this.world.seed,
    named: this.world.named,
    city: section.head(),
    works: this.world.works ? true : null,
    //the fire engines and police out, and what they were called to
    //(core/responders) - few, kept whole
    responders: this.world.responders ? this.world.responders.save() : null,
  };

  if (this._view !== null) data.view = this._view;

  return data;
};

/**
 * The city as it goes into a save - or into data/initialcity, for another
 * game to start on (games/builder/ui/city).
 *
 * @returns {Object|null} null until there is a city
 */
CityPersistence.prototype.snapshot = function () {
  var section = this._section;

  if (section === null || this._id === null) return null;

  var data = {
    version: VERSION,
    id: this._id,
    savedAt: this.world.realNow(),
    time: this.world.time.now,
    //what the world's chance comes from, and the last name it gave
    //(Logic#chance, #name)
    seed: this.world.seed,
    named: this.world.named,
    //the ground is the world's, whoever paid for shaping it
    terrain: this.world.terrain.save(),
    city: section.whole(),
    //the bulldozers out, and the ground waiting for them (core/works)
    works: this.world.works ? this.world.works.save() : null,
    //the fire engines and police out, and what they were called to
    //(core/responders)
    responders: this.world.responders ? this.world.responders.save() : null,
  };

  if (this._view !== null) data.view = this._view;

  return data;
};

/**
 * Starts saving. Called by #open, and safe to call twice.
 */
CityPersistence.prototype.watch = function () {
  if (this._watching !== null) return;

  var world = this.world,
    self = this;

  this._watching = Events.on(world, world.events.tick, onTick, this);

  //a closed tab is still the player leaving off where they left off
  this._onUnload = function () {
    self.save();
  };

  //and a page put away may never come back - phones close them unasked - so
  //the save goes up as it goes out of sight
  this._onHide = function () {
    if (document.visibilityState !== "hidden") return;

    self.save();
    if (self._sync !== null) self._sync.flush(true);
  };

  if (this._sync !== null) {
    //the server's save was put here in place of the one played: the page
    //starts over on it, with nothing of the old one written over it
    this._sync.onReplaced = function () {
      self.halt();
      window.location.reload();
    };
  }

  if (typeof window !== "undefined") {
    window.addEventListener("beforeunload", this._onUnload);
    document.addEventListener("visibilitychange", this._onHide);
  }
};

/**
 * Saves once more and lets go of the city - for switching to another save.
 */
CityPersistence.prototype.close = function () {
  this.save();
  if (this._sync !== null) this._sync.flush(true);

  this.halt();
};

/**
 * Lets go of the city without saving it.
 */
CityPersistence.prototype.halt = function () {
  var world = this.world;

  if (this._sync !== null) this._sync.stop();

  if (this._watching !== null) {
    Events.off(world, world.events.tick, this._watching);
    this._watching = null;
  }

  if (this._onUnload !== null && typeof window !== "undefined") {
    window.removeEventListener("beforeunload", this._onUnload);
    document.removeEventListener("visibilitychange", this._onHide);
    this._onUnload = null;
    this._onHide = null;
  }

  this._section = null;
  this._id = null;
  this._ticks = 0;
};

/**
 * The name of the city a new player starts on (see open), or null for none -
 * for a game to say what starting over on it starts on.
 *
 * @returns {string|null}
 */
CityPersistence.prototype.initialName = function () {
  var initial = this._initial,
    city = initial && (initial.city === undefined ? initial : initial.city);

  return (city && city.name) || null;
};

/**
 * An id no saved city holds - for starting a new one.
 *
 * @returns {string}
 */
CityPersistence.prototype.newCityId = function () {
  return this._store.newId();
};

/**
 * Every city the player has saved.
 *
 * @returns {Object[]}
 */
CityPersistence.prototype.list = function () {
  return this._store.list();
};

/**
 * Throws a save away. The city being played is left alone - closing it would
 * only write it back.
 *
 * @param id {string}
 * @returns {boolean}
 */
CityPersistence.prototype.remove = function (id) {
  if (id === this._id) return false;

  return this._store.remove(id);
};

/**
 * Makes up for the time since the city was last saved, and saves it as it is
 * then: as long as it really was - the browser's clock can be put forward,
 * but not the server's, so the shorter of the two where the server knows
 * when it last had it (CitySync#awayFor).
 *
 * @returns {{ticks: number, money: number, away: number, capped: boolean}|null}
 *          what went by, and the money it brought in, less what it cost; how
 *          long the game was away, real ms, and whether that was longer than
 *          the world goes on for meanwhile - or null, for nothing
 */
function catchUp(self, data, now) {
  var away = now - (isFinite(data.savedAt) ? data.savedAt : now),
    server = self._sync !== null ? self._sync.awayFor(self._id) : null,
    before = self._section.made(),
    ticks;

  if (server !== null) away = Math.min(away, server);

  //what was going up stood still too, its progress kept in the save
  ticks = self.world.catchUp(away);

  if (ticks === 0) return null;

  self.save();

  return {
    ticks: ticks,
    money: self._section.made() - before,
    away: away,
    //away longer than the world goes on for meanwhile (Logic#catchUp)
    capped: ticks < Math.floor(away / Config.tickDelay),
  };
}

//a seed from a save's id (FNV-1a): a string to 32 bits
function seedOf(id) {
  var h = 0x811c9dc5,
    s = String(id);

  for (var i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;

  return h >>> 0;
}

function restore(self, data, now) {
  if (data.time !== undefined && data.time !== null)
    self.world.time.load(data.time);

  //no name given after the last one the save gave (saves from before it
  //kept them start on from what this page gave)
  if (data.named > 0) self.world.keepName(data.named);

  //the ground goes back first - everything else stands on it
  if (data.terrain !== undefined && data.terrain !== null)
    self.world.terrain.load(data.terrain);

  if (data.city !== undefined && data.city !== null) {
    if (self.opens === null)
      throw new Error("No game is played in this world to open its city");
    self.opens(data.city);
  }

  //the bulldozers back at it, as far on as they would have got meanwhile
  //- or sent to whatever a save from before they were kept left half down
  if (self.world.works)
    self.world.works.load(
      data.works || null,
      isFinite(data.savedAt) ? now - data.savedAt : 0,
    );

  //the fire engines and police back out, as far on as they would have got
  if (self.world.responders)
    self.world.responders.load(
      data.responders || null,
      isFinite(data.savedAt) ? now - data.savedAt : 0,
    );

  //saves from before it was kept have none
  self._view =
    data.view !== null && typeof data.view === "object" ? data.view : null;
}

export default CityPersistence;
