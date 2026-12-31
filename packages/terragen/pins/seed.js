import { describe, expect, it } from "vitest";
import { answers, coarse, look } from "./pins.js";
import pins from "./pins.json" with { type: "json" };

// what a place of each kind is, or it pins nothing
var KINDS = {
  sea: (p) => p.high < -10,
  coast: (p) => p.low < 0 && p.high > 0 && p.high < 20,
  plain: (p) => p.low > 0 && p.high < 20,
  hills: (p) => p.low > 0 && p.high > 25 && p.high < 60,
  north: (p) => p.low > 0,
  mountain: (p) => p.high > 180,
  fjord: (p) => p.low < 0 && p.high > 100 && p.wall >= 10,
  scarp: (p) => p.low > 0 && p.wall >= 5,
  seacliff: (p) => p.low < 0 && p.wall >= 8,
  river: (p) => p.river > 5,
  mesa: (p) => p.mesa > 5 && p.wall >= 5,
  rim: (p) => p.high < 0,
};

/** The tests of one seed's Earth: a file a seed but for the first two
 * (players.test.js), an Earth takes 4 s and the files go side by side. */
export function pinned(seed, earth) {
  var pin = pins.seeds[seed],
    places = Object.entries(pin.places);

  describe("the Earth of seed " + seed, function () {
    it("has the heights it had, all over the world", function () {
      expect(coarse(earth)).toEqual({ coarse: pin.coarse, land: pin.land });
    });

    it.each(places)("has the ground it had: %s", function (kind, at) {
      var now = look(earth, at);

      expect(now.hash).toBe(at[2]);
      expect(KINDS[kind](now), kind).toBe(true);
    });

    // (places' water is a sample too thin for its bounds: a river ending ten
    // tiles on is 30 tiles in a million)
    it.each(Object.entries(pin.brinks))(
      "has its rivers' edges where they were, to the tile: %s",
      function (kind, at) {
        var off = [];

        expect(at.length).toBeGreaterThanOrEqual(3 * 10);
        for (var k = 0; k < at.length; k += 3)
          if (
            !earth.water(at[k], at[k + 1]) ||
            earth.water(at[k + 2], at[k + 1])
          )
            off.push(at.slice(k, k + 3));
        expect(off).toEqual([]);
      },
    );

    it("has the water, streams and landforms it had", function () {
      expect(
        answers(
          earth,
          places.map((place) => place[1]),
        ),
      ).toBe(pin.answers);
    });
  });
}
