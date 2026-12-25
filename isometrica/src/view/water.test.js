import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Terrain from "../core/terrain";
import Water, { river } from "./water";

// a country falling to the sea at x 100: a step up every 8 tiles inland
describe("Water", () => {
  let t, was;
  const run = (w, n) => {
    for (let i = 0; i < n; i++) w.flow.step(0.1);
  };

  beforeEach(() => {
    was = Terrain.prototype.getGridPointHeight;
    Terrain.prototype.getGridPointHeight = function (i, y) {
      const x = y === undefined ? i & 0xffff : i;

      return x < 100 ? -4 : 1 + Math.floor((x - 100) / 8);
    };
    t = new Terrain({ buildingService: { get: () => null } });
    t.rock = () => 1;
  });
  afterEach(() => {
    Terrain.prototype.getGridPointHeight = was;
  });

  it("lets the sea into a ditch dug to it, to the sea's level", () => {
    const w = new Water(t);

    run(w, 20);
    expect(w.flow.count).toBe(0);
    t.dig([98, 200.5, 0], [110, 200.5, 0], 1.5);
    run(w, 1500);

    const s = w.flow.at(108, 200);

    expect(s).toBeGreaterThanOrEqual(0);
    expect(w.flow.bed[s] + w.flow.depth[s]).toBeCloseTo(0.075, 1);
    w.dispose();
  });

  it("a river finds the sea, runs, and is there again from a save", () => {
    const w = new Water(t);

    expect(river(t, 150, 300)).toBeGreaterThan(40);
    expect(w.flow.springs.length).toBe(1);
    run(w, 300);
    expect(w.flow.count).toBeGreaterThan(60);

    const back = new Terrain({ buildingService: { get: () => null } });

    back.rock = () => 1;
    back.load({ dug: t.save().dug });
    expect(new Water(back).flow.count).toBeGreaterThan(60);
  });
});
