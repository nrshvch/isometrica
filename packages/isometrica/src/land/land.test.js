import { describe, expect, it, vi } from "vitest";
import Random from "shared/random";
import Climate from "../core/climate.js";
import Terrain from "../core/terrain.js";
import { startSpot, useTerragen } from "./index.js";

// (an Earth takes seconds to make: longer where all the cores are busy)
vi.setConfig({ testTimeout: 60000 });

// a new player's town is put near one of these (docs/restructure/BASELINE.md
// has more, slower to find)
var SPOTS = [
  [1, [37771, 30105]],
  [7, [38005, 28668]],
  [9, [27879, 16863]],
];

describe("the land a game is played on", function () {
  it("is Terragen's Earth, made once, and the world's ground", function () {
    var made = useTerragen(),
      t = new Terrain({});

    expect(useTerragen()).toBe(made);
    expect(made.earth.seed).toBe(1);
    expect(t.getGridPointHeight(35136, 32880)).toBe(
      made.ground.pointHeight(35136, 32880),
    );
  });

  it("has the spots for a new city it had, low, green and dry", function () {
    SPOTS.forEach(function ([seed, at]) {
      var random = Random(seed);

      expect(startSpot(() => random.next())).toEqual(at);
      expect(Climate.zoneAt(at[0], at[1]).id).toBe("temperate");
      expect(useTerragen().earth.height(at[0], at[1])).toBeGreaterThan(1);
    });
  });
});
