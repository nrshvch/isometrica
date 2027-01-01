import { expect, it } from "vitest";
import Logic from "isometrica/core/logic";
import { SIZES as GENERATED } from "isometrica/citygen/index";
import rules from "./economy";
import { TICK, worldOptions } from "./index";
import { SIZES, START_SPREAD, firstTown } from "./start";

it("the world's options: what players' cities are saved under and go by", function () {
  expect(worldOptions()).toEqual({
    tick: 300000,
    saves: "city-sim.v2",
    catchUp: true,
  });
  expect(TICK).toBe(worldOptions().tick);
  // whoever adds to them adds to their own
  expect(worldOptions()).not.toBe(worldOptions());
});

it("the world takes them", function () {
  var world = new Logic(Object.assign(worldOptions(), { rules: rules }));

  expect(world.catchesUp).toBe(true);
  world.driveBy();
  world.start();

  var was = world.time.now;

  world.advance(1000);
  expect(world.time.now - was).toBe(TICK);
});

it("the towns offered are ones citygen makes, all of them", function () {
  expect(SIZES).toEqual(["tiny", "town", "city", "metropolis"]);
  expect(SIZES).toEqual(Object.keys(GENERATED));
});

it("a new player's first town: a small one, near its start spot", function () {
  expect(START_SPREAD).toBe(40);
  expect(firstTown(7, [3, 4])).toEqual({
    size: "town",
    seed: 7,
    near: [3, 4],
    spread: 40,
  });
});
