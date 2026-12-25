import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Terrain from "../core/terrain";
import { decode, empty, encode } from "../core/persistence/regions";
import { follow } from "./level";
import { castRay, heightMet } from "./pick";

// a flat country 20 steps (5 tiles) up, a tunnel through it at 2 tiles
describe("the ground in what was dug", () => {
  let t, was;
  const at = (x, y) => Terrain.convertToIndex(x, y);

  beforeEach(() => {
    was = Terrain.prototype.getGridPointHeight;
    Terrain.prototype.getGridPointHeight = () => 20;
    t = new Terrain({ buildingService: { get: () => null } });
    t.rock = () => 1;
    t.dug.add([100, 100.5, 2], [120, 100.5, 2], 1.5);
  });
  afterEach(() => {
    Terrain.prototype.getGridPointHeight = was;
  });

  it("has a tunnel's floor and the hill over it, by the height asked", () => {
    expect(t.levelAt(at(110, 100), 3, 6)).toBe(2);
    expect(t.levelAt(at(110, 100), 19, 6)).toBe(null);
    expect(t.levelAt(at(110, 104), 3, 6)).toBe(NaN);
  });

  it("is followed along a tunnel, rock beside it known", () => {
    const run = [108, 109, 110].map((x) => at(x, 100)),
      f = follow(t, run, run[0], 2);

    run.forEach((r) => expect(f.aims.get(r)).toEqual([2, 2, 2, 2]));
    expect(f.rock.has(at(109, 103))).toBe(true);
    t.aim(f.aims);
    expect(t.tileCorners(run[1])).toEqual([2, 2, 2, 2]);
    expect(t.mapCorners(run[1])).toEqual([20, 20, 20, 20]);
    t.aim(null);
    expect(follow(t, run, run[0], 20).aims.size).toBe(0);
  });

  it("is picked through the cut, the hill's top without", () => {
    const down = [110.5, 100.5, 60, 0, 0.0001, -1];

    expect(castRay(down, t, null)).toBe(at(110, 100));
    expect(heightMet()).toBeCloseTo(20, 0);
    expect(castRay(down, t, null, 3)).toBe(at(110, 100));
    expect(Math.abs(heightMet() - 2)).toBeLessThan(0.5);
  });

  it("takes something put up there, on a bed of its own, and is saved", () => {
    const seen = [];

    expect(
      t.raise(at(110, 100), 1, 1, 3, () => {
        seen.push(t.tileCorners(at(110, 100)));
        return [3, 3, 3, 3];
      }),
    ).toBe(true);
    expect(seen).toEqual([[3, 3, 3, 3]]);
    expect(t.levelAt(at(110, 100), 3, 6)).toBe(3);
    expect(t.raise(at(110, 106), 1, 1, 3, () => null)).toBe(false);

    const p = empty();
    p.dug = t.save().dug;
    const back = new Terrain({ buildingService: { get: () => null } });
    back.rock = () => 1;
    back.load({ dug: decode(encode(p)).dug });
    expect(back.dug.strokes).toEqual(t.dug.strokes);
  });
});
