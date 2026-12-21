import { describe, expect, it } from "vitest";
import {
  model,
  bySize,
  largest,
  clusters,
  hulls,
  area,
  fallen,
  inside,
} from "./index.js";

function boxes(list, cuts) {
  var n = list.length,
    o = {
      n: n,
      bounds: new Float32Array(n * 6),
      colors: new Uint8Array(n * 3),
      cutFirst: new Uint32Array(n + 1),
      planes: new Float32Array(0),
    },
    planes = [];

  list.forEach(function (b, i) {
    o.bounds.set(b.slice(0, 6), i * 6);
    o.colors.set(b[6] || [i * 40, 100, 100], i * 3);
    o.cutFirst[i] = planes.length / 4;
    ((cuts && cuts[i]) || []).forEach(function (p) {
      planes.push.apply(planes, p);
    });
  });
  o.cutFirst[n] = planes.length / 4;
  o.planes = Float32Array.from(planes);
  return o;
}

// the volume a closed surface holds (divergence theorem) and its area
function measure(g) {
  var p = g.positions,
    idx = g.indices,
    vol = 0,
    surf = 0;

  for (var t = 0; t < idx.length; t += 3) {
    var a = idx[t] * 3,
      b = idx[t + 1] * 3,
      c = idx[t + 2] * 3,
      ux = p[b] - p[a],
      uy = p[b + 1] - p[a + 1],
      uz = p[b + 2] - p[a + 2],
      vx = p[c] - p[a],
      vy = p[c + 1] - p[a + 1],
      vz = p[c + 2] - p[a + 2],
      nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;

    surf += Math.hypot(nx, ny, nz) / 2;
    vol += (p[a] * nx + p[a + 1] * ny + p[a + 2] * nz) / 6;
  }
  return { volume: vol, area: surf };
}

describe("model", function () {
  it("a box is 12 triangles, closed, outward", function () {
    var g = model(boxes([[0, 0, 0, 1, 2, 3]]));

    expect(g.triangles).toBe(12);
    var m = measure(g);

    expect(m.volume).toBeCloseTo(6, 5);
    expect(m.area).toBeCloseTo(22, 5);
  });

  it("drops faces where two boxes meet", function () {
    var g = model(
        boxes([
          [0, 0, 0, 1, 1, 1],
          [1, 0, 0, 2, 1, 1],
        ]),
      ),
      m = measure(g);

    expect(m.area).toBeCloseTo(10, 5);
    expect(m.volume).toBeCloseTo(2, 5);
  });

  it("exact: drops what is inside another, the union closed", function () {
    var o = boxes([
      [0, 0, 0, 4, 1, 4],
      [1, 0, 1, 3, 2, 3],
    ]);

    o.exact = true;
    var g = model(o),
      m = measure(g);

    // a slab with a block through it: 16 + 4 + the block's 4 over it
    expect(m.volume).toBeCloseTo(16 + 4, 5);
    expect(m.area).toBeCloseTo(2 * 16 + 4 * 4 + 4 * 2 * 1, 5);
  });

  it("not exact: a face partly inside another stays whole", function () {
    var g = model(
      boxes([
        [0, 0, 0, 4, 1, 4],
        [1, 0, 1, 3, 2, 3],
      ]),
    );

    // the slab's faces whole, the block's sides whole through it; only
    // its bottom, on the slab's bottom plane, cut out of the slab's
    expect(g.triangles).toBeLessThan(40);
  });

  it("keeps the later of two faces on one plane", function () {
    var g = model(
        boxes([
          [0, 0, 0, 2, 1, 2, [10, 10, 10]],
          [0, 0.5, 0, 1, 1, 1, [200, 0, 0]],
        ]),
      ),
      red = 0,
      top = 0;

    for (var v = 0; v < g.vertices; v++)
      if (g.normals[v * 3 + 1] > 100) {
        top++;
        if (g.colors[v * 3] === 200) red++;
      }
    expect(red).toBe(4);
    // the slab's top less the red square: pieces round it
    expect(top).toBeGreaterThan(4);
    expect(measure(g).volume).toBeCloseTo(4, 5);
  });

  it("cuts a box by planes: a gable", function () {
    // a 2 x 1 x 1 box under two slopes meeting at x 1, y 2
    var g = model(
        boxes(
          [[0, 0, 0, 2, 2, 1]],
          [
            [
              [-1, 1, 0, 1],
              [1, 1, 0, 3],
            ],
          ],
        ),
      ),
      m = measure(g);

    expect(m.volume).toBeCloseTo(2 * 1 * 1 + 1 * 1, 5);
    expect(g.triangles).toBe(2 + 2 * 3 + 2 * 2 + 2 * 2);
  });

  it("leaves out faces looking down on the floor", function () {
    var o = boxes([[0, 0, 0, 1, 1, 1]]);

    o.floor = 0;
    var g = model(o);

    expect(g.triangles).toBe(10);
    for (var v = 0; v < g.vertices; v++)
      expect(g.normals[v * 3 + 1]).toBeGreaterThan(-100);
  });

  it("scales, keeps bounds, and is the same twice", function () {
    var o = boxes([
      [0, 0, 0, 32, 12, 32],
      [4, 12, 4, 20, 20, 20],
    ]);

    o.scale = 1 / 32;
    var a = model(o),
      b = model(o);

    expect(Array.from(a.bounds)).toEqual([0, 0, 0, 1, 20 / 32, 1]);
    expect(a.positions).toEqual(b.positions);
    expect(a.indices).toEqual(b.indices);
    expect(a.details).toEqual(b.details);
  });

  it("gives each face its cell and a wall's v from its base", function () {
    var o = boxes([[0, 3, 0, 8, 15, 8]]);

    o.cells = Int16Array.from([1, 2, 3]);
    o.bases = Float32Array.from([3]);
    o.periods = Int16Array.from([12]);
    var g = model(o);

    for (var v = 0; v < g.vertices; v++) {
      var ny = g.normals[v * 3 + 1],
        cell = g.details[v * 4 + 2];

      if (Math.abs(ny) > 100) expect(cell).toBe(1);
      else {
        expect(cell).toBe(2);
        expect(g.details[v * 4 + 3]).toBe(12);
        expect([0, 96]).toContain(g.details[v * 4 + 1]);
      }
    }
  });

  it("a blob is closed and inside its box", function () {
    var o = boxes([]);

    o.blobs = Float32Array.from([0, 0, 0, 2, 2, 2]);
    o.blobColors = Uint8Array.from([0, 200, 0]);
    var g = model(o),
      m = measure(g);

    expect(g.triangles).toBe(20);
    expect(m.volume).toBeGreaterThan(1);
    expect(m.volume).toBeLessThan(8);
    for (var i = 0; i < 6; i++)
      expect(g.bounds[i]).toBeCloseTo([0, 0, 0, 2, 2, 2][i] * 1, 0);
  });
});

describe("masks", function () {
  var b = Float32Array.from([
    0, 0, 0, 10, 10, 10, 0, 0, 0, 10, 0.1, 10, 0, 0, 0, 1, 1, 1,
  ]);

  it("bySize keeps what is thick and big", function () {
    expect(Array.from(bySize(b, 3, 0.5, 5, null, new Uint8Array(3)))).toEqual([
      1, 0, 0,
    ]);
  });

  it("largest keeps the k biggest", function () {
    expect(Array.from(largest(b, 3, 2, null, new Uint8Array(3)))).toEqual([
      1, 1, 0,
    ]);
  });

  it("clusters what touches in like colours, and hulls them", function () {
    var bounds = Float32Array.from([
        0, 0, 0, 1, 1, 1, 1, 0, 0, 2, 1, 1, 5, 0, 0, 6, 1, 1, 2, 0, 0, 3, 1, 1,
      ]),
      colors = Uint8Array.from([0, 200, 0, 0, 210, 0, 0, 200, 0, 200, 0, 0]),
      ids = new Int32Array(4),
      n = clusters(bounds, colors, 4, [1, 1, 1, 1], 0.01, 30, ids);

    expect(n).toBe(3);
    expect(ids[0]).toBe(ids[1]);
    expect(ids[2]).not.toBe(ids[0]);
    expect(ids[3]).not.toBe(ids[1]);
    var h = hulls(bounds, colors, 4, ids, n);

    expect(Array.from(h.bounds.subarray(0, 6))).toEqual([0, 0, 0, 2, 1, 1]);
    expect(h.colors[1]).toBe(205);
  });

  it("area is signed by the normal", function () {
    expect(area([0, 0, 0, 1, 0, 0, 1, 1, 0], 0, 0, 1)).toBeCloseTo(0.5);
  });

  it("sliver: a board on a wall is its face alone, a thick box whole", function () {
    var wall = [0, 0, 0, 10, 10, 2],
      board = [2, 2, -0.2, 3, 8, 0],
      o = boxes([wall, board]),
      whole = model(o).triangles;

    o.sliver = 0.35;

    var g = model(o);

    // the board's four edges (8 triangles) gone, its face and the wall kept
    expect(whole - g.triangles).toBe(8);
    expect(g.triangles).toBe(12 + 2);
    // nothing of a box with no narrow face is lost
    o = boxes([wall]);
    o.sliver = 0.35;
    expect(model(o).triangles).toBe(12);
  });

  it("fallen: boxes laid flat in the lot, piled, the same twice; inside cuts", function () {
    var o = boxes([
        [0, 0, 0, 30, 1, 30],
        [5, 1, 5, 25, 14, 22],
        [4, 14, 4, 26, 20, 23],
        [28, 1, 2, 29, 9, 3],
      ]),
      opt = { lot: [0, 0, 30, 30], seed: 7, flat: 2, floor: 1 },
      f = fallen(o.bounds, o.colors, o.n, null, opt),
      again = fallen(o.bounds, o.colors, o.n, null, opt);

    expect(f.n).toBe(4);
    expect(Array.from(f.bounds)).toEqual(Array.from(again.bounds));
    // the ground stays; the rest lie in the lot, lower than they stood
    expect(Array.from(f.bounds.subarray(0, 6))).toEqual([0, 0, 0, 30, 1, 30]);
    for (var i = 1; i < f.n; i++) {
      var k = i * 6;

      expect(f.bounds[k]).toBeGreaterThanOrEqual(0);
      expect(f.bounds[k + 2]).toBeGreaterThanOrEqual(0);
      expect(f.bounds[k + 3]).toBeLessThanOrEqual(30 + 1e-4);
      expect(f.bounds[k + 5]).toBeLessThanOrEqual(30 + 1e-4);
      expect(f.bounds[k + 1]).toBeGreaterThanOrEqual(1);
      expect(f.bounds[k + 4]).toBeLessThan(8);
    }
    // lowest first: the roof last, on the walls it came down on, not in them
    expect(f.bounds[3 * 6 + 1]).toBeGreaterThanOrEqual(f.bounds[1 * 6 + 4]);
    expect(model(Object.assign(boxes([]), f)).triangles).toBeGreaterThan(0);

    var part = inside(f.bounds, f.colors, f.n, [0, 0, 0, 15, 99, 30]);

    expect(part.n).toBeGreaterThan(0);
    for (i = 0; i < part.n; i++)
      expect(part.bounds[i * 6 + 3]).toBeLessThanOrEqual(15);
  });
});
