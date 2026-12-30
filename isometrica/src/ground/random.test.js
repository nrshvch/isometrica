import { describe, expect, it, vi } from "vitest";
import { openEdges, piercings } from "./fixtures/check.js";
import { X, Y, anyScene, meshOf, tunnels } from "./fixtures/random.js";

vi.setConfig({ testTimeout: 60000 });

function shape(x, y, by, corner) {
  return ["shape", x, y, 1, { by: by, corner: corner, sharp: true }];
}

// Scenes found open once, each as little as it was open with: one tile pulled
// by its corner and one thing dug or heaped by it
var FOUND = [
  // two ceilings a step apart at one point, over a top as low as the lower
  [2, shape(41, 24, 8, 0), ["dig", "box", [41, 42, 23, 25, 51, 52]]],
  // a top that slants down across the side of a slab
  [0, shape(49, 14, 13, 2), ["heap", "box", [49, 50, 15, 16, 70, 71]]],
  [0, shape(53, 22, 3, 2), ["heap", "box", [53, 54, 23, 24, 62, 63]]],
  [0, shape(47, 26, 2, 2), ["heap", "box", [47, 48, 27, 28, 60, 61]]],
  [0, shape(39, 26, 9, 2), ["heap", "box", [39, 40, 27, 28, 66, 67]]],
  // a corner higher than the ceiling beside it, its tile's middle lower
  [2, shape(37, 16, 1, 0), ["dig", "box", [38, 39, 17, 18, 58, 65]]],
  // and by balls, whose round stood off the line the two cross at
  [0, shape(43, 18, 12, 2), ["heap", "ball", [46, 17, 56, 4]]],
  [0, shape(37, 22, 13, 2), ["heap", "ball", [38, 23, 62, 2]]],
  [0, shape(45, 18, 6, 2), ["heap", "ball", [42, 21, 72, 4]]],
  [2, shape(37, 28, 6, 0), ["dig", "ball", [40, 27, 44, 4]]],
  [0, shape(43, 14, 9, 2), ["heap", "ball", [46, 15, 70, 2]]],
  [2, shape(51, 24, 5, 0), ["heap", "ball", [52, 27, 58, 2]]],
  // points of one line, some triangles going by one of them
  [2, ["heap", "box", [43, 44, 26, 27, 46, 48]], shape(44, 26, 1, 2)],
  [3, shape(40, 23, -16, 3), ["dig", "box", [39, 40, 23, 24, 64, 66]]],
  // smooth ground on a side that is cut
  [0, shape(46, 21, 5, -1), ["dig", "ball", [43, 25, 49, 6]]],
  // a ball by such a tile that is in the next chunk
  [0, ["dig", "ball", [53, 25, 55, 6]], shape(45, 28, 1, 0)],
  // two ceilings the other way round at the corners than in the middles
  [1, shape(45, 21, -12, 0), ["dig", "ball", [48, 19, 60, 6]]],
  // a ceiling with the ground of its own tile lower at a corner
  [
    0,
    ["dig", "box", [40, 41, 21, 23, 44, 45]],
    shape(39, 21, 1, 1),
    ["dig", "ball", [45, 19, 58, 6]],
  ],
  // a ceiling over its own rock at a corner, by such a tile
  [
    0,
    shape(41, 16, -9, 1),
    ["dig", "box", [41, 43, 18, 19, 40, 41]],
    ["dig", "ball", [45, 16, 49, 4]],
  ],
  [
    0,
    shape(49, 26, 9, 2),
    ["heap", "ball", [50, 21, 64, 4]],
    ["dig", "ball", [52, 23, 48, 4]],
  ],
];

describe("any ground", function () {
  FOUND.forEach(function ([land, ...ops]) {
    it("closes: " + JSON.stringify([land, ...ops]), function () {
      expect(openEdges(meshOf({ land: land, ops: ops }), 96, 48)).toEqual([]);
    });
  });

  it("closes, whatever is pulled, dug and heaped in it", function () {
    for (var seed = 0; seed < 100; seed++) {
      var scene = anyScene(seed);

      expect(openEdges(meshOf(scene), 96, 48), JSON.stringify(scene)).toEqual(
        [],
      );
    }
  });

  it("is not gone through by a tunnel of the game's, a roof as thin as it may be", function () {
    var thin = [
        // once a ceiling cut the other way than the ground over it, and one a
        // step lower than the ground beside it
        [25, 26, 22, 25, 49, 55],
        [17, 18, 16, 25, 41, 47],
      ].map((b) => ({ land: 2, ops: [["dig", "box", b]] })),
      many = 0;

    for (var seed = 0; seed < 60; seed++) thin.push(tunnels(seed));
    thin.forEach(function (scene) {
      var m = meshOf(scene);

      many += scene.ops.length;
      expect(openEdges(m, 96, 48), JSON.stringify(scene)).toEqual([]);
      expect(
        piercings(m, [X + 10, X + 66, Y + 8, Y + 42]),
        JSON.stringify(scene),
      ).toEqual([]);
    });
    expect(many).toBeGreaterThan(150);
  });
});
