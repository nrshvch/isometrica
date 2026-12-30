import { afterAll, describe, expect, it, vi } from "vitest";
import Terrain from "./terrain";
import { makeEarth } from "terragen/earth";
import { makeGround } from "terragen/ground";
import {
  openEdges,
  piercings,
  topsGone,
  triangles,
} from "../ground/fixtures/check.js";
import { dig, overTunnels } from "./fixtures/dug.js";
import { pieceOf } from "../ground/fixtures/scenes.js";

vi.setConfig({ testTimeout: 60000 });

afterAll(function () {
  Terrain.useGround(null);
});

describe("ground nobody dug open, over a tunnel", function () {
  it("is as it was at tile 35142, 32887, where a tunnel once notched it", function () {
    var world = makeGround(makeEarth());

    Terrain.useGround(world);

    var t = new Terrain({}),
      chunk = () => pieceOf(t.hollows.store, 35136, 32880, 48, 48),
      was = chunk(),
      highest = (m, x, z) =>
        Math.max(
          ...triangles([m])
            .flat()
            .filter((p) => p[0] === x && p[2] === z)
            .map((p) => p[1] * 4),
        );

    expect(dig(t, 35137, 35144, 32888, 32890, 33)).toBe(true);
    // the tile beside it: its middle a ceiling's height, a corner over that
    expect(t.tileCorners(Terrain.convertToIndex(35137, 32887), [])).toEqual([
      37, 39, 39, 40,
    ]);

    var is = chunk();

    expect(highest(was, 35138, 32888)).toBe(40);
    expect(highest(is, 35138, 32888)).toBe(40);
    expect(topsGone(was, is)).toEqual([]);
    expect(openEdges([is], 48, 48)).toEqual([]);
  });

  [
    ["level", true],
    ["rolling", false],
    ["rolling", true],
    ["cliff", false],
  ].forEach(function ([over, pulled]) {
    it(
      "is as it was, every top, normal and colour: " +
        over +
        (pulled ? ", pulled by hand" : ""),
      function () {
        var dug = 0;

        for (var seed = 0; seed < 24; seed++) {
          var s = overTunnels(over, seed, pulled);

          dug += s.dug;
          expect(
            topsGone(s.was, s.is, over === "cliff" ? s.by : null),
            "seed " + seed,
          ).toEqual([]);
          if (seed > 7) continue;
          expect(openEdges([s.is], 48, 48), "seed " + seed).toEqual([]);
          expect(
            piercings(
              [s.is],
              [s.is.x + 3, s.is.x + 45, s.is.z + 3, s.is.z + 45],
            ),
            "seed " + seed,
          ).toEqual([]);
        }
        expect(dug).toBeGreaterThan(200);
      },
    );
  });
});
