import { describe, expect, it } from "vitest";
import Herds, { GRAZE, STAND, WALK, KINDS, RANGES } from "./herds";
import { KINDS as GEN } from "isometrica/shared/gen/animals";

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

// a land for the wild ones: all of one zone, dry, bare of people, but for
// what is said of it
function land(over) {
  return Object.assign(
    {
      zone: () => "temperate",
      cleared: () => false,
      dry: () => true,
      height: () => 2,
    },
    over,
  );
}

// the herds of a land with regions 0..n-1 near
function roamed(l, n) {
  var h = new Herds(GEN, l);

  for (var key = 0; key < n; key++) h.roam(key);
  return h;
}

function regions(h) {
  var n = 0;

  h.wild.forEach(function (p) {
    if (p !== null) n++;
  });
  return n;
}

describe("the wild bears (2D's client/herds ranges)", function () {
  it("2D's numbers: three regions of ten in the north, one of ten in the green, one or two on each", function () {
    expect([RANGES[1].chance, RANGES[1].most]).toEqual([0.3, 2]);
    expect([RANGES[2].chance, RANGES[2].most]).toEqual([0.1, 2]);

    var north = roamed(land({ zone: () => "arctic" }), 2000),
      green = roamed(land(), 2000);

    expect(regions(north) / 2000).toBeGreaterThan(0.27);
    expect(regions(north) / 2000).toBeLessThan(0.33);
    expect(regions(green) / 2000).toBeGreaterThan(0.08);
    expect(regions(green) / 2000).toBeLessThan(0.12);
    [
      [north, "polar"],
      [green, "bear"],
    ].forEach(function (p) {
      var sizes = new Set();

      p[0].herd.forEach(function (herd) {
        sizes.add(herd.length);
      });
      expect([...sizes].sort()).toEqual([1, 2]);
      rows(p[0]).forEach(function (r) {
        expect(KINDS[r[2]]).toBe(p[1]);
      });
    });
  });

  it("none in the other zones, on the water in the green, or where people cleared; polar bears over the ice", function () {
    ["desert", "savannah", "tropical"].forEach(function (zone) {
      expect(roamed(land({ zone: () => zone }), 500).count()).toBe(0);
    });
    expect(roamed(land({ dry: () => false }), 500).count()).toBe(0);
    expect(roamed(land({ cleared: () => true }), 500).count()).toBe(0);
    expect(
      roamed(land({ zone: () => "polar", dry: () => false }), 500).count(),
    ).toBeGreaterThan(100);
  });

  it("the same again when the region is near again, gone while it is not", function () {
    var h = roamed(land(), 300),
      was = rows(h);

    expect(was.length).toBeGreaterThan(5);
    for (var key = 0; key < 300; key++) h.tame(key);
    expect(h.count()).toBe(0);
    for (key = 0; key < 300; key++) h.roam(key);
    expect(rows(h)).toEqual(was);
  });

  it("they walk on their region's land alone, on its ground, never where people are", function () {
    // people's ground in stripes, water beyond a line
    var l = land({
        cleared: (x) => x % 8 === 3,
        dry: (x, y) => y % 32 < 24,
        height: (x) => x % 5,
      }),
      h = roamed(l, 300),
      a = h.animals,
      from = rows(h),
      walked = 0;

    for (var ms = 0; ms < 240000; ms += 100) {
      h.step(100);
      if (ms % 1000) continue;
      for (var i = 0; i < a.count; i++) {
        var s = a.live[i],
          c = a.cols,
          x = Math.round(c.x[s]),
          y = Math.round(c.y[s]);

        expect(l.cleared(x, y)).toBe(false);
        expect(l.dry(x, y)).toBe(true);
        expect(c.z[s]).toBeCloseTo(l.height(c.x[s], c.y[s]), 3);
      }
    }
    expect(inside(h)).toBe(true);
    rows(h).forEach(function (r, i) {
      if (Math.hypot(r[0] - from[i][0], r[1] - from[i][1]) > 1) walked++;
    });
    expect(walked).toBeGreaterThan(from.length / 3);
  });
});
