import { describe, expect, it } from "vitest";
import { DIG, Ground, HEAP, ball, box, slab } from "./index.js";
import { broken, fill } from "./field.js";
import { openEdges, piercings, triangles } from "../fixtures/check.js";
import { pieceOf } from "../fixtures/scenes.js";

var X = 30000,
  Y = 40000;

function dug(high, ...edits) {
  var g = new Ground(high);

  g.apply(g.plan(edits));

  return g;
}

// what a line straight down at x, z goes through: [height in steps, whether
// it looks up], from above
function down(m, x, z) {
  var out = [];

  triangles([m]).forEach(function ([a, b, c]) {
    var d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);

    if (Math.abs(d) < 1e-9) return;

    var u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d,
      v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d;

    if (u < 0 || v < 0 || u + v > 1) return;
    out.push([4 * (a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1])), d < 0]);
  });

  return out.sort((p, q) => q[0] - p[0]);
}

function closed(m) {
  expect(openEdges([m], 24, 24)).toEqual([]);
  expect(piercings([m], [X, X + 24, Y, Y + 24])).toEqual([]);
}

function piece(g, by) {
  return pieceOf(g, X, Y, 24, 24, by);
}

describe("the field", function () {
  it("has a layer of rock's lower bound in it, not its upper", function () {
    var s = fill(
        dug(() => 60, [DIG, box(X + 1, X + 2, Y, Y + 1, 40, 59)]),
        X,
        Y,
        3,
        1,
      ),
      c = 1 * s.nx + 2,
      z = (step) => s.f[c * s.ny + step - s.z0 * 4];

    expect(z(39)).toBeGreaterThan(0);
    // the floor's own sample is air, the roof's rock, the top's air
    expect([40, 58].every((h) => z(h) <= 0)).toBe(true);
    expect(z(59)).toBeGreaterThan(0);
    expect(z(60)).toBe(0);
    expect(s.first[c + 1] - s.first[c]).toBe(3);
    // high enough for all that is in it
    s = fill(
      dug(
        () => 60,
        [DIG, box(X, X + 1, Y, Y + 1, 8, 14)],
        [HEAP, box(X + 1, X + 2, Y, Y + 1, 100, 140)],
      ),
      X,
      Y,
      3,
      1,
    );
    expect(s.z0).toBeLessThan(2);
    expect(s.z0 + (s.ny - 1) / 4).toBeGreaterThan(35);
  });

  it("is asked for by what cannot be the tiles' mesh, and nothing else", function () {
    var flat = new Ground(() => 60),
      asks = (g) => broken(g, X, Y, 24, 24);

    expect(asks(flat)).toBe(false);
    expect(asks(new Ground((x) => (x > X + 9 ? 65 : 60)))).toBe(true);
    expect(asks(new Ground((x) => (x > X + 9 ? 64 : 60)))).toBe(false);
    [
      [X + 5, true],
      [X - 2, true],
      [X - 3, false],
      [X + 25, true],
      [X + 26, false],
    ].forEach(function ([x, is]) {
      expect(asks(dug(() => 60, [DIG, box(x, x + 1, Y, Y + 1, 9, 15)]))).toBe(
        is,
      );
    });
    flat.apply({ own: { [(Y << 16) ^ X]: [60, 61, 60, 60] } });
    expect(asks(flat)).toBe(true);
    // a tile by hand two tiles off, on any side
    [
      [-2, 9, true],
      [-3, 9, false],
      [26, 9, true],
      [27, 9, false],
      [9, -2, true],
      [9, -3, false],
      [9, 26, true],
      [9, 27, false],
    ].forEach(function ([x, y, is]) {
      var g = new Ground(() => 60);

      g.apply({ own: { [((Y + y) << 16) ^ (X + x)]: [60, 61, 60, 60] } });
      expect(asks(g), [x, y].join()).toBe(is);
    });
  });

  it("a roof a step thick holds, and comes to nothing at a mouth", function () {
    // a slope of two steps a tile up from x + 8, a tunnel into it at 60
    var high = (x) => 60 + 2 * Math.max(0, Math.min(6, x - X - 8)),
      g = dug(high, [DIG, box(X + 8, X + 18, Y + 10, Y + 12, 60, 71)]),
      m = piece(g);

    closed(m);
    // (72 the hill, 71 the ceiling)
    for (var x = 14; x < 18; x++)
      expect(down(m, X + x + 0.4, Y + 11.3)).toEqual([
        [expect.closeTo(72, 3), true],
        [expect.closeTo(71, 3), false],
        [expect.closeTo(60, 3), true],
      ]);
    // a tile sooner the hill is lower than the ceiling in its middle: open
    expect(down(m, X + 12.5, Y + 11.3).length).toBe(1);
    // between them it goes from nothing to a step
    var last = g.columnAt(X + 13, Y + 10).at;

    expect(last.map((b) => b.slice(0, 4))).toEqual([[60, 60, 60, 60]]);
    expect(g.columnAt(X + 14, Y + 10).at[1].slice(0, 4)).toEqual([
      71, 71, 71, 71,
    ]);
    g = dug(high, [DIG, box(X + 8, X + 18, Y + 10, Y + 12, 60, 70)]);
    // (70 to 72 there over a flat 70: its thin corner on the hill's)
    expect(g.columnAt(X + 13, Y + 10).at.map((b) => b[0])).toEqual([
      60, 70, 70,
    ]);
    closed(piece(g));
  });

  it("a wedge holds where rock is over the tile's middle: two corners a step thick, but not across its split", function () {
    var held = 0;

    // every ceiling of 46 and 47 under a flat top at 47, and every top of 47
    // and 48 over a flat ceiling at 47
    for (var n = 0; n < 15; n++)
      [true, false].forEach(function (under) {
        var c = [0, 1, 2, 3].map((k) => (under ? 46 : 47) + ((n >> k) & 1)),
          top = under ? [47, 47, 47, 47] : c,
          ceiling = under ? c : [47, 47, 47, 47],
          thick = top.map((h, k) => h - ceiling[k]),
          many = thick.filter(Boolean).length,
          // (b and c, or a and d: whichever the split goes along)
          across =
            many === 2 && (thick[0] === thick[3] || thick[1] === thick[2]),
          g = new Ground(() => 47);

        if (many === 0) return;
        g.apply({ own: { [((Y + 9) << 16) ^ (X + 9)]: top } });
        g.apply(g.plan([[DIG, slab(X + 9, Y + 9, [40, 40, 40, 40], ceiling)]]));

        var m = piece(g),
          is = g.columnAt(X + 9, Y + 9).at.length === 3;

        if (is) held++;
        // the middle by the tile's split: over it, or lost, never a hole in it
        expect(down(m, X + 9.5, Y + 9.48).length).toBe(is ? 3 : 1);
        if (many > 2) expect(is).toBe(true);
        if (many === 2 && !across) expect(is).toBe(true);
        if (many === 1) expect(is).toBe(false);
        if (many === 2 && across)
          // one of the two diagonals is the split's, thick all along; the
          // other has nothing over its middle
          expect(is).toBe(thick[0] === 1);
        expect(openEdges([m], 24, 24)).toEqual([]);
      });
    // of 29: lost are the eight of one corner, and two across the split
    expect(held).toBe(19);
  });

  it("a slope's ceiling from 6 to 7 under a flat top is rounded down in the middle", function () {
    // (AUDIT B2: lost as the prototype has it)
    var g = dug(
        () => 47,
        [DIG, box(X + 6, X + 9, Y + 9, Y + 10, 40, 46)],
        [DIG, slab(X + 9, Y + 9, [40, 40, 40, 40], [46, 47, 46, 47])],
      ),
      m = piece(g);

    closed(m);
    [0.2, 0.5, 0.8].forEach((u) => {
      expect(down(m, X + 9 + u, Y + 9.4)).toEqual([
        [expect.closeTo(47, 3), true],
        [expect.closeTo(46 + u, 3), false],
        [expect.closeTo(40, 3), true],
      ]);
    });
  });

  it("a ball by a wall, a floor, a ceiling is closed, heaped too, as whole tiles and quarters", function () {
    [3, 5, 8].forEach(function (r) {
      [
        dug(() => 60, [DIG, ball(X + 12, Y + 12, 60, r)]),
        dug(() => 90, [DIG, ball(X + 12, Y + 12, 50, r)]),
        dug((x) => (x > X + 12 ? 100 : 40), [DIG, ball(X + 12, Y + 12, 60, r)]),
        dug(() => 60, [HEAP, ball(X + 12, Y + 12, 60, r)]),
      ].forEach(function (g) {
        var m = piece(g);

        closed(m);
        triangles([m])
          .flat(2)
          .forEach((v) => expect(Math.abs((v * 4) % 1)).toBe(0));
      });
    });
  });
});
