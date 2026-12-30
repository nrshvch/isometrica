import { describe, expect, it } from "vitest";
import Terrain from "../core/terrain";

describe("a cliff's corners", function () {
  it("a tile with its corner cut off over a cliff is not whole", function () {
    var in8 = (n) => (n & 7) > 0 && (n & 7) < 5,
      // corners of cliffs all over, some cut and some not
      t = new Terrain({ buildingService: { get: () => null } }, (x, y) =>
        in8(x) && in8(y) ? 30 : 10,
      ),
      cut = 0;

    t.rock = () => 1;

    for (var y = 80; y < 160; y++)
      for (var x = 80; x < 160; x++) {
        var corner = [1, 3].includes(x & 7) && [1, 3].includes(y & 7);

        if (!t.isCut(Terrain.convertToIndex(x, y))) continue;
        expect(corner).toBe(true);
        cut++;
      }
    expect(cut).toBeGreaterThan(100);
    expect(cut).toBeLessThan(400);
  });
});
