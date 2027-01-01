/**
 * What is done to a city and its world, told in full for src/deeds.test.js:
 * every answer, whatever of it, and while it is done who was told of what, in
 * their order, with the money gone by then, the names given and how many
 * buildings the city had. On ground made level for it, the same everywhere.
 */
import Events from "shared/events";
import Terrain from "isometrica/core/terrain";
import { founded, hash, moneyOf, newWorld, stand } from "./play.js";

var ROAD = 4,
  X = 48 * 600,
  Y = 48 * 700,
  // the plain's height and the hill's, steps: the hill on HILL and ten on
  PLAIN = 8,
  TOP = 40;

export var HILL = 40;

/** A tile of the scene, and back: "3,1", "3,1/8" a hollow's floor there. */
export function at(x, y) {
  return Terrain.convertToIndex(X + x, Y + y);
}

function nameOf(tile) {
  if (tile === undefined || tile === null || tile === -1) return String(tile);

  return (
    Terrain.extractX(tile) -
    X +
    "," +
    (Terrain.extractY(tile) - Y) +
    (Terrain.isUnder(tile) ? "/" + Terrain.floorOf(tile) : "")
  );
}

var TILES = ["tile", "tiles", "cleared", "blocked", "held", "planted", "down"],
  isBuilding = (v) => v.buildingCode !== undefined && v.world !== undefined;

// a building as it is called in a line: a name of its own would tell of every
// building before it
export function short(b) {
  return b.buildingCode + "@" + nameOf(b.tile);
}

/** What was answered, all of it, tiles by the scene's own numbers. */
export function said(v, key) {
  if (v === undefined) return "nothing";
  if (v === null || typeof v === "boolean") return String(v);
  if (typeof v === "number")
    return TILES.includes(key) ? nameOf(v) : String(Math.round(v * 1e6) / 1e6);
  if (typeof v === "string") return v;
  if (v instanceof Set) v = Array.from(v);
  if (Array.isArray(v)) return "[" + v.map((o) => said(o, key)).join(" ") + "]";
  if (isBuilding(v)) return short(v);
  // (every height of it: what ground moves is the terrain's tests to read)
  if (key === "plan") return hash(v);

  return (
    "{" +
    Object.keys(v)
      .filter((k) => v[k] !== undefined)
      .map((k) => k + " " + said(v[k], k))
      .join(", ") +
    "}"
  );
}

/** Done without a word: the world says there what it refuses to build. */
export function quietly(does) {
  var log = console.log;

  console.log = function () {};
  try {
    return does();
  } finally {
    console.log = log;
  }
}

/**
 * A scene: a world with a city in it on ground of its own, and `lines`, what
 * was asked, done and told.
 */
export function scene(money) {
  var world = newWorld();

  world.persistence.open("economy00006");

  var city = founded(world, at(0, 0)),
    lines = [],
    plan = { points: {}, tiles: [] },
    paid = 0;

  for (var x = -24; x <= HILL + 24; x++)
    for (var y = -24; y <= 24; y++) {
      plan.points[at(x, y)] =
        x >= HILL && x <= HILL + 12 && Math.abs(y) < 7 ? TOP : PLAIN;
      plan.tiles.push(at(x, y));
    }
  world.terrain.modify(plan);
  if (money !== undefined) have(money);

  // exactly so much in the treasury
  function have(amount) {
    city.resources.addMoney(amount - moneyOf(city));
    paid = moneyOf(city);
  }

  function spent() {
    return paid - (moneyOf(city) || 0);
  }

  // where the world has got to, on every line of what it tells
  function so() {
    return (
      " $" +
      spent() +
      " name +" +
      (world.named - named) +
      " has " +
      city.buildings.getBuildings().length +
      " out " +
      world.works.count() +
      // (tiles being cleared, and kept for something)
      " " +
      Object.keys(world.terrain.clearing).length +
      "/" +
      Object.keys(world.buildings.held).length
    );
  }

  var named = world.named;

  function tell(what) {
    return function (sender, args) {
      lines.push(
        "  " +
          what +
          " " +
          (typeof args === "number" ? nameOf(args) : said(args)) +
          so(),
      );
    };
  }

  var b = world.buildings,
    e = b.events,
    t = Terrain.events,
    told = [
      [b, e.buildingBuilt, "built"],
      [b, e.buildingRemoved, "removed"],
      [b, e.buildingStateChange, "changed"],
      [b, e.buildingCollapse, "falls"],
      [b, e.buildingCollapsed, "fell"],
      [b, e.buildingDemolish, "demolish"],
      [world.terrain, t.tileCleared, "cleared"],
      [world.terrain, t.clearingEnded, "ended"],
      [world.terrain, t.gridUpdate, "moved"],
      [world.terrain, t.hollowed, "hollowed"],
      [city.buildings, city.buildings.events.new, "the city's"],
      // (what a refused site is told by, and nothing else)
      [world.messagingService, 1, "refused"],
    ],
    self = {
      world: world,
      city: city,
      lines: lines,
      have: have,
      /** One standing there, put there for nothing and not told of. */
      stand: put,
      road: (x, y, n) => {
        for (var i = 0; i < n; i++) put(ROAD, x + i, y);
      },
      say: (what) => lines.push(what),
      /** A question: what it is answered, and nothing else comes of it. */
      ask: function (name, answer) {
        var was = world.named,
          n = lines.length;

        answer = said(answer());
        lines.push(name + "? " + answer);
        if (world.named !== was || lines.length !== n + 1)
          lines.push("  AND IT DID SOMETHING");
      },
      /** A command: what it is answered, and told meanwhile. */
      does: function (command) {
        var i = lines.length,
          answer;

        named = world.named;
        paid = moneyOf(city);
        lines.push("");
        try {
          answer = said(quietly(() => world.command(command)));
        } catch (error) {
          answer = "throws " + error.message;
        }
        lines[i] = command.type + ": " + answer + so();
      },
      /** The world so many seconds on, told only if asked. */
      wait: function (seconds, quiet) {
        var n = lines.length;

        named = world.named;
        paid = moneyOf(city);
        for (var i = 0; i < seconds; i++) world.advance(1000);
        if (quiet) lines.length = n;
      },
      /** What nobody may put up any more: as a game with research has it. */
      shut: (code) => {
        city.lab.getAvailableBuildings()[code] = false;
      },
      /** What stands there, as it goes into a save. */
      row: (x, y) => JSON.stringify(rowAt(x, y)),
    };

  function put(code, x, y, look) {
    var n = lines.length,
      b = stand(city, code, at(x, y), look);

    lines.length = n;

    return b;
  }

  function rowAt(x, y) {
    return world.persistence
      .snapshot()
      .city.buildings.find((r) => r.tile === at(x, y));
  }

  told.forEach((o) => Events.on(o[0], o[1], tell(o[2])));

  return self;
}
