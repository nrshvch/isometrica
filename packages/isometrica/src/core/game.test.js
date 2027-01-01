/**
 * A world with a game in it that is no city builder (fixtures/freegame), and one
 * with none: the world asks nothing of either but what they add to it, and goes
 * the same wherever it is.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { PLAYER, newWorld } from "../../fixtures/freegame";
import BuildingState from "./buildingstate";
import Logic from "./logic";
import Mirror from "./mirror";
import Server from "./server";
import Terrain from "./terrain";
import serve from "./serve";
import { recordsOf } from "./share";
import ShareClient from "./shareclient";
import ShareHub from "./sharehub";

var AT = Date.UTC(2026, 0, 1),
  ID = "freegame0001",
  ROAD = 4,
  FARM = 4012,
  OFFICE = 1130,
  STATION = 9322,
  // over the edge of two shares (core/share: 384 tiles across)
  at = (x, y) => Terrain.convertToIndex(384 * 75 + x, 384 * 88 + 100 + y),
  ROW = {
    tile: at(0, 0),
    resources: { ticks: 0 },
    population: { residents: {} },
  };

afterEach(() => vi.restoreAllMocks());

function options() {
  return { tick: 300000, saves: "freegame", catchUp: true, initialCity: null };
}

function open(make, save) {
  var world = make(
    Object.assign(options(), {
      storage: null,
      now: () => AT + (world ? world.clock : 0),
    }),
  );

  world.driveBy();
  world.start();
  world.persistence.put({
    id: ID,
    data: save,
    saved: false,
    now: AT,
    regions: [],
  });

  return world;
}

// level ground for it, and a street with a fire station
function start() {
  var points = [],
    cleared = [],
    road = (x) => ({ code: ROAD, tile: at(x, 2) });

  for (var y = -20; y <= 20; y++)
    for (var x = -40; x <= 40; x++) {
      points.push([at(x, y), 8]);
      cleared.push(at(x, y));
    }

  return {
    version: 2,
    terrain: { points: points, cleared: cleared, bare: [] },
    city: Object.assign({}, ROW, {
      buildings: Array.from({ length: 60 }, (_, i) => road(i - 30)).concat([
        { code: STATION, tile: at(10, 0) },
        { code: OFFICE, tile: at(14, 0) },
        { code: FARM, tile: at(20, 0) },
      ]),
    }),
  };
}

// by the second it is sent at
var SENT = {
  1: { type: "build", code: FARM, tile: at(0, 0) },
  2: { type: "build", code: FARM, tile: at(-4, 0), rotation: 1 },
  3: { type: "fire", tile: at(14, 0) },
  5: {
    type: "clear",
    tiles: [at(20, 1)].concat([-3, -2, -1, 0, 1, 2, 3].map((x) => at(x, 2))),
  },
  9: { type: "explode", tile: at(0, 0) },
};

describe("a world with a game of its own", function () {
  it("is played, its copy the same, saved and opened again", function () {
    var world = open(newWorld, start()),
      server = new Server(world),
      mirror = new Mirror(open(newWorld, start()), false),
      came = [];

    function flush() {
      if (server.flush() !== null) mirror.apply(server.writer.copy());
    }

    for (var s = 0; s < 90; s++) {
      if (SENT[s]) came.push(server.receive(JSON.stringify(SENT[s]), s + 1));
      for (var i = 0; i < 20; i++) server.run(50);
      flush();
    }
    expect(mirror.diverged).toBe(0);
    expect(mirror.theirs.get(1, 0)).toBe(world.game.ticks);
    expect(world.game.ticks).toBeGreaterThan(90 * 50);

    expect(came.slice(0, 3)).toEqual([0, 0, 0]);
    expect(came[4].hit.map((h) => h.tile)).toEqual([at(-4, 0)]);
    expect(world.buildings.get(at(-4, 0)).getState()).toBe(BuildingState.ready);
    expect(world.buildings.get(at(20, 0))).toBe(null);
    expect(world.buildings.get(at(0, 0)).owner).toBe(PLAYER);
    // (put out in time by the engine from down the street)
    expect(world.buildings.get(at(14, 0)).getState()).toBe(BuildingState.ready);
    expect(world.buildings.get(at(14, 0)).health).toBeLessThan(100);

    var save = world.persistence.snapshot(),
      again = open(newWorld, save);

    expect(mirror.world.persistence.snapshot()).toEqual(save);
    expect(again.game.ticks).toBe(world.game.ticks);
    expect(again.persistence.snapshot().city.buildings).toEqual(
      save.city.buildings,
    );
  });

  it("is played on a worker and in shares, made there by the same", function () {
    var frames = [],
      came = [],
      page = open(newWorld, start()),
      receive = serve((m) => came.push(m), false, newWorld);

    receive({
      type: "open",
      options: options(),
      opened: { id: ID, data: start(), saved: false, now: AT, regions: [] },
    });
    for (var s = 0; s < 20; s++) {
      if (SENT[s])
        receive({ type: "command", id: s, text: JSON.stringify(SENT[s]) });
      receive({ type: "run", ms: 1000 });
    }
    receive({ type: "check", id: 1 });
    receive({ type: "close" });

    var mirror = new Mirror(page, false);

    came.forEach((m) => m.type === "frame" && mirror.apply(m.bytes));
    expect(mirror.diverged).toBe(0);
    page = page.persistence.snapshot();
    delete page.savedAt;
    expect(came.find((m) => m.type === "check").save).toBe(
      JSON.stringify(page),
    );

    var ms = 0,
      hub = new ShareHub(options(), newWorld, () => AT + ms),
      client = new ShareClient(options(), newWorld, () => {}, 0),
      who;

    hub.open(open(newWorld, start()).persistence.snapshot());
    who = hub.connect(function (m) {
      if (m.type === "frame") frames.push(m);
      client.receive(m, ms);
    });
    hub.receive(who, { type: "subscribe", added: hub.keys() });
    for (; ms < 40000; ms += 100) {
      if (ms % 1000 === 0 && SENT[ms / 1000]) hub.command(SENT[ms / 1000], 1);
      hub.run(100);
      client.tick(ms + 100);
    }
    expect(hub.keys().length).toBe(2);
    // (ground cleared on both sides of the edge, bulldozers over it)
    expect(hub.handed).toBeGreaterThan(0);
    expect(frames.length).toBeGreaterThan(700);
    hub.shares.forEach((share, key) =>
      expect(recordsOf(client.copies.get(key).world)).toEqual(
        recordsOf(share.world),
      ),
    );
    client.copies.forEach((copy) => expect(copy.mirror.diverged).toBe(0));
    client.close();
    hub.close();
  });

  it("has no two meanings for a word", function () {
    var world = newWorld(options());

    expect(() => world.commands.add({ look: () => {} })).toThrow(
      "There is such a command: look",
    );
  });
});

describe("a world with no game", function () {
  var make = (o) => new Logic(o);

  it("does its own three words, and throws on any other", function () {
    var world = open(make, null),
      build = { type: "build", code: FARM, tile: at(0, 0) };

    expect(() => world.command(build)).toThrow("No such command: build");
    expect(() => world.command({ type: "found" })).toThrow("No such command");
    expect(() => world.command({ type: "toString" })).toThrow("No such");
    expect(world.command({ type: "release", name: 1 })).toBe(null);
    expect(world.command({ type: "look", tile: at(0, 0) })).toBe(null);
    world.advance(10000);
    expect(world.time.now).toBeGreaterThan(0);
    // nobody's: there is nothing to save
    expect(world.persistence.snapshot()).toBe(null);
  });

  it("opens no save with a city in it", function () {
    expect(() => open(make, start())).toThrow("No game is played");
  });

  // on a worker, where the page hears of it as the worker's words and errors
  it("says so on a worker too", function () {
    var told = vi.spyOn(console, "error").mockImplementation(() => {}),
      receive = serve(() => {}, false, make),
      opened = { id: ID, data: null, saved: false, now: AT, regions: [] };

    receive({ type: "open", options: options(), opened: opened });
    receive({ type: "command", id: 1, text: '{"type":"build"}' });
    receive({ type: "close" });
    expect(told).toHaveBeenCalledTimes(1);
    expect(String(told.mock.calls[0][1])).toMatch("No such command: build");

    opened.data = start();
    expect(() =>
      serve(
        () => {},
        false,
        make,
      )({
        type: "open",
        options: options(),
        opened: opened,
      }),
    ).toThrow("No game is played");
  });
});
