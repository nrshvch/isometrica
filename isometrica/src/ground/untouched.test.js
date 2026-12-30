import { afterAll, describe, expect, it } from "vitest";
import Terrain from "../core/terrain";
import { makeEarth } from "../terragen/earth.js";
import { makeGround } from "../terragen/ground.js";
import { solidOf } from "../view3d/solidmesh";
import { Ground, meshOf } from "./index.js";
import { printOf } from "./fixtures/check.js";
import { colours } from "./fixtures/scenes.js";
import FROZEN from "./fixtures/frozen.json";

// chunks with a cliff in them. A game's world is always the Earth of seed 1,
// whatever its own seed is; the other is for more of a kind
var EARTHS = [
  [
    undefined,
    // the nine round tile 35142, 32887
    ...Array.from({ length: 9 }, (_, n) => [
      35088 + (n % 3) * 48,
      32832 + Math.floor(n / 3) * 48,
    ]),
    [14544, 45936],
    [30576, 18384],
  ],
  [9, [45168, 40272], [25392, 50448]],
];

afterAll(function () {
  Terrain.useGround(null);
});

describe("the ground nobody touched", function () {
  EARTHS.forEach(function ([seed, ...chunks]) {
    it(
      "is today's to the number, an Earth of seed " + (seed || 1),
      function () {
        var world = makeGround(makeEarth({ seed: seed })),
          g = new Ground(world.pointHeight),
          t = new Terrain({}),
          prints = {};

        Terrain.useGround(world);
        chunks.forEach(function ([x, y]) {
          var was = solidOf(t, x, y, 48, 48, colours),
            is = meshOf(g, x, y, 48, 48, {
              seed: world.seed,
              colours: colours,
            });
          expect(was.triangles).toBeGreaterThan(4600);
          ["positions", "normals", "colors", "indices"].forEach((k) => {
            expect(is[k].length).toBe(was[k].length);
            expect(is[k].findIndex((v, i) => v !== was[k][i])).toBe(-1);
          });
          expect([is.cast, is.hem]).toEqual([was.cast, was.hem]);
          prints[x + "," + y] = printOf(is);
        });
        expect(prints).toEqual(FROZEN.untouched[seed || 1]);
      },
      60000,
    );
  });
});
