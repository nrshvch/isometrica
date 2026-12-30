import { describe, expect, it, vi } from "vitest";
import { DIG, Ground, HEAP, box } from "./index.js";
import { crownAt, meshOf } from "./mesh.js";
import { names, openEdges, piercings, triangles } from "../fixtures/check.js";
import { pieceOf } from "../fixtures/scenes.js";

// (many worlds a test: longer where all the cores are busy)
vi.setConfig({ testTimeout: 30000 });

var X = 48 * 600,
  Y = 48 * 700;

function at(x, y) {
  return (y << 16) ^ x;
}

function closed(ground, more) {
  var m = [0, 48].map((dx) => pieceOf(ground, X + dx, Y, 48, 48, more));

  expect(openEdges(m, 96, 48)).toEqual([]);

  return m;
}

// a line's triangles along x at y, z of the chunk: how many are in its way
function inWay(m, y, z, x0, x1) {
  return triangles([m]).filter(function (t) {
    var p = t.map((v) => [v[1] - y, v[2] - Y - z]),
      s = p.map((a, i) => {
        var b = p[(i + 1) % 3];

        return Math.sign(a[0] * b[1] - a[1] * b[0]);
      });

    return (
      s[0] !== 0 &&
      s[0] === s[1] &&
      s[1] === s[2] &&
      Math.min(...t.map((v) => v[0])) >= X + x0 &&
      Math.max(...t.map((v) => v[0])) <= X + x1
    );
  }).length;
}

describe("a tunnel under ground on corners of its own", function () {
  // a tile pulled up at 20, 20 on level ground, and a tunnel at 40 under it
  function world() {
    var g = new Ground(() => 60);

    g.apply({ own: { [at(X + 20, Y + 20)]: [60, 60, 60, 63] } });

    return g;
  }

  it("keeps its floor, its ceiling and its walls, the skin's own", function () {
    var g = world(),
      plain = new Ground(() => 60),
      plan = [[DIG, box(X + 15, X + 26, Y + 20, Y + 21, 40, 46)]],
      under = (m) =>
        new Set(
          names(m).filter((n) =>
            n.split("|").every((p) => +p.split(",")[1] < 13000),
          ),
        );

    g.apply(g.plan(plan));
    plain.apply(plain.plan(plan));

    var m = pieceOf(g, X, Y, 48, 48);

    expect(openEdges([m], 48, 48)).toEqual([]);
    expect(piercings([m], [X + 1, X + 47, Y + 1, Y + 47])).toEqual([]);
    expect(under(m)).toEqual(under(pieceOf(plain, X, Y, 48, 48)));
    expect(under(m).size).toBeGreaterThan(100);
  });

  it("a mouth in a wall of such a tile is open, over it and beside it is wall", function () {
    var g = new Ground(() => 60),
      own = {};

    for (var n = 0; n < 9; n++)
      own[at(X + 20 + (n % 3), Y + 20 + Math.floor(n / 3))] = [80, 80, 80, 80];
    g.apply({ own: own });

    var before = pieceOf(g, X, Y, 48, 48);

    g.apply(g.plan([[DIG, box(X + 20, X + 23, Y + 21, Y + 22, 62, 68)]]));

    var m = pieceOf(g, X, Y, 48, 48);

    expect(openEdges([m], 48, 48)).toEqual([]);
    expect(inWay(before, 16.3, 21.55, 18, 25)).toBe(2);
    expect(inWay(m, 16.3, 21.55, 18, 25)).toBe(0);
    expect(inWay(m, 18.6, 21.55, 18, 25)).toBe(2);
    expect(inWay(m, 15.2, 21.55, 18, 25)).toBe(2);
  });
});

describe("what is dug", function () {
  // a cliff of ten tiles at x 20, a tunnel through all behind it
  function world() {
    var g = new Ground((x) => (x > X + 20 ? 100 : 60));

    g.apply(g.plan([[DIG, box(X + 21, X + 47, Y + 20, Y + 22, 64, 84)]]));

    return g;
  }

  // the tunnel's wall, its points between floor and ceiling, along y
  function wall(m) {
    return triangles([m])
      .flat()
      .filter(
        (p) => p[0] > X + 24 && p[0] < X + 44 && p[1] > 16.01 && p[1] < 20.99,
      )
      .map((p) => p[2] - Y);
  }

  it("has the cliffs' carving on its walls: into the rock, never out of it", function () {
    var at = wall(closed(world())[0]),
      in1 = at.filter((z) => z !== 20 && z !== 22);

    expect(in1.length).toBeGreaterThan(at.length / 4);
    at.forEach((z) => expect(z <= 20 || z >= 22).toBe(true));
    expect(Math.min(...at)).toBeGreaterThanOrEqual(19.25);
  });

  it("stands straight where something stands in it, and only by that floor", function () {
    var g = world(),
      asked = new Set(),
      on = (floor) =>
        function (x, y, corners) {
          if (corners !== null) asked.add(corners.join());

          return y - Y >= 20 && y - Y < 22 && (corners !== null) === floor;
        },
      wide = wall(closed(g)[0]),
      // (a storey and a half over it: six steps, the room is 20 high)
      held = closed(g, { stands: on(true) })[0],
      low = triangles([held])
        .flat()
        .filter((p) => p[0] > X + 24 && p[0] < X + 44 && p[1] > 16)
        .filter((p) => p[1] <= 17.25);

    expect(asked).toEqual(new Set(["64,64,64,64"]));
    expect(low.length).toBeGreaterThan(50);
    low.forEach((p) => expect(p[2] % 1).toBe(0));
    // what stands over it, on the hill, holds none of it
    expect(wall(closed(g, { stands: on(false) })[0])).toEqual(wide);

    // a roof of a step between the two, neither the other's
    g = new Ground(() => 90);
    g.apply(g.plan([[DIG, box(X + 21, X + 47, Y + 20, Y + 22, 64, 89)]]));
    wide = wall(closed(g)[0]);
    expect(wall(closed(g, { stands: on(false) })[0])).toEqual(wide);
  });

  it("says of its vertices that they are dug, how light it is, which are a floor, which dry", function () {
    var g = world(),
      dry = new Uint8Array(50 * 50 * 3);

    for (var y = 0; y < 50; y++)
      for (var x = 31; x < 50; x++) dry[(y * 50 + x) * 3 + 2] = 255;

    var m = meshOf(g, X, Y, 48, 48, {
        seed: 1,
        colours: dry,
        day: (x) => (x < X + 21 ? 1 : 0.5),
      }),
      floors = 0,
      rest = 0;

    expect(m.marks.length).toBe(m.vertices * 4);
    for (var t = 0; t < m.cast; t += 3) {
      var v = [0, 1, 2].map((n) => m.indices[t + n]),
        p = v.map((n) => m.positions.subarray(n * 3, n * 3 + 3)),
        mark = v.map((n) => Array.from(m.marks.subarray(n * 4, n * 4 + 4))),
        inIt = p.every(
          (q) =>
            q[0] >= 21 && q[1] >= 16 && q[1] <= 21 && q[2] > 19 && q[2] < 23,
        );

      expect(mark.every((k) => k[0] === (inIt ? 255 : 0))).toBe(true);
      if (!inIt) continue;

      var floor = p.every((q) => q[1] === 16);

      if (floor) floors++;
      else rest++;
      mark.forEach((k, n) => {
        expect(k[2]).toBe(floor ? 255 : 0);
        // (at the mouth the mean of the open air's and the tunnel's)
        expect(p[n][0] < 21.5 ? [191, 213] : [128]).toContain(k[1]);
        // lit as it lies
        if (floor) expect(m.normals[v[n] * 3 + 1]).toBe(32767);
      });
      expect(mark[0][3]).toBe((p[0][0] + p[1][0] + p[2][0]) / 3 > 30 ? 255 : 0);
    }
    expect(floors).toBe(2 * 2 * 26);
    expect(rest).toBeGreaterThan(200);
  });

  it("a cliff under a slab is the cliff it was: a brow is of the ground under the air there", function () {
    // a cliff with corners in it, and rock heaped over it with a storey between
    var high = (x, y) => (x - X + (((y - Y) >> 2) % 3) * 2 > 24 ? 100 : 60),
      g = new Ground(high),
      low = (m) =>
        names(m).filter((n) =>
          n.split("|").every((p) => +p.split(",")[1] <= 25000),
        ),
      before = low(pieceOf(g, X, Y, 48, 48));

    g.apply(g.plan([[HEAP, box(X + 12, X + 36, Y + 8, Y + 40, 106, 112)]]));

    var m = pieceOf(g, X, Y, 48, 48);

    expect(low(m)).toEqual(before);
    // cut corners, or it would show nothing
    expect(
      triangles([m])
        .flat()
        .filter((p) => p[1] === 25 && p[0] % 1 && p[2] % 1).length,
    ).toBeGreaterThan(5);
  });

  it("no skirt hangs into it", function () {
    var g = new Ground((x) => (x > X + 60 ? 90 : 60));

    g.apply(g.plan([[DIG, box(X - 3, X + 3, Y + 20, Y + 22, 48, 54)]]));
    expect(crownAt(g, X, Y + 21)).toBeCloseTo(13.6);
    expect(crownAt(g, X + 0.25, Y + 21)).toBeCloseTo(13.6);
    expect(crownAt(g, X + 0.25, Y + 24)).toBe(-Infinity);

    var m = pieceOf(g, X, Y, 48, 48).g,
      low = Infinity,
      far = Infinity;

    for (var v = m.hem; v < m.vertices; v++) {
      var y = m.positions[v * 3 + 1];

      if (
        m.positions[v * 3] === 0.25 &&
        Math.abs(m.positions[v * 3 + 2] - 21) <= 1
      )
        low = Math.min(low, y);
      else far = Math.min(far, y);
    }
    expect(low).toBeCloseTo(13.6);
    expect(far).toBeCloseTo(15 - 4);
  });

  it("two chunks have the same of what is between them", function () {
    var g = new Ground((x, y) => (x - X + ((y - Y) >> 2) > 40 ? 90 : 60));

    g.apply(
      g.plan([
        [HEAP, box(X + 44, X + 53, Y + 8, Y + 16, 50, 80)],
        [DIG, box(X + 40, X + 60, Y + 11, Y + 13, 62, 70)],
        [DIG, box(X + 46, X + 50, Y + 20, Y + 40, 30, 36)],
      ]),
    );
    expect(piercings(closed(g), [X + 30, X + 70, Y + 1, Y + 47])).toEqual([]);
  });
});
