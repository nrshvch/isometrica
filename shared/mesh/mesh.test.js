import { describe, expect, it } from "vitest";
import {
  ground,
  boxes,
  setBox,
  bytesOf,
  BOX_VERTICES,
  writer,
  addQuad,
  addTriangle,
  addBox,
  addGable,
  addCone,
  addPlaced,
  addTurned,
  addAgain,
  finish,
  reset,
  edges,
} from "./index.js";

// every triangle's winding agrees with its vertices' normal (front faces out)
function windingsAgree(g) {
  var p = g.positions,
    n = g.normals,
    idx = g.indices;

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
      cx = uy * vz - uz * vy,
      cy = uz * vx - ux * vz,
      cz = ux * vy - uy * vx;

    if (cx * n[a] + cy * n[a + 1] + cz * n[a + 2] <= 0) return false;
  }

  return true;
}

// tiles whose corners agree with their neighbours': heights f at the grid's
// points, each tile's four copied in (x, y), (x+1, y), (x, y+1), (x+1, y+1)
function grid(w, h, f) {
  var corners = new Float32Array(w * h * 4),
    colours = new Uint8Array(w * h * 3);

  for (var y = 0; y < h; y++)
    for (var x = 0; x < w; x++) {
      var k = (y * w + x) * 4;

      corners[k] = f(x, y);
      corners[k + 1] = f(x + 1, y);
      corners[k + 2] = f(x, y + 1);
      corners[k + 3] = f(x + 1, y + 1);
    }
  for (var i = 0; i < w * h; i++) colours.set([i & 255, 2, 3], i * 3);

  return { corners: corners, cols: w, rows: h, colours: colours };
}

// tiles flat at heights given row by row, each its own level
function steps(levels) {
  var rows = levels.length,
    cols = levels[0].length;

  return grid(cols, rows, function () {
    return 0;
  }).corners.map(function (_, k) {
    var t = k >> 2;

    return levels[(t / cols) | 0][t % cols];
  });
}

function counts(g) {
  var up = 0,
    side = 0;

  for (var v = 0; v < g.vertices; v++)
    if (g.normals[v * 3 + 1] > 0) up++;
    else if (g.normals[v * 3 + 1] === 0) side++;

  return { up: up, side: side };
}

describe("ground", function () {
  it("makes flat ground a quad a tile, facing up, no walls", function () {
    var m = grid(4, 3, function () {
        return 2;
      }),
      g = ground(Object.assign(m, { x: 0, y: 0, w: 4, h: 3, scale: 0.5 }));

    expect(g.vertices).toBe(4 * 12);
    expect(g.triangles).toBe(24);
    expect(g.indices).toBeInstanceOf(Uint16Array);
    for (var v = 0; v < g.vertices; v++) {
      expect(g.positions[v * 3 + 1]).toBe(1);
      expect(Array.from(g.normals.subarray(v * 3, v * 3 + 3))).toEqual([
        0, 1, 0,
      ]);
    }
    expect(windingsAgree(g)).toBe(true);
  });

  it("splits a tile with a corner raised into two facets of their own", function () {
    var m = grid(1, 1, function (x, y) {
        return x === 1 && y === 0 ? 1 : 0;
      }),
      g = ground(Object.assign(m, { x: 0, y: 0, w: 1, h: 1 }));

    expect(g.vertices).toBe(6);
    expect(windingsAgree(g)).toBe(true);
    // the split is on the diagonal away from the raised corner: one facet
    // stays flat
    var flat = 0;

    for (var v = 0; v < 6; v++) if (g.normals[v * 3 + 1] === 1) flat++;
    expect(flat).toBe(3);
  });

  it("keeps a plane sloping one way as one quad, steep or not", function () {
    var m = grid(2, 2, function (x) {
        return x * 3;
      }),
      g = ground(Object.assign(m, { x: 0, y: 0, w: 2, h: 2 }));

    expect(g.vertices).toBe(16);
    expect(windingsAgree(g)).toBe(true);
    expect(g.normals[0]).toBeCloseTo(-3 / Math.sqrt(10));
  });

  it("takes a stretch of a bigger grid, relative to its corner, colours by tile", function () {
    var m = grid(8, 8, function (x, y) {
        return (x * 7 + y * 3) % 4;
      }),
      g = ground(Object.assign(m, { x: 4, y: 2, w: 3, h: 2 }));

    expect(windingsAgree(g)).toBe(true);
    expect(counts(g).side).toBe(0);
    var xs = [],
      zs = [];

    for (var v = 0; v < g.vertices; v++) {
      xs.push(g.positions[v * 3]);
      zs.push(g.positions[v * 3 + 2]);
    }
    expect(Math.min.apply(null, xs)).toBe(0);
    expect(Math.max.apply(null, xs)).toBe(3);
    expect(Math.max.apply(null, zs)).toBe(2);
    // the first vertex is tile (4, 2)'s: colour index 2 * 8 + 4
    expect(g.colors[0]).toBe(20);
  });
});

describe("ground's walls", function () {
  it("puts up one wall, by the higher tile, facing out of it, as high as the step", function () {
    var m = grid(2, 1, function () {
      return 0;
    });

    m.corners = steps([[3, 1]]);
    var g = ground(Object.assign(m, { x: 0, y: 0, w: 2, h: 1, scale: 0.5 }));

    expect(windingsAgree(g)).toBe(true);
    expect(g.vertices).toBe(4 + 4 + 4);
    expect(g.triangles).toBe(6);
    // the wall: at x = 1, facing +x, from 0.5 up to 1.5
    var ys = [];

    for (var v = 0; v < g.vertices; v++)
      if (g.normals[v * 3] === 1) {
        expect(g.positions[v * 3]).toBe(1);
        ys.push(g.positions[v * 3 + 1]);
      }
    expect(ys.sort()).toEqual([0.5, 0.5, 1.5, 1.5]);
  });

  it("walls a tile standing up from its neighbours on all four sides", function () {
    var m = grid(3, 3, function () {
      return 0;
    });

    m.corners = steps([
      [0, 0, 0],
      [0, 2, 0],
      [0, 0, 0],
    ]);
    var g = ground(Object.assign(m, { x: 1, y: 1, w: 1, h: 1 }));

    expect(windingsAgree(g)).toBe(true);
    expect(counts(g)).toEqual({ up: 4, side: 16 });
    // a pit: the walls are its neighbours' to put up, not its own
    m.corners = steps([
      [2, 2, 2],
      [2, 0, 2],
      [2, 2, 2],
    ]);
    expect(
      counts(ground(Object.assign(m, { x: 1, y: 1, w: 1, h: 1 }))),
    ).toEqual({
      up: 4,
      side: 0,
    });
  });

  it("splits a wall where the two edges cross, each tile its own triangle", function () {
    var m = grid(2, 1, function () {
      return 0;
    });

    // tile 0's +x edge goes 2 to 0, tile 1's -x edge 0 to 2
    m.corners = new Float32Array([0, 2, 0, 0, 0, 0, 2, 0]);
    var g = ground(Object.assign(m, { x: 0, y: 0, w: 2, h: 1 }));

    expect(windingsAgree(g)).toBe(true);
    expect(counts(g).side).toBe(6);
    // both triangles meet halfway along the edge, at height 1
    var mid = 0;

    for (var v = 0; v < g.vertices; v++)
      if (
        g.normals[v * 3 + 1] === 0 &&
        g.positions[v * 3 + 2] === 0.5 &&
        g.positions[v * 3 + 1] === 1
      )
        mid++;
    expect(mid).toBe(2);
  });

  it("walls a stretch's edge from the tile past it, and none at the grid's edge", function () {
    var m = grid(2, 1, function () {
      return 0;
    });

    m.corners = steps([[4, 0]]);
    var left = ground(Object.assign({}, m, { x: 0, y: 0, w: 1, h: 1 })),
      right = ground(Object.assign({}, m, { x: 1, y: 0, w: 1, h: 1 }));

    expect(counts(left).side).toBe(4);
    expect(counts(right).side).toBe(0);
  });
});

// a smooth ground's vertices at (x, z): each its index
function at(g, x, z) {
  var out = [];

  for (var v = 0; v < g.vertices; v++)
    if (g.positions[v * 3] === x && g.positions[v * 3 + 2] === z) out.push(v);
  return out;
}

function unit(g, v) {
  return Array.from(g.normals.subarray(v * 3, v * 3 + 3)).map(function (n) {
    return n / 32767;
  });
}

// every triangle as its corners' positions, sorted: the shape, however
// the vertices are shared
function shape(g) {
  var out = [];

  for (var t = 0; t < g.triangles; t++) {
    var tri = [];

    for (var e = 0; e < 3; e++) {
      var v = g.indices[t * 3 + e];

      tri.push(Array.from(g.positions.subarray(v * 3, v * 3 + 3)).join(","));
    }
    out.push(tri.sort().join(" "));
  }
  return out.sort();
}

// a hill with a cliff through it: heights by grid point, but tiles right
// of x = 4 stand 3 higher
function hill(w, h) {
  var m = grid(w, h, function (x, y) {
    return Math.round(2 * Math.sin(x * 0.9) + 1.5 * Math.cos(y * 0.7));
  });

  for (var t = 0; t < w * h; t++)
    if (t % w >= 4) for (var c = 0; c < 4; c++) m.corners[t * 4 + c] += 3;
  return m;
}

describe("ground, smooth", function () {
  it("shares a vertex a grid point on flat ground, facing up", function () {
    var m = grid(4, 3, function () {
        return 2;
      }),
      g = ground(
        Object.assign(m, { x: 0, y: 0, w: 4, h: 3, scale: 0.5, smooth: true }),
      );

    expect(g.vertices).toBe(5 * 4);
    expect(g.tops).toBe(20);
    expect(g.triangles).toBe(24);
    expect(g.normals).toBeInstanceOf(Int16Array);
    for (var v = 0; v < g.vertices; v++) {
      expect(g.positions[v * 3 + 1]).toBe(1);
      expect(unit(g, v)).toEqual([0, 1, 0]);
    }
    expect(windingsAgree(g)).toBe(true);
  });

  it("is the same shape as the faceted ground, walls and all", function () {
    var m = hill(9, 7),
      o = { x: 1, y: 1, w: 7, h: 5, scale: 0.25 },
      flat = ground(Object.assign({}, m, o)),
      smooth = ground(Object.assign({ smooth: true }, m, o));

    expect(smooth.triangles).toBe(flat.triangles);
    expect(shape(smooth)).toEqual(shape(flat));
    expect(smooth.vertices).toBeLessThan(flat.vertices / 2);
    expect(windingsAgree(smooth)).toBe(true);
  });

  it("gives a corner the mean of the tiles' facets round it", function () {
    // flat to x = 2, then a plane rising 1 a tile: the crease's vertices
    // look halfway between up and the slope's normal
    var m = grid(4, 3, function (x) {
        return Math.max(0, x - 2);
      }),
      g = ground(Object.assign(m, { x: 0, y: 0, w: 4, h: 3, smooth: true })),
      crease = unit(g, at(g, 2, 1)[0]),
      slope = unit(g, at(g, 3, 1)[0]),
      l = Math.hypot(-1, 2);

    expect(at(g, 2, 1).length).toBe(1);
    expect(unit(g, at(g, 1, 1)[0])).toEqual([0, 1, 0]);
    expect(crease[0]).toBeCloseTo(-1 / l, 3);
    expect(crease[1]).toBeCloseTo(2 / l, 3);
    expect(crease[2]).toBeCloseTo(0, 3);
    expect(slope[0]).toBeCloseTo(-Math.SQRT1_2, 3);
    expect(slope[1]).toBeCloseTo(Math.SQRT1_2, 3);
  });

  it("keeps a step a crease: no vertex shared across it, the wall flat", function () {
    var m = { corners: steps([[0, 0, 2, 2]]), cols: 4, rows: 1 };

    m.colours = new Uint8Array([10, 0, 0, 10, 0, 0, 200, 0, 0, 200, 0, 0]);

    var g = ground(Object.assign(m, { x: 0, y: 0, w: 4, h: 1, smooth: true })),
      edge = at(g, 2, 0);

    // the low tile's corner, the high tile's, and the wall's two
    expect(edge.length).toBe(4);
    edge.forEach(function (v) {
      var n = unit(g, v);

      if (v < g.tops) {
        expect(n).toEqual([0, 1, 0]);
        // each side's colour its own tiles', not mixed over the step
        expect(g.colors[v * 3]).toBe(g.positions[v * 3 + 1] === 2 ? 200 : 10);
      } else expect(n.map(Math.round)).toEqual([-1, 0, 0]);
    });
    expect(g.vertices - g.tops).toBe(4);
    // the walls' indices follow the tops', a range of their own
    expect(g.walls).toBe(4 * 2 * 3);
    expect(g.indices.length - g.walls).toBe(6);
    for (var i = 0; i < g.indices.length; i++)
      expect(g.indices[i] >= g.tops).toBe(i >= g.walls);
  });

  it("a vertex's colour is the mean of the tiles sharing it", function () {
    var m = grid(2, 2, function () {
      return 0;
    });

    m.colours = new Uint8Array([0, 0, 0, 100, 0, 0, 0, 40, 0, 0, 0, 80]);

    var g = ground(Object.assign(m, { x: 0, y: 0, w: 2, h: 2, smooth: true })),
      mid = at(g, 1, 1)[0],
      corner = at(g, 2, 0)[0];

    expect(Array.from(g.colors.subarray(mid * 3, mid * 3 + 3))).toEqual([
      25, 10, 20,
    ]);
    expect(Array.from(g.colors.subarray(corner * 3, corner * 3 + 3))).toEqual([
      100, 0, 0,
    ]);
  });

  it("two stretches of one grid agree along their edge: normals, colours", function () {
    var m = hill(12, 8),
      a = ground(
        Object.assign({ smooth: true }, m, { x: 1, y: 1, w: 5, h: 6 }),
      ),
      b = ground(
        Object.assign({ smooth: true }, m, { x: 6, y: 1, w: 5, h: 6 }),
      ),
      met = 0;

    for (var va = 0; va < a.tops; va++) {
      if (a.positions[va * 3] !== 5) continue;
      for (var vb = 0; vb < b.tops; vb++) {
        if (
          b.positions[vb * 3] !== 0 ||
          b.positions[vb * 3 + 1] !== a.positions[va * 3 + 1] ||
          b.positions[vb * 3 + 2] !== a.positions[va * 3 + 2]
        )
          continue;
        met++;
        expect(Array.from(b.normals.subarray(vb * 3, vb * 3 + 3))).toEqual(
          Array.from(a.normals.subarray(va * 3, va * 3 + 3)),
        );
        expect(Array.from(b.colors.subarray(vb * 3, vb * 3 + 3))).toEqual(
          Array.from(a.colors.subarray(va * 3, va * 3 + 3)),
        );
      }
    }
    // every grid point down the edge met its other side
    expect(met).toBeGreaterThanOrEqual(7);
  });

  it("an edge's normals do not depend on tiles two away", function () {
    var m = hill(12, 8),
      before = ground(
        Object.assign({ smooth: true }, m, { x: 1, y: 1, w: 5, h: 6 }),
      );

    // the tile two past the stretch's edge moves: nothing of the stretch does
    for (var c = 0; c < 4; c++) m.corners[(3 * 12 + 7) * 4 + c] += 5;

    var after = ground(
      Object.assign({ smooth: true }, m, { x: 1, y: 1, w: 5, h: 6 }),
    );

    expect(Array.from(after.normals)).toEqual(Array.from(before.normals));
    expect(Array.from(after.positions)).toEqual(Array.from(before.positions));
  });
});

describe("boxes", function () {
  var bounds = new Float32Array([0, 0, 0, 1, 2, 3, 5, 0, 5, 7, 1, 6]),
    colours = new Uint8Array([10, 20, 30, 40, 50, 60]);

  it("merges boxes, 20 vertices and 10 triangles each, faces out", function () {
    var g = boxes(2, bounds, colours);

    expect(g.vertices).toBe(40);
    expect(g.triangles).toBe(20);
    expect(g.indices.length).toBe(60);
    expect(windingsAgree(g)).toBe(true);
    expect(g.colors[BOX_VERTICES * 3]).toBe(40);
    expect(bytesOf(g)).toBe(40 * 12 * 2 + 40 * 3 + 60 * 2);
  });

  it("spans each box's bounds exactly", function () {
    var g = boxes(2, bounds, colours),
      lo = [9, 9, 9],
      hi = [-9, -9, -9];

    for (var v = 0; v < BOX_VERTICES; v++)
      for (var k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], g.positions[v * 3 + k]);
        hi[k] = Math.max(hi[k], g.positions[v * 3 + k]);
      }
    expect(lo).toEqual([0, 0, 0]);
    expect(hi).toEqual([1, 2, 3]);
  });

  it("rewrites one box in place, and a zero box draws nothing", function () {
    var g = boxes(2, bounds, colours),
      before = g.positions.slice(0, BOX_VERTICES * 3);

    setBox(g, 1, new Float32Array([2, 0, 2, 2, 0, 2]), 0, colours, 0);
    expect(g.positions.slice(0, BOX_VERTICES * 3)).toEqual(before);
    for (var v = BOX_VERTICES; v < 2 * BOX_VERTICES; v++)
      expect(Array.from(g.positions.subarray(v * 3, v * 3 + 3))).toEqual([
        2, 0, 2,
      ]);
  });

  it("goes over to 32-bit indices past 65,536 vertices", function () {
    var n = 3300,
      many = new Float32Array(n * 6),
      c = new Uint8Array(n * 3);

    for (var i = 0; i < n; i++) many.set([i, 0, 0, i + 1, 1, 1], i * 6);
    expect(boxes(n, many, c).indices).toBeInstanceOf(Uint32Array);
    expect(boxes(3276, many, c).indices).toBeInstanceOf(Uint16Array);
  });
});

// the least and most of a geometry's positions, x y z
function extent(g) {
  var lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];

  for (var v = 0; v < g.vertices; v++)
    for (var k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], g.positions[v * 3 + k]);
      hi[k] = Math.max(hi[k], g.positions[v * 3 + k]);
    }

  return [lo, hi];
}

describe("writer", function () {
  it("writes faces over again of corners it has, growing as it must", function () {
    var w = writer(1, 1);

    addTriangle(w, 5, 0, 0, 5, 1, 0, 6, 0, 0, 1, 2, 3);
    addTriangle(w, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 2, 3);
    for (var i = 0; i < 40; i++) addAgain(w, 3, [0, 1, 2]);
    var g = finish(w);

    expect(g.vertices).toBe(6);
    expect(g.triangles).toBe(42);
    expect(Array.from(g.indices.subarray(41 * 3))).toEqual([3, 4, 5]);
  });

  it("writes quads and triangles facing their fronts, Int8 normals", function () {
    var w = writer(1, 1);

    addQuad(w, 0, 0, 0, 1, 0, 0, 1, 0, -1, 0, 0, -1, 9, 8, 7);
    addTriangle(w, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 2, 3);
    var g = finish(w);

    expect(g.vertices).toBe(7);
    expect(g.triangles).toBe(3);
    expect(g.normals).toBeInstanceOf(Int8Array);
    expect(Array.from(g.normals.subarray(0, 3))).toEqual([0, 127, 0]);
    expect(Array.from(g.normals.subarray(12, 15))).toEqual([0, 0, -127]);
    expect(g.colors[0]).toBe(9);
    expect(windingsAgree(g)).toBe(true);
  });

  it("grows past the room it was given, and trims to what was written", function () {
    var w = writer(16, 48);

    for (var i = 0; i < 100; i++) addBox(w, i, 0, 0, i + 0.5, 1, 1, 1, 1, 1);
    var g = finish(w);

    expect(g.vertices).toBe(100 * BOX_VERTICES);
    expect(g.triangles).toBe(1000);
    expect(g.positions.length).toBe(g.vertices * 3);
    expect(g.indices).toBeInstanceOf(Uint16Array);
    expect(bytesOf(g)).toBe(2000 * 18 + 3000 * 2);
    expect(windingsAgree(g)).toBe(true);
    reset(w);
    expect(finish(w).vertices).toBe(0);
  });

  it("writes the same box as boxes()", function () {
    var w = writer(),
      g;

    addBox(w, 0, 0, 0, 1, 2, 3, 5, 6, 7);
    g = finish(w);
    var b = boxes(
      1,
      new Float32Array([0, 0, 0, 1, 2, 3]),
      new Uint8Array([5, 6, 7]),
    );

    expect(g.positions).toEqual(b.positions);
    expect(Array.from(g.indices)).toEqual(Array.from(b.indices));
    for (var k = 0; k < g.normals.length; k++)
      expect(g.normals[k]).toBe(b.normals[k] * 127);
  });

  it("puts a gable roof over its rectangle, ridge in the middle", function () {
    [true, false].forEach(function (alongX) {
      var w = writer();

      addGable(w, 0, 0, 2, 1, 3, 4, alongX, 1, 1, 1);
      var g = finish(w),
        e = extent(g);

      expect(g.triangles).toBe(6);
      expect(windingsAgree(g)).toBe(true);
      expect(e).toEqual([
        [0, 3, 0],
        [2, 4, 1],
      ]);
      // every normal points up or out, none down
      for (var v = 0; v < g.vertices; v++)
        expect(g.normals[v * 3 + 1]).toBeGreaterThanOrEqual(0);
    });
  });

  it("makes a cone of its sides facing out", function () {
    var w = writer();

    addCone(w, 5, 1, 5, 0.5, 2, 5, 1, 1, 1);
    var g = finish(w);

    expect(g.triangles).toBe(5);
    expect(windingsAgree(g)).toBe(true);
    for (var v = 0; v < g.vertices; v++) {
      var dx = g.positions[v * 3] - 5,
        dz = g.positions[v * 3 + 2] - 5;

      // outward: the normal points away from the axis at the base
      if (g.positions[v * 3 + 1] === 1)
        expect(
          dx * g.normals[v * 3] + dz * g.normals[v * 3 + 2],
        ).toBeGreaterThan(0);
    }
  });

  it("places a geometry sized, turned and moved as InstancePool's matrix does", function () {
    var unit = writer();

    addBox(unit, 0, 0, 0, 1, 1, 1, 200, 100, 50);
    var src = finish(unit),
      w = writer();

    // a quarter turn: the unit's +z face looks along +x, its x along -z
    addPlaced(w, src, 10, 1, 20, Math.PI / 2, 2, 3, 0.5);
    var g = finish(w),
      e = extent(g);

    expect(e[0][0]).toBeCloseTo(10);
    expect(e[1][0]).toBeCloseTo(10.5);
    expect(e[0][1]).toBeCloseTo(1);
    expect(e[1][1]).toBeCloseTo(4);
    expect(e[0][2]).toBeCloseTo(18);
    expect(e[1][2]).toBeCloseTo(20);
    expect(windingsAgree(g)).toBe(true);
    expect(g.colors[0]).toBe(200);
    // the unit's +z face (face 3, vertices 12-15) now faces +x
    expect(g.normals[12 * 3]).toBe(127);
    expect(g.normals[12 * 3 + 2]).toBe(0);
  });
});

describe("edges", function () {
  it("a box: its 12 edges and the 4 round its open bottom, no diagonals", function () {
    var w = writer(32, 64);

    addBox(w, 0, 0, 0, 1, 1, 1, 9, 9, 9);
    var e = edges(finish(w), 20);

    // the 8 edges of its sides and top, the 4 open ones at the bottom
    expect(e.length / 6).toBe(12);
    for (var i = 0; i < e.length; i += 6) {
      var moved = [0, 1, 2].filter((k) => e[i + k] !== e[i + 3 + k]).length;

      expect(moved).toBe(1);
    }
  });

  it("two quads in one plane share no line; at an angle they do", function () {
    var w = writer(16, 16);

    addQuad(w, 0, 0, 1, 1, 0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1);
    addQuad(w, 1, 0, 1, 2, 0, 1, 2, 0, 0, 1, 0, 0, 1, 1, 1);
    expect(edges(finish(w), 20).length / 6).toBe(6);
    var v = writer(16, 16);

    addQuad(v, 0, 0, 1, 1, 0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1);
    addQuad(v, 1, 0, 1, 2, 0.5, 1, 2, 0.5, 0, 1, 0, 0, 1, 1, 1);
    expect(edges(finish(v), 20).length / 6).toBe(7);
    expect(edges(finish(v), 40).length / 6).toBe(6);
  });
});

describe("addTurned", function () {
  it("turns a quarter at a time about the corner, details kept", function () {
    var src = writer(8, 8);

    addBox(src, 0, 0, 0, 2, 1, 1, 9, 9, 9);
    var g = finish(src);

    g.details = new Int16Array(g.vertices * 4).fill(7);
    var w = writer(8, 8);

    addTurned(w, g, 10, 0, 20, 1, 2, 1);
    var out = finish(w),
      xs = [],
      zs = [];

    for (var v = 0; v < out.vertices; v++) {
      xs.push(out.positions[v * 3]);
      zs.push(out.positions[v * 3 + 2]);
    }
    // 2 along x by 1 along z, turned once: 1 along x by 2 along z
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([10, 11]);
    expect([Math.min(...zs), Math.max(...zs)]).toEqual([20, 22]);
    expect(out.details[0]).toBe(7);
    expect(out.triangles).toBe(g.triangles);
  });

  it("leaves no details where nothing detailed was copied", function () {
    var w = writer(8, 8);

    addBox(w, 0, 0, 0, 1, 1, 1, 1, 1, 1);
    expect(finish(w).details).toBeUndefined();
  });
});
