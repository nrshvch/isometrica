/**
 * The numbers the generators' chance is drawn from: another here is another
 * site, another sound, in every city there is - by value, so that a change of
 * one is seen at its own seed and not only in what comes of it (pins.test.js).
 */
import { describe, expect, it } from "vitest";
import { near, weighed } from "../../../fixtures/pins.js";
import { random } from "./blocks.js";
import * as dsp from "./dsp.js";
import {
  atStoreys,
  lotTiles,
  siteTiles,
  stageOf,
  upgradeTiles,
} from "./stacking.js";

// the first three of next, as whole numbers of 2^32 (every one of them is)
function first(next) {
  return [0, 1, 2].map(() => next() * 4294967296);
}

// what stands on each tile of a site
function lots(tiles) {
  return tiles.map(
    (t) => t.parts.find((p) => p.startsWith("sites/lot/")).split("/")[2],
  );
}

describe("the chance of the generators", function () {
  it("a part's, by its name", function () {
    expect(first(random("flats/upper/sand"))).toMatchInlineSnapshot(`
      [
        1697858285,
        3049463213,
        2455205834,
      ]
    `);
    expect(first(random("flats/upper/sane"))).toMatchInlineSnapshot(`
      [
        1789179704,
        1492182875,
        210406839,
      ]
    `);
  });

  it("a sound's, by its name", function () {
    // (FNV-1a's own: of nothing, and of "a")
    expect(dsp.seedOf("")).toBe(0x811c9dc5);
    expect(dsp.seedOf("a")).toBe(0xe40c292c);
    expect(first(dsp.seeded(dsp.seedOf("thunder/0")))).toMatchInlineSnapshot(`
      [
        4193811489,
        1467345789,
        3285685088,
      ]
    `);
  });
});

describe("the pieces of the sounds", function () {
  // (pins.test.js makes the sounds at a tenth of their rate, where a room's
  // echoes a sample longer are as long)
  it("are what they were, at the rate they are played at", function () {
    var RATE = 44100,
      WAS = {
        bandpass: 1.3880906,
        brown: 2.1138882,
        highpass: 1.2181264,
        lowpass: 0.201747,
        pink: 5.538807,
        pole: -0.1711031,
        "room 0": -4.4060648,
        "room 1": -5.0665853,
        saw: -0.0661902,
        soft: 0.0456848,
        square: 0.354093,
        wander: -0.2681984,
        white: 30.222708,
      },
      out = {};

    function ran(f) {
      return weighed([
        Array.from({ length: 8192 }, (_, i) => f(i === 0 ? 1000 : 0, i)),
      ]);
    }

    [0, 1].forEach(function (side) {
      out["room " + side] = ran(dsp.space(RATE, 1, 0.3, side));
    });
    ["white", "pink", "brown"].forEach(function (noise) {
      out[noise] = ran(dsp[noise](dsp.seeded(1)));
    });
    ["lowpass", "highpass", "bandpass"].forEach(function (type) {
      var f = new dsp.Biquad(RATE, type, 900, 2);

      out[type] = ran((x) => f.run(x));
    });

    var pole = new dsp.OnePole(RATE, 300),
      way = dsp.wander(dsp.seeded(1), 1, 0.1);

    out.pole = ran((x) => pole.run(x));
    out.wander = ran((x, i) => way(i / 4096));
    out.saw = ran((x, i) => dsp.saw((i * 0.013) % 1, 0.013));
    out.square = ran((x, i) => dsp.square((i * 0.013) % 1, 0.013));
    out.soft = ran((x, i) => dsp.soft(i / 4096 - 1, 3));
    expect(near(out, WAS)).toEqual(WAS);
  });
});

describe("a building site, dealt by its seed", function () {
  it("has each thing once at most, the office always, materials to spare", function () {
    var seen = new Set();

    for (var seed = -20; seed < 200; seed++) {
      var on = lots(lotTiles(2, 2, seed)),
        big = lots(lotTiles(3, 3, seed)),
        small = lots(siteTiles(lotTiles(2, 1, seed), 0, seed, true));

      expect(new Set(on).size).toBe(4);
      expect(on).toContain("cabin");
      ["dig", "haul", "cabin", "crane"].forEach((what) =>
        expect(big.filter((x) => x === what).length).toBe(1),
      );
      expect(small).not.toContain("crane");
      expect(small).toContain("cabin");
      seen.add(on.join());
    }
    // (and not the same one for every seed)
    expect(seen.size).toBeGreaterThan(40);
  });

  it("is the site it was", function () {
    expect(
      [0, 1, 7, -3, 123456789].map((seed) => lots(lotTiles(3, 2, seed)).join()),
    ).toMatchInlineSnapshot(`
      [
        "crane,pile,cabin,dig,haul,materials",
        "crane,cabin,dig,haul,pile,pile",
        "pile,cabin,haul,dig,crane,pile",
        "crane,dig,haul,cabin,pile,materials",
        "cabin,crane,dig,pile,haul,pile",
      ]
    `);
    expect(
      [0, 1, 7, -3].map((seed) =>
        siteTiles(
          [0, 1, 2, 3, 4, 5].map((x) => ({
            x: x,
            y: 0,
            parts: ["oldtown/lane12/l/timber/tiles/" + x + "/0"],
          })),
          0,
          seed,
        )
          .map((t) => t.parts.find((p) => p.startsWith("oldtown/lot/")))
          .join()
          .replaceAll("oldtown/lot/", ""),
      ),
    ).toMatchInlineSnapshot(`
      [
        "timber,stones,lime,cart,crane,cart",
        "cart,timber,stones,lime,crane,crane",
        "crane,stones,timber,lime,cart,crane",
        "cart,lime,timber,stones,crane,timber",
      ]
    `);
  });

  it("has a crane four storeys high, two over nothing yet", function () {
    var masts = (tiles) =>
        tiles.flatMap((t) => t.parts).filter((p) => p === "sites/mast").length,
      flats = [0, 1, 2, 3, 4, 5].map((x) => ({
        x: x,
        y: 0,
        parts: ["flats/yard/a"],
      }));

    // (six tiles: one of each and one to spare)
    expect(masts(lotTiles(3, 2, 5))).toBe(4);
    expect(masts(siteTiles(flats, 0, 5))).toBe(2);
  });

  it("a block goes up in its middle stages, its crane on a yard over it", function () {
    var upper = "flats/upper/sand/both/01",
      block = [
        {
          x: 0,
          y: 0,
          parts: [
            "flats/ground/sand/both/street",
            upper,
            upper,
            upper,
            "flats/roof/sand/both",
          ],
        },
        { x: 0, y: 1, parts: ["flats/yard/a"] },
        { x: 1, y: 1, parts: ["flats/yard/b"] },
      ],
      masts = (tiles, i) =>
        tiles[i].parts.filter((p) => p === "sites/mast").length,
      half = siteTiles(block, 1, 3),
      late = siteTiles(block, 2, 3),
      upgrade = upgradeTiles(block, 4, 0, 3);

    expect([0, 0.24, 0.25, 0.49, 0.5, 1].map(stageOf)).toEqual([
      0, 0, 1, 1, 2, 2,
    ]);
    // four storeys: two up, then all, the crane two over them, on yard 3 % 2
    expect(masts(half, 2)).toBe(4);
    expect(masts(late, 2)).toBe(6);
    expect(masts(half, 1) + masts(late, 1)).toBe(0);
    expect(masts(upgrade, 2)).toBe(7);
    expect(late[0].parts.filter((p) => p.includes("/frame/")).length).toBe(2);
    expect(atStoreys(block, 6)[0].parts.length).toBe(7);
    expect(atStoreys(block, 4)[0]).toBe(block[0]);
    expect(atStoreys(block, 2)[0].parts.length).toBe(3);
  });
});
