/**
 * The seam between the cities and the economy of the game played in a world
 * (CityService; skill buildings, rules.md): the world has none of its own, and
 * they go on any. What the city builder's comes to is held in city-sim-rules.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import generate from "../citygen/index";
import FREE, { citiesOf, worldOn } from "../../fixtures/freerules";
import BuildingData from "../data/buildings";
import Building from "./building";
import BuildingState from "./buildingstate";
import City from "./city";
import ErrorCode from "./errorcode";
import Mirror from "./mirror";
import Server from "./server";
import ShareClient from "./shareclient";
import ShareHub from "./sharehub";
import Terrain from "./terrain";
import serve from "./serve";
import { wholeSave } from "./share";

var ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

var files = ["src", "fixtures", "tools"]
  .flatMap((dir) =>
    fs
      .readdirSync(path.join(ROOT, dir), { recursive: true })
      .map((file) => path.join(dir, file).split(path.sep).join("/")),
  )
  .filter(
    (file) =>
      /\.m?js$/.test(file) &&
      file !== "src/data/initialcity.js" &&
      file !== "src/core/rules.test.js",
  )
  .map((file) => ({
    name: file.replace(/\.m?js$/, ""),
    // (without the comments: they may speak of any of it)
    text: fs
      .readFileSync(path.join(ROOT, file), "utf8")
      .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ""),
  }));

// (lint keeps the game's economy from being imported here; this, from being
// written here again)
it("the world has no price, tax or keep of its own", function () {
  var off = new Set();

  files.forEach(function (file) {
    for (var [word] of file.text.matchAll(
      /\b\w*(price|cost|tax|upkeep|money)\w*: *[1-9]|\bconstructionCost\b|(?<!\.)\b(producing|demanding)\b/gi,
    ))
      if (!/\.test$/.test(file.name)) off.add(file.name + " " + word);
  });

  // (what a generated city starts with goes by its size: citygen's SIZES)
  expect(
    Array.from(off).filter((o) => !/^src\/citygen\/index money/.test(o)),
  ).toEqual([]);
  expect(off.size).toBeGreaterThan(0);
});

var AT = Date.UTC(2026, 0, 1),
  TICK = 300000;

function options() {
  return {
    tick: TICK,
    saves: "rulestest",
    catchUp: true,
    initialCity: null,
    storage: null,
  };
}

function open(rules, save) {
  var world = worldOn(rules)(Object.assign(options(), { now: () => AT }));

  world.driveBy();
  world.start();
  world.persistence.open("rules0000001", JSON.parse(JSON.stringify(save)));

  return world;
}

// everything a player can have done to a town
function played(tile, house) {
  var off = (x, y) => Terrain.off(tile, x, y);

  return [
    { type: "clear", tiles: [house] },
    { type: "build", code: 4013, tile: off(20, -12), rotation: 0 },
    { type: "build", code: 130, tile: off(24, -12), rotation: 0 },
    { type: "build", code: 4, tile: off(20, -14), rotation: 0 },
    {
      type: "build",
      code: 4,
      tile: off(20, -14),
      rotation: 0,
      look: { material: "gravel" },
    },
    { type: "terraform", tiles: [off(30, -20)], direction: 1 },
    { type: "terraform", tiles: [off(30, -20)], direction: -1 },
    { type: "dig", blocks: [[off(30, -20), 0]] },
  ];
}

describe("a world on rules of its own", function () {
  var made = generate({ size: "tiny", seed: 3, near: [31979, 27187] }).save;

  // none of its own to fall back on: that would be another game
  it("goes on without them while no city is in it, and has none", function () {
    var world = open(undefined, null),
      tile = Terrain.convertToIndex(31979, 27187),
      offered = Object.keys(BuildingData).find((c) => !BuildingData[c].hidden),
      refused = "given no rules";

    world.advance(5 * 1000);
    expect(world.clock).toBe(5 * 1000);
    expect(citiesOf(world).getCities()).toEqual([]);

    expect(() =>
      world.command({ type: "found", tile: tile, name: "None" }),
    ).toThrow(refused);
    expect(() => City.quoteFounding(citiesOf(world), offered, [tile])).toThrow(
      refused,
    );
    expect(() => open(undefined, made)).toThrow(refused);
    expect(citiesOf(world).getCities()).toEqual([]);

    expect(() =>
      wholeSave("rules0000001", made, options(), worldOn(), AT),
    ).toThrow("given no rules");
    expect(() =>
      new ShareHub(options(), worldOn(), () => AT).open(
        open(FREE, made).persistence.snapshot(),
      ),
    ).toThrow("given no rules");
  });

  // a house, one going up, one the bulldozers are at, one on fire, one falling
  // down: whoever put them there, no city did, and it comes down all the same
  it("ticks a building of no city and asks no rules of it, given any or not", function () {
    [undefined, FREE].forEach(function (given) {
      var asked = 0,
        rules = given && Object.assign({}, given, { tick: () => void asked++ }),
        world = open(rules, null),
        spot = Terrain.convertToIndex(31979, 27187),
        [house, site, going, fire, wreck] = [true, 0, true, true, true].map(
          function (progress, i) {
            var b = new Building();

            b.init(world, 4013, Terrain.off(spot, i * 4, 0), 0, progress);
            world.buildings.build(b);

            return b;
          },
        );

      going.demolishing = true;
      fire.ignite(world.time.now);
      wreck.health = 0;
      world.advance(200 * 1000);

      expect(citiesOf(world).getCities()).toEqual([]);
      expect(house.getState()).toBe(BuildingState.ready);
      expect(site.getProgress()).toBe(1);
      expect(going.getState()).toBe(BuildingState.ready);
      expect(fire.getState()).toBe(BuildingState.ruin);
      expect(world.buildings.get(wreck.tile).look.pile).toBeGreaterThan(0);
      expect(asked).toBe(0);
    });
  });

  // (the city builder's are no more and no less: city-sim-rules' economy.test.js)
  it("asks them nothing but what fixtures/freerules has", function () {
    var world = open(FREE, made),
      city = citiesOf(world).getCities()[0],
      standing = city.buildings
        .getBuildings()
        .filter((b) => b.data.citizenCapacity > 0);

    expect(city.rules).toBe(FREE);

    var server = new Server(world),
      copy = open(FREE, made),
      mirror = new Mirror(copy, false);

    function flush() {
      if (server.flush() !== null) mirror.apply(server.writer.copy());
    }

    flush();
    played(city.tile(), standing[0].tile)
      .concat([
        {
          type: "replace",
          tile: standing[1].tile,
          code: standing[1].buildingCode,
          rotation: standing[1].rotation,
        },
        { type: "fire", tile: standing[2].tile },
        { type: "explode", tile: standing[3].tile },
      ])
      .forEach(function (c, i) {
        server.receive(JSON.stringify(c), i + 1);
        for (var k = 0; k < 20; k++) server.run(500);
        flush();
      });
    server.run(200000);
    flush();

    // free, and it is done all the same
    var flats = world.buildings.get(Terrain.off(city.tile(), 24, -12));

    expect(flats.getProgress()).toBe(1);
    expect(city.quoteUpgrade(flats.tile)).toEqual({
      error: ErrorCode.NONE,
      cost: 0,
      level: 3,
    });
    server.receive(JSON.stringify({ type: "upgrade", tile: flats.tile }), 99);
    server.run(100000);
    flush();
    expect(flats.level).toBe(3);
    expect(world.buildings.get(standing[0].tile)).not.toBe(standing[0]);
    expect(city.getBudget()).toEqual({});
    expect(city.getBuildingIncome(flats)).toBe(0);
    expect(mirror.diverged).toBe(0);

    // saved, and opened again
    var save = world.persistence.snapshot(),
      again = open(FREE, save).persistence.snapshot();

    expect(again.city.buildings).toEqual(save.city.buildings);

    // and in shares: every world of them on the same rules
    var hub = new ShareHub(options(), worldOn(FREE), () => AT);

    hub.open(save);
    hub.run(1000);
    hub.shares.forEach((share) =>
      expect(citiesOf(share.world).rules).toBe(FREE),
    );
    hub.close();
  });

  // the world's own words for a city, which only somebody's console reads
  it("tells of its city by them", function () {
    var city = citiesOf(open(FREE, made)).getCities()[0],
      { name, tile, ...told } = JSON.parse(JSON.stringify(city));

    expect([name, tile]).toEqual([city.name(), city.tile()]);
    expect(told).toEqual({
      population: 0,
      maxPopulation: 0,
      resources: {},
      resourceProduce: {},
      resourceDemand: {},
      maintenanceCost: {},
    });
  });

  // rules counted: how many cities were opened on them
  function counted() {
    var rules = Object.assign({}, FREE, {
      cities: 0,
      open: function () {
        rules.cities++;

        return FREE.open();
      },
    });

    return rules;
  }

  it("is copied on them, a share of it at a time", function () {
    var hub = new ShareHub(options(), worldOn(FREE), () => AT),
      rules = counted(),
      client = new ShareClient(options(), worldOn(rules), function () {}),
      who;

    hub.open(open(FREE, made).persistence.snapshot());
    who = hub.connect((m) => client.receive(m, 0));
    hub.receive(who, { type: "subscribe", added: hub.keys() });
    expect(client.copies.size).toBe(hub.shares.size);
    client.copies.forEach((copy) =>
      expect(citiesOf(copy.world).rules).toBe(rules),
    );
    expect(rules.cities).toBeGreaterThan(0);
    client.close();
    hub.close();
  });

  // what the shares are cut from, of a save of before or a city made ahead
  it("is made whole on them, out of a save of another shape", function () {
    var rules = counted(),
      whole = wholeSave("rules0000001", made, options(), worldOn(rules), AT);

    expect(whole.city.buildings.length).toBe(made.city.buildings.length);
    expect(rules.cities).toBe(1);
  });

  // going up, a storey more going up, coming down: all but what burns
  it("asks them of every building, every tick", function () {
    var ticked = new Map(),
      world = open(
        Object.assign({}, FREE, {
          tick: (b) => ticked.set(b, (ticked.get(b) || 0) + 1),
        }),
        made,
      ),
      city = citiesOf(world).getCities()[0],
      build = (code, x) =>
        world.command({
          type: "build",
          code: code,
          tile: Terrain.off(city.tile(), x, -12),
          rotation: 0,
        }),
      at = (x) => world.buildings.get(Terrain.off(city.tile(), x, -12)),
      homes = city.buildings.getBuildings().filter((b) => b.data.jobs);

    build(130, 24);
    for (var i = 0; i < 400; i++) world.advance(500);
    expect(at(24).getProgress()).toBe(1);
    world.command({ type: "upgrade", tile: at(24).tile });
    world.command({ type: "clear", tiles: [homes[0].tile] });
    build(130, 30);

    var site = at(30);

    ticked.clear();
    for (i = 0; i < 3; i++) world.tick();
    expect(at(24).upgrading()).toBe(true);
    expect(site.getProgress()).toBeLessThan(1);
    expect(homes[0].demolishing).toBe(true);
    expect(
      [at(24), site, homes[0], homes[1]].map((b) => ticked.get(b)),
    ).toEqual([3, 3, 3, 3]);
  });

  it("is told them by whoever starts it on a worker, by no message", function () {
    var asked = 0,
      rules = Object.assign({}, FREE, {
        open: function () {
          asked++;

          return FREE.open();
        },
      }),
      receive = serve(function () {}, false, worldOn(rules));

    receive({
      type: "open",
      options: { tick: TICK, saves: "rulestest", catchUp: true },
      opened: { id: "rules0000001", data: made, saved: false, now: AT },
    });
    receive({ type: "close" });
    expect(asked).toBe(1);
  });

  // (the page hears of it: what its worker throws is the worker's error)
  it("has no city opened on a worker that was given none", function () {
    var told = [];

    expect(() =>
      serve(
        (m) => told.push(m),
        false,
        worldOn(),
      )({
        type: "open",
        options: { tick: TICK, saves: "rulestest", catchUp: true },
        opened: { id: "rules0000001", data: made, saved: false, now: AT },
      }),
    ).toThrow("given no rules");
    expect(told).toEqual([]);
  });
});
