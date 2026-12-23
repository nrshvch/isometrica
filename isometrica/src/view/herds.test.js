import { describe, expect, it } from "vitest";
import Herds, { GRAZE, STAND, WALK, KINDS } from "./herds";
import { KINDS as GEN } from "../shared/gen/animals";

var PENS = [
  { kind: "cows", n: 5, rects: [[10, 12, 20, 23]] },
  {
    kind: "sheep",
    n: 8,
    rects: [
      [14, 16, 20, 21],
      [14, 15, 21, 23],
    ],
  },
];

function rows(h) {
  var a = h.animals,
    out = [];

  for (var i = 0; i < a.count; i++) {
    var s = a.live[i];

    out.push([a.cols.x[s], a.cols.y[s], a.cols.kind[s], a.cols.heading[s]]);
  }
  return out;
}

function inside(h) {
  var a = h.animals;

  for (var i = 0; i < a.count; i++) {
    var s = a.live[i],
      rects = h.grass[a.cols.pen[s]],
      x = a.cols.x[s],
      y = a.cols.y[s];

    if (
      !rects.some(function (r) {
        return (
          x >= r[0] - 1e-6 &&
          x <= r[1] + 1e-6 &&
          y >= r[2] - 1e-6 &&
          y <= r[3] + 1e-6
        );
      })
    )
      return false;
  }
  return true;
}

describe("herds (2D's client/herds as records)", function () {
  it("a farm's pens are filled the same each time for its tile, cows and sheep by their pens", function () {
    var a = new Herds(GEN),
      b = new Herds(GEN);

    a.penned(4242, PENS, 3);
    b.penned(4242, PENS, 3);
    expect(a.count()).toBe(13);
    expect(rows(a)).toEqual(rows(b));
    expect(inside(a)).toBe(true);
    // each pen's box, for a view to cull it whole: round all its grass
    expect(Array.from(a.boxes.subarray(0, 10))).toEqual([
      10, 12, 20, 23, 3, 14, 16, 20, 23, 3,
    ]);

    var kinds = rows(a).map(function (r) {
      return KINDS[r[2]];
    });

    expect(
      kinds.slice(0, 5).every(function (k) {
        return k === "cow" || k === "brown";
      }),
    ).toBe(true);
    expect(
      kinds.slice(5).every(function (k) {
        return k === "sheep" || k === "black";
      }),
    ).toBe(true);

    // another farm's are others
    var c = new Herds(GEN);

    c.penned(4243, PENS, 3);
    expect(rows(c)).not.toEqual(rows(a));
  });

  it("the same pens again keep the animals; released, they are gone", function () {
    var h = new Herds(GEN);

    h.penned(7, PENS, 0);
    h.step(100);

    var before = rows(h);

    h.penned(7, PENS, 0);
    expect(rows(h)).toEqual(before);
    h.release(7);
    expect(h.count()).toBe(0);
    h.release(7);
  });

  it("stepped a few minutes, they graze, stand and walk, never out of their pens", function () {
    var h = new Herds(GEN),
      seen = [0, 0, 0],
      poses = new Set(),
      moved = 0,
      first;

    h.penned(99, PENS, 0);
    first = rows(h);
    for (var t = 0; t < 3000; t++) {
      h.step(100);
      for (var i = 0; i < h.animals.count; i++) {
        var s = h.animals.live[i];

        seen[h.animals.cols.state[s]]++;
        poses.add(h.poseOf(s));
      }
      if (t % 100 === 0) expect(inside(h)).toBe(true);
    }
    expect(seen[GRAZE]).toBeGreaterThan(seen[STAND]);
    expect(seen[WALK]).toBeGreaterThan(0);
    expect(poses.size).toBe(4);
    rows(h).forEach(function (r, k) {
      if (Math.hypot(r[0] - first[k][0], r[1] - first[k][1]) > 0.05) moved++;
    });
    expect(moved).toBeGreaterThan(6);
    // a cow walks a tenth of a tile a second: never further in a step
    expect(h.speeds[0] * 100).toBeCloseTo(0.01, 5);
  });
});
