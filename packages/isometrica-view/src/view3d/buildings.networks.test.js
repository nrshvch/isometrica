/**
 * A road is a street or a plain road by the network it is in: the chunks with
 * roads are drawn again as a network changes, and only then.
 */
import { expect, it } from "vitest";
import Logic from "isometrica/core/logic";
import Terrain from "isometrica/core/terrain";
import Buildings from "./buildings";
import { CHUNK } from "./ground";

var ROAD = 4,
  FARM = 4012;

it("draws the streets again when a network's version changes", function () {
  var world = new Logic({ initialCity: null, storage: null }),
    x = 48 * 600,
    y = 48 * 700,
    road = Terrain.convertToIndex(x + 5, y + 5),
    version = 1,
    streets = new Set();

  world.sites.restore({
    code: ROAD,
    tile: road,
    look: { material: "asphalt" },
  });
  world.sites.restore({ code: FARM, tile: Terrain.off(road, 1, 0) });
  world.networks.push({
    id: 0,
    tiles: () => Array.from(streets),
    has: (tile) => streets.has(tile),
    version: () => version,
    busy: () => 0,
    center: () => ({ x: x, y: y }),
  });

  var drawn = new Buildings(world, 50, 400),
    key =
      Math.floor((y + 5) / CHUNK) * Math.ceil(65536 / CHUNK) +
      Math.floor((x + 5) / CHUNK),
    look = () => drawn.update(x + 5, 10, y + 5),
    colours = () =>
      drawn.group.children
        .map((mesh) => Array.from(mesh.geometry.attributes.color.array))
        .join();

  drawn.follow({ count: 1, wanted: [key], isWanted: (k) => k === key });
  expect(look()).toBe(true);
  expect(drawn.totals()).toMatchObject({ buildings: 1, roads: 1 });
  expect(look()).toBe(false);

  var plain = colours();

  streets.add(road);
  version++;
  expect(look()).toBe(true);
  expect(colours()).not.toBe(plain);
  expect(look()).toBe(false);
  drawn.dispose();
});
