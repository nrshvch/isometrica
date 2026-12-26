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

  it("digs and heaps the open ground as the map's: whole steps, no needles", () => {
    Terrain.prototype.getGridPointHeight = function (i, y) {
      const p = y === undefined ? i : (y << 16) ^ i;

      return this.gridPoints[p] === undefined ? 20 : this.gridPoints[p];
    };

    const n = t.dug.strokes.length,
      high = (x, y) => t.getGridPointHeight(x, y);

    expect(t.dig([200, 200, 5], [206, 200, 5], 1.5)).toBe(true);
    expect(t.dig([200, 210, 5], [200, 210, 5], 1.5, true)).toBe(true);
    // the map's, nothing kept beside it
    expect(t.dug.strokes.length).toBe(n);
    expect(high(203, 200)).toBe(14);
    expect(high(203, 202)).toBe(20);
    expect(high(200, 210)).toBe(26);
    Object.values(t.gridPoints).forEach((h) => expect(h % 1).toBe(0));
    // one point alone goes no deeper than a slope
    expect(t.dig([300, 300, 5], [300, 300, 5], 0.8)).toBe(true);
    expect(high(300, 300)).toBe(17);
    // a tool finds the pit's floor as the ground, and the ground's shown
    expect(t.tileCorners(at(203, 200))[0]).toBe(14);
  });

  it("digs a hollow under it, its floor whole steps, and leaves the map be", () => {
    t.dig([200, 300.5, 2.1], [220, 300.5, 2.1], 1.5);
    expect(Object.keys(t.gridPoints).length).toBe(0);
    expect(t.dug.strokes[t.dug.strokes.length - 1].band).toBeDefined();
    expect(t.levelAt(at(210, 300), 3, 6)).toBe(2);
    expect(t.dug.floors(210.5, 300.5, 5)).toEqual(
      [2, 20].map((h) => expect.closeTo(h, 1)),
    );
    // where an old free stroke is, one more
    t.dig([119, 100.5, 2], [124, 100.5, 2], 1.5);
    expect(t.dug.strokes[t.dug.strokes.length - 1].band).toBeUndefined();
  });

  it("a cliff is hollowed out from its wall or its foot, its top left", () => {
    // twenty steps, then forty: the wall on the line x = 300
    Terrain.prototype.getGridPointHeight = function (i, y) {
      const p = y === undefined ? i : (y << 16) ^ i;

      return this.gridPoints[p] ?? ((p & 0xffff) < 300 ? 20 : 40);
    };
    for (const x of [299.1, 299.5, 300, 300.4]) {
      const n = t.dug.strokes.length,
        y = 300.5 + (x - 298) * 20;

      expect(t.dig([x, y, 6], [x, y, 6], 1.5)).toBe(true);
      expect(t.dug.strokes.length).toBe(n + 1);
      expect(Object.keys(t.gridPoints).length).toBe(0);
      expect(t.mapCorners(at(300, Math.floor(y)))).toEqual([40, 40, 40, 40]);
    }
    // two steps of rock over it are a roof, less is not
    expect(t.dig([310, 200.5, 8], [320, 200.5, 8], 1.5)).toBe(true);
    expect(Object.keys(t.gridPoints).length).toBe(0);
    expect(t.dug.floors(315.5, 200.5, 10).length).toBe(2);
    expect(t.dig([310, 220.5, 8.25], [320, 220.5, 8.25], 1.5)).toBe(true);
    expect(Object.keys(t.gridPoints).length).toBeGreaterThan(0);
  });

  it("a slope is no roof, the steepest there is", () => {
    Terrain.prototype.getGridPointHeight = function (i, y) {
      const p = y === undefined ? i : (y << 16) ^ i;

      return this.gridPoints[p] ?? 4 * ((p & 0xffff) - 200 + (p >>> 16) - 200);
    };
    for (const r of [0.75, 1.5, 2.5, 4]) {
      const n = t.dug.strokes.length;

      expect(t.dig([250.3, 250.6, 100.9], [250.3, 250.6, 100.9], r)).toBe(true);
      expect(t.dug.strokes.length).toBe(n);
      t.gridPoints = Object.create(null);
    }
  });

  it("a tile with its corner cut off over a cliff is not whole", () => {
    // corners of cliffs all over, some cut and some not
    Terrain.prototype.getGridPointHeight = function (i, y) {
      const p = y === undefined ? i : (y << 16) ^ i,
        in8 = (n) => (n & 7) > 0 && (n & 7) < 5;

      return in8(p & 0xffff) && in8(p >>> 16) ? 30 : 10;
    };

    let cut = 0;

    for (let y = 80; y < 160; y++)
      for (let x = 80; x < 160; x++) {
        const corner = [1, 3].includes(x & 7) && [1, 3].includes(y & 7);

        if (!t.isCut(at(x, y))) continue;
        expect(corner).toBe(true);
        cut++;
      }
    expect(cut).toBeGreaterThan(100);
    expect(cut).toBeLessThan(400);
  });

  it("nothing is dug from under what is built", () => {
    t.world.buildingService.get = (i) => (i === at(203, 200) ? {} : null);
    expect(t.dig([200, 200, 5], [206, 200, 5], 1.5)).toBe(false);
    expect(Object.keys(t.gridPoints).length).toBe(0);
  });
});
