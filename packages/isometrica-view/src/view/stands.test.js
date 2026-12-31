import { describe, expect, it } from "vitest";
import { FOOTPRINTS, PARTS } from "isometrica/shared/gen/houses";
import { MODELS, hash, lookOf } from "./stands";

// the first part of a look: its design and options
function named(look) {
  return look.tiles[0].parts[0];
}

describe("the look a building is drawn as", function () {
  it("is the core's where it keeps one of the houses'", function () {
    var part = Object.keys(PARTS)[0],
      kept = { tiles: [{ x: 0, y: 0, parts: [part] }] };

    expect(lookOf(kept, 100, 4012)).toBe(kept);
    // none kept, or none the houses have: one by its tile
    [null, undefined, {}, { tiles: [] }, { tiles: [{ parts: ["no/such"] }] }]
      .map((look) => lookOf(look, 100, 4012))
      .forEach((look) => expect(look).toBe(lookOf(null, 100, 4012)));
  });

  it("is of its own footprint, the same tile's the same for ever", function () {
    // another look here is another house on every such lot of every city
    // (that keeps none) the next time it is opened
    var out = {};

    Object.keys(MODELS).forEach(function (code) {
      var designs = JSON.stringify(FOOTPRINTS[MODELS[code].footprint]);

      out[code] = [1, 48 * 65536 + 600, 2 ** 31 - 5].map(function (tile) {
        var name = named(lookOf(null, tile, +code));

        expect(designs).toContain(name.split("/")[1]);
        return name;
      });
    });
    expect(out).toMatchInlineSnapshot(`
      {
        "4012": [
          "houses/farm/field/log/thatch/0/0",
          "houses/farm/barn/ochre/tile/0/0",
          "houses/farm/barn/white/tile/0/0",
        ],
        "4013": [
          "houses/croft/barn/log/thatch/0/0",
          "houses/croft/field/log/tile/0/0",
          "houses/croft/barn/stone/thatch/0/0",
        ],
        "4022": [
          "houses/farm/barn/log/slate/0/0",
          "houses/farm/sheep/stone/tile/0/0",
          "houses/farm/barn/ochre/thatch/0/0",
        ],
        "4023": [
          "houses/croft/field/white/tile/0/0",
          "houses/croft/barn/white/slate/0/0",
          "houses/farmyard23/cows/ochre/slate/0/0",
        ],
        "4032": [
          "houses/farm/sheep/stone/tile/0/0",
          "houses/farm/barn/white/slate/0/0",
          "houses/farm/barn/ochre/tile/0/0",
        ],
        "4531": [
          "houses/sidecroftw/barn/white/tile/0/0",
          "houses/sidecroftw/field/white/thatch/0/0",
          "houses/sidecrofte/field/log/slate/0/0",
        ],
      }
    `);
  });

  it("differs from tile to tile, as likely every way", function () {
    var seen = new Set(),
      sum = 0,
      n = 4096;

    for (var tile = 0; tile < n; tile++) {
      seen.add(named(lookOf(null, tile, 4013)));
      sum += hash(tile, 4013);
    }
    expect(seen.size).toBeGreaterThan(8);
    expect(Math.abs(sum / n / 65536 - 0.5)).toBeLessThan(0.05);
  });

  it("its chance, by value", function () {
    expect([
      hash(0, 4012),
      hash(1, 4012),
      hash(1, 4013),
      hash(3145728600, 4532),
    ]).toMatchInlineSnapshot(`
      [
        21887,
        36392,
        26106,
        7033,
      ]
    `);
  });
});
