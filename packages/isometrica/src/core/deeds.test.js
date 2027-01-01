/**
 * A world with no city in it and no rules: whatever a city has done to its
 * ground and buildings can be done to it, for nothing (core/blast, clearing,
 * shaping, sites). What comes of each with a city that pays is held by value in
 * city-sim-rules' deeds.test.js.
 */
import { expect, it } from "vitest";
import Events from "shared/events";
import * as Blast from "./blast";
import BuildingState from "./buildingstate";
import * as Clearing from "./clearing";
import ErrorCode from "./errorcode";
import Logic from "./logic";
import * as Shaping from "./shaping";
import * as Sites from "./sites";
import Terrain from "./terrain";

var ROAD = 4,
  OFFICE = 1130,
  FARM = 4012,
  NOBODY = 7,
  { NONE, NOTHING_TO_CLEAR, WRONG_FOOTPRINT } = ErrorCode;

// level ground, a hill on x 20 to 30
function bare() {
  var world = new Logic({ storage: null, now: () => 0, initialCity: null }),
    at = (x, y) => Terrain.convertToIndex(48 * 600 + x, 48 * 700 + y),
    plan = { points: {}, tiles: [] },
    settled = [];

  world.driveBy();
  world.start();
  for (var x = -10; x <= 40; x++)
    for (var y = -10; y <= 20; y++) {
      plan.points[at(x, y)] = x >= 20 && x <= 30 && y >= 0 && y <= 10 ? 40 : 8;
      plan.tiles.push(at(x, y));
    }
  world.terrain.modify(plan);
  Events.on(world.sites, Sites.default.events.settled, function (sender, args) {
    settled.push(args.owner + " " + args.building.buildingCode);
  });

  return { world, at, settled };
}

// a second at a time, nobody asking the sites but here
function wait(world, seconds) {
  for (var i = 0; i < seconds; i++) {
    world.advance(1000);
    world.sites.settle(NOBODY);
  }
}

function clear(world, tile) {
  return world.works.clear([tile], function (t) {
    var plan = Clearing.planOf(world, t);

    Clearing.carryOut(world, plan);

    return plan.tiles;
  });
}

it("is built on, a road paved, a storey put on", function () {
  var { world, at } = bare(),
    code = Sites.variantIn(world, FARM, at(0, 0)),
    farm = world.sites.putUp({ code: code, tile: at(0, 0) }, NOBODY),
    road = world.sites.putUp({
      code: ROAD,
      tile: at(5, 0),
      look: { material: "gravel" },
    }),
    office = world.sites.restore({ code: OFFICE, tile: at(8, 0) });

  expect(world.works.count()).toBe(1);
  expect(Sites.planUpgrade(world, at(8, 1))).toMatchObject({
    error: NONE,
    level: 3,
  });
  office.upgrade();
  wait(world, 200);
  expect([farm, road].map((b) => b.getState())).toEqual([
    BuildingState.ready,
    BuildingState.ready,
  ]);
  expect(office.level).toBe(3);
  expect(Sites.lesserRoad(world, ROAD, at(5, 0), { material: "cobble" })).toBe(
    road,
  );
  Sites.pave(road, { material: "cobble" }, 0);
  expect(road.getProgress()).toBe(0);
  expect(world.sites.row(farm)).toMatchObject({ code: FARM, tile: at(0, 0) });
});

it("is cleared, and another put up in the place of one", function () {
  var { world, at, settled } = bare();

  world.sites.restore({ code: FARM, tile: at(0, 0) });
  world.sites.restore({ code: ROAD, tile: at(5, 0) });
  expect(clear(world, at(5, 0))).toEqual([at(5, 0)]);
  expect(clear(world, at(9, 9))).toEqual([]);
  expect(Clearing.survey(world, [at(9, 9)]).error).toBe(NOTHING_TO_CLEAR);
  expect(Clearing.survey(world, [at(0, 0), at(0, 1)])).toEqual({
    error: NONE,
    takes: 2,
  });
  expect(Sites.planReplace(world, at(0, 1), OFFICE, 1).error).toBe(
    WRONG_FOOTPRINT,
  );
  expect(Sites.planReplace(world, at(0, 1), OFFICE, 0)).toMatchObject({
    error: NONE,
    tile: at(0, 0),
    takes: 2,
  });
  clear(world, at(0, 0));
  world.sites.replaceLater(OFFICE, at(0, 0), 0, null, NOBODY);
  expect(world.sites.replacing(NOBODY).length).toBe(1);
  expect(world.sites.replacing(NOBODY + 1)).toEqual([]);
  wait(world, 30);
  expect(world.buildings.get(at(0, 1)).buildingCode).toBe(OFFICE);
  expect(settled).toEqual([NOBODY + " " + OFFICE]);
});

it("is shaped, dug and filled", function () {
  var { world, at } = bare(),
    raised = Shaping.planGround(world, [at(0, 0)], 1),
    pull = [{ by: 2 }],
    pulled = Shaping.planGround(world, [at(6, 6)], 0, pull),
    cell = () => world.terrain.hollows.under(at(25, 5))[0].cell;

  expect(raised).toMatchObject({
    error: NONE,
    takes: { land: 9, water: 0, clear: 0 },
  });
  expect(pulled.takes.land).toBe(18);
  Shaping.moveGround(world, raised);
  Shaping.moveGround(world, pulled, pull);
  expect(world.terrain.tileCorners(at(0, 0), [])).toEqual([9, 9, 9, 9]);
  expect(world.terrain.tileCorners(at(6, 6), [])).toEqual([10, 10, 10, 10]);

  Shaping.moveHollows(world, Shaping.planDig(world, [[at(25, 5), 8]]));
  Shaping.moveHollows(world, Shaping.planShift(world, [cell()], 1));
  expect(world.terrain.tileCorners(cell(), [])).toEqual([9, 9, 9, 9]);
  Shaping.moveHollows(world, Shaping.planFill(world, [cell()]));
  expect(world.terrain.hollows.under(at(25, 5))).toEqual([]);
});

it("is blown up, set on fire, and a building in it falls", function () {
  var { world, at, settled } = bare(),
    stand = (x) => world.sites.restore({ code: FARM, tile: at(x, 0) });

  stand(0);
  stand(2);
  stand(10);

  var fallen = stand(15),
    r = Blast.explode(world, at(0, 1), undefined, NOBODY);

  expect(r).toMatchObject({ error: NONE, tile: at(0, 0) });
  expect(r.hit.map((h) => [h.tile, h.whole])).toEqual([[at(2, 0), true]]);
  // (nobody's police: there is no city to have any)
  expect(world.responders.save().calls).toEqual([]);
  expect(Blast.fireUp(world, at(10, 0))).toBe(NONE);
  Blast.collapse(world, fallen, NOBODY);
  expect(settled.length).toBe(6);
  settled.forEach((s) => expect(s).toMatch(/^7 690[1-4]$/));
  wait(world, 100);
  expect(world.buildings.get(at(10, 0)).getState()).toBe(BuildingState.ruin);
});

it("is left as it is by a plan of nothing, or one refused", function () {
  var { world, at } = bare(),
    b = world.buildings,
    told = 0,
    named = world.named,
    refused = { error: ErrorCode.TILE_TAKEN, plan: { points: {}, tiles: [] } };

  world.sites.restore({ code: FARM, tile: at(0, 0) });
  clear(world, at(0, 0));
  Events.on(b, b.events.buildingDemolish, () => told++);
  Events.on(world.terrain, Terrain.events.gridUpdate, () => told++);
  // (being brought down: nothing more of it to clear)
  Clearing.carryOut(world, Clearing.planOf(world, at(0, 1)));
  Shaping.moveGround(world, refused);
  Shaping.moveHollows(world, refused);
  expect([told, world.named]).toEqual([0, named + 2]);
});

// nobody to ask the sites, to send the bulldozers on or to bring down what falls
it("goes on by itself: a site up, a building down, a ruin fallen", function () {
  var { world, at, settled } = bare(),
    office = (x) => world.sites.restore({ code: OFFICE, tile: at(x, 0) }),
    site = world.sites.putUp({ code: FARM, tile: at(0, 0) }),
    old = office(3),
    left = [],
    ruins = [6, 9, 12, 15].map(office),
    wreck = world.sites.restore({ code: FARM, tile: at(18, 0), health: 0 }),
    somebodys = world.sites.putUp({ code: FARM, tile: at(-5, 0) }, NOBODY),
    ticked = [],
    gone = 0;

  clear(world, old.tile);
  world.sites.replaceLater(FARM, old.tile, 0);
  ruins.forEach((b) => b.ignite(world.time.now));
  world.buildings.ticked = function (b) {
    ticked.push(b);
    if (world.buildings.get(b.tile) !== b) gone++;
  };
  for (var i = 0; i < 700; i++) {
    ticked.length = 0;
    world.advance(1000);
  }
  expect(site.getState()).toBe(BuildingState.ready);
  expect(world.buildings.get(at(3, 0)).buildingCode).toBe(FARM);
  ruins.forEach(function (b) {
    if (world.buildings.get(b.tile) === b) left.push(b.tile);
  });
  // (some stand on, gutted: core/burning)
  expect(left.length).toBeLessThan(4);
  expect(world.buildings.get(wreck.tile).look.of.code).toBe(FARM);
  expect(settled).toContain("null " + FARM);
  expect(settled.length).toBe(1 + 2 + (4 - left.length) * 2);
  // (the list of them, in the order they were put up: none gone in it)
  expect(new Set(world.buildings.all)).toEqual(
    new Set(Object.values(world.buildings.buildings)),
  );
  // (who was asked for by somebody waits for them to ask)
  expect(somebodys.clearing()).toBe(true);
  // each told of once a tick, and none come down in it
  expect(gone).toBe(0);
  expect(new Set(ticked).size).toBe(ticked.length);
  expect(ticked).toContain(site);
});

// (the game's part of a tick comes with each, so that what falls later in the
// list changes nothing for who came before it)
it("tells the game of a building before the next has its tick", function () {
  var { world, at } = bare(),
    [first, second] = [0, 3].map((x) =>
      world.sites.restore({ code: FARM, tile: at(x, 0) }, NOBODY),
    ),
    seen = [];

  second.ignite(world.time.now - 7 * 3600 * 1000);
  world.buildings.ticked = (b) =>
    seen.push([b.tile, second.getState() === BuildingState.ruin]);
  world.tick();
  expect(seen).toEqual([
    [first.tile, false],
    [second.tile, true],
  ]);
  expect(second.owner).toBe(NOBODY);
});

// what has no city has roads, and an engine: a game's own network of them
it("has its fires answered by the network there is, by its owner", function () {
  var { world, at } = bare(),
    road = Array.from({ length: 40 }, (_, x) => at(x - 8, 2)),
    networkOf = (id) => ({
      id: id,
      tiles: () => road,
      has: (tile) => road.includes(tile),
      version: () => 1,
      busy: () => 0,
      center: () => ({ x: 0, y: 0 }),
    }),
    calls = () =>
      world.responders
        .save()
        .calls.map((c) => c[1] + " " + c[3])
        .sort();

  road.forEach((t) => world.sites.restore({ code: ROAD, tile: t }));
  // (two engines each: enough of them for every fire)
  for (var x of [12, 18])
    world.sites.restore({ code: 9322, tile: at(x, 0) }, NOBODY);

  // one's own, another's, nobody's, and of somebody with no roads
  var burning = [NOBODY + 1, NOBODY, undefined, 99].map(function (owner, i) {
    var b = world.sites.restore({ code: FARM, tile: at(i * 3, 0) }, owner);

    b.ignite(world.time.now);

    return b;
  });

  world.advance(1000);
  expect(calls()).toEqual([]);
  world.networks.push(networkOf(NOBODY), networkOf(NOBODY + 1));
  world.advance(1000);
  expect(calls()).toEqual(
    [
      burning[1].tile + " " + NOBODY,
      burning[2].tile + " " + NOBODY,
      burning[0].tile + " " + (NOBODY + 1),
    ].sort(),
  );
  for (var i = 0; i < 60; i++) world.advance(1000);
  // (put out by the engine of its own network's, and nobody at the others)
  expect(burning.map((b) => b.fire === null)).toEqual([
    false,
    true,
    true,
    false,
  ]);
});

// (what comes down or catches fire in its tick does so before the game hears of
// that tick: it is not paid for as it stood)
it("has a building burn and fall before the game is told of its tick", function () {
  var { world, at } = bare(),
    put = (x, more) =>
      world.sites.restore(
        Object.assign({ code: OFFICE, tile: at(x, 0) }, more),
      ),
    wrecks = [0, 3, 6, 9].map((x) => put(x, { health: 0 })),
    weak = [12, 15, 18].map((x) => put(x, { health: 5 })),
    burnt = [-3, -6, -9].map((x) => put(x)),
    stands = (b) => world.buildings.get(b.tile) === b,
    fell = new Set(),
    caught = new Set(),
    told = new Map();

  burnt.forEach((b) => b.ignite(world.time.now));
  world.buildings.ticked = (b) => told.set(b, b.getState());
  for (var i = 0; i < 900; i++) {
    var there = wrecks.concat(weak, burnt).filter(stands),
      whole = weak.filter((b) => b.getState() === BuildingState.ready);

    told.clear();
    world.tick();
    for (var b of there)
      if (!stands(b)) {
        fell.add(b);
        expect(told.has(b)).toBe(false);
      }
    for (b of whole)
      if (b.getState() === BuildingState.burning) {
        caught.add(b);
        expect(told.get(b)).toBe(BuildingState.burning);
      }
  }
  // (each way of it was seen)
  expect(wrecks.some((b) => fell.has(b))).toBe(true);
  expect(burnt.some((b) => fell.has(b))).toBe(true);
  expect(caught.size).toBeGreaterThan(0);
});
