/**
 * The worlds the economy's tests are played in (src/prices, src/towns): one on
 * the noise with a city on it, rich, and a save opened as the game opens it.
 * Headless, nothing kept: no storage, and the real clock the world's own.
 */
import { createHash } from "node:crypto";
import Logic from "isometrica/core/logic";
import Terrain from "isometrica/core/terrain";
import rules from "../src/economy.js";
import { worldOptions } from "../src/index.js";

//an arbitrary day: how long a world was away goes by it alone
export var DAY = Date.UTC(2026, 0, 1);

var ID = "economy00001";

/** A tick of the world, ms of its clock (isometrica core/config tickDelay). */
export var SECOND = 1000;

// a Storage kept in memory
function memory() {
  var items = new Map();

  return {
    getItem: (k) => (items.has(k) ? items.get(k) : null),
    setItem: (k, v) => void items.set(k, String(v)),
    removeItem: (k) => void items.delete(k),
    key: (i) => Array.from(items.keys())[i] ?? null,
    get length() {
      return items.size;
    },
  };
}

/** What the game's world is made with, its real clock now(). */
export function options(now) {
  return Object.assign(worldOptions(), {
    rules: rules,
    initialCity: null,
    storage: memory(),
    now: now,
  });
}

/** A world of the game's with nobody in it, moved on by whoever holds it. */
export function newWorld(now) {
  var world = new Logic(
    options(now || (() => DAY + (world === undefined ? 0 : world.clock))),
  );

  world.driveBy();
  world.start();

  return world;
}

/**
 * A save opened in a world of its own - one the game generated; or, with away,
 * the player's own, so long after it was made, ms: that made up for.
 */
export function opened(save, away) {
  var at = (save.savedAt || DAY) + (away || 0),
    world = newWorld(() => at + (world === undefined ? 0 : world.clock)),
    data = JSON.parse(JSON.stringify(save)),
    p = world.persistence;

  if (away === undefined) p.open(ID, data);
  else {
    p._store.write(ID, data, data.city.name);
    p.open(ID);
  }

  return world;
}

/** A city founded on tile, with what a city is founded with. */
export function founded(world, tile) {
  world.command({ type: "found", tile: tile, name: "Testville" });

  return world.cities.getCities()[0];
}

/** One of code standing finished on tile, put there for nothing. */
export function stand(city, code, tile, look) {
  return city.buildingService.restore({ code: code, tile: tile, look: look });
}

export function moneyOf(city) {
  return city.resources.getResources().money;
}

/**
 * Lots three tiles across where anything can go up, nothing growing on them,
 * from a tile on, a row after another.
 */
export function* lots(world, from, apart) {
  var x0 = Terrain.extractX(from),
    y0 = Terrain.extractY(from);

  for (var y = 0; y < 6000; y += apart)
    for (var x = 0; x < 600; x += apart) {
      var tile = Terrain.convertToIndex(x0 + x, y0 + y);

      if (isLot(world, tile, 3)) yield tile;
    }

  throw new Error("no more lots: nothing can go up");
}

function isLot(world, tile, size) {
  // (a park three by three)
  if (world.buildingService.test(5033, tile, 0) !== 0) return false;
  for (var i = 0; i < size * size; i++)
    if (
      world.envService.hasScenery(
        Terrain.off(tile, i % size, Math.floor(i / size)),
      )
    )
      return false;

  return true;
}

export function hash(what) {
  return createHash("sha256")
    .update(typeof what === "string" ? what : JSON.stringify(what))
    .digest("hex")
    .slice(0, 16);
}
