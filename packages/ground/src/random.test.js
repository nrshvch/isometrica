import { describe, expect, it, vi } from "vitest";
import { openEdges, piercings } from "../fixtures/check.js";
import { X, Y, meshOf, tunnels } from "../fixtures/random.js";

vi.setConfig({ testTimeout: 60000 });

describe("any ground", function () {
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
