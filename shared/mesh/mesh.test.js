import { describe, expect, it } from "vitest";
import { ground, boxes, setBox, bytesOf, BOX_VERTICES } from "./index.js";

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
