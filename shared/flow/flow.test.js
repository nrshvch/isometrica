import { describe, expect, it } from "vitest";
import Flow, { SEA } from "./index.js";

function run(f, seconds) {
  for (let t = 0; t < seconds; t += 0.1) f.step(0.1);
}
const sum = (f) => {
  let s = 0;
  for (let i = 0; i < f.count; i++) s += f.depth[i];
  return s;
};

describe("Flow", () => {
  // a bowl 9 tiles across in a country 5 up, its lip 1 lower at x 4
  const bowl = (x, y) =>
    Math.abs(x) <= 4 && Math.abs(y) <= 4
      ? 2
      : x > 4 && y === 0
        ? 4 - x * 0.1
        : 5;

  it("keeps all of its water, and comes level", () => {
    const f = new Flow({ ground: bowl, sea: -9 });

    f.spring(0, 0, 2, 9);
    run(f, 20);
    f.springs.length = 0;
    expect(sum(f)).toBeCloseTo(40, 0);
    run(f, 60);
    expect(sum(f)).toBeCloseTo(40, 0);
    const a = f.at(-4, -4),
      b = f.at(4, 4);
    expect(f.bed[a] + f.depth[a]).toBeCloseTo(f.bed[b] + f.depth[b], 1);
  });

  it("fills a bowl and runs on over its lowest lip", () => {
    const f = new Flow({ ground: bowl, sea: -9, most: 400 });

    f.spring(0, 0, 1.5, 9);
    run(f, 200);
    expect(f.at(8, 0)).toBeGreaterThanOrEqual(0);
    expect(f.at(0, 6)).toBe(-1);
    expect(f.run(f.at(8, 0), [0, 0])[0]).toBeGreaterThan(0.1);
  });

  it("the sea comes into what is dug beside it, up to its own level", () => {
    // sea at x < 0, a ditch along y 0 a tile under it, a bank else
    const f = new Flow({
      sea: 0,
      ground: (x, y) => (x < 0 ? null : y === 0 && x < 12 ? -1 : 2),
    });

    expect(f.wake(-1, 0, 0)).toBe(SEA);
    f.wake(0, 0, 0);
    run(f, 120);
    for (let x = 0; x < 12; x++) expect(f.depth[f.at(x, 0)]).toBeCloseTo(1, 1);
    expect(f.count).toBe(12);
    expect(f.step(0.1)).toBe(false);
  });

  it("goes on into ground dug later, and a film dries", () => {
    let dug = false;
    const f = new Flow({
      sea: -9,
      dries: 0.01,
      film: 0.05,
      ground: (x, y) => (y === 0 && x >= 0 && x < (dug ? 9 : 4) ? 0 : 3),
    });

    f.spring(0, 0, 1, 1);
    run(f, 3);
    f.springs.length = 0;
    expect(f.at(6, 0)).toBe(-1);
    dug = true;
    f.changed(4, 0, 8, 0);
    run(f, 10);
    expect(f.at(6, 0)).toBeGreaterThanOrEqual(0);
    run(f, 1200);
    expect(f.count).toBe(0);
  });
});
