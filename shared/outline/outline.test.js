import { describe, expect, it } from "vitest";
import { trace, inward, DX, DY } from "./index.js";

function of(list) {
  return trace(
    list.map((t) => t[0]),
    list.map((t) => t[1]),
    list.length,
  );
}

// a ring's signed area (anticlockwise positive), from its points
function area(o, r) {
  var a = 0;

  for (var k = o.start[r]; k < o.start[r + 1]; k++) {
    var x0 = o.x[k],
      y0 = o.y[k],
      x1 = x0 + DX[o.way[k]],
      y1 = y0 + DY[o.way[k]];

    a += x0 * y1 - x1 * y0;
  }

  return a / 2;
}

function closed(o, r) {
  for (var k = o.start[r]; k < o.start[r + 1]; k++) {
    var n = k + 1 < o.start[r + 1] ? k + 1 : o.start[r];

    if (o.x[k] + DX[o.way[k]] !== o.x[n] || o.y[k] + DY[o.way[k]] !== o.y[n])
      return false;
  }

  return true;
}

describe("outline", () => {
  it("one tile: a ring of four edges, anticlockwise, the tile inside", () => {
    var o = of([[5, 7]]);

    expect(o.rings).toBe(1);
    expect(o.edges).toBe(4);
    expect(area(o, 0)).toBe(1);
    expect(closed(o, 0)).toBe(true);
    expect(Array.from(o.tx)).toEqual([5, 5, 5, 5]);
    expect(Array.from(o.ty)).toEqual([7, 7, 7, 7]);
  });

  it("a block: inner edges gone, a point a grid point", () => {
    var list = [];

    for (var y = 0; y < 3; y++) for (var x = 0; x < 4; x++) list.push([x, y]);

    var o = of(list);

    expect(o.rings).toBe(1);
    expect(o.edges).toBe(14);
    expect(area(o, 0)).toBe(12);
    expect(closed(o, 0)).toBe(true);
  });

  it("a hole is a ring of its own, wound the other way", () => {
    var list = [];

    for (var y = 0; y < 3; y++)
      for (var x = 0; x < 3; x++) if (x !== 1 || y !== 1) list.push([x, y]);

    var o = of(list),
      areas = [area(o, 0), area(o, 1)].sort((a, b) => a - b);

    expect(o.rings).toBe(2);
    expect(areas).toEqual([-1, 9]);
    expect(closed(o, 0) && closed(o, 1)).toBe(true);
  });

  it("pieces apart are rings apart; a tile twice counts once", () => {
    var o = of([
      [0, 0],
      [0, 0],
      [5, 5],
      [-3, -9],
    ]);

    expect(o.rings).toBe(3);
    expect(o.edges).toBe(12);
    expect(area(o, 0) + area(o, 1) + area(o, 2)).toBe(3);
  });

  it("tiles touching at a corner: every edge once, rings closed", () => {
    var o = of([
        [0, 0],
        [1, 1],
      ]),
      total = 0;

    for (var r = 0; r < o.rings; r++) {
      expect(closed(o, r)).toBe(true);
      total += area(o, r);
    }
    expect(o.edges).toBe(8);
    expect(total).toBe(2);
  });

  it("each edge's tile is the one to its left", () => {
    var list = [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
      has = new Set(list.map((t) => t.join())),
      o = of(list);

    for (var k = 0; k < o.edges; k++) {
      // the edge's middle moved half a tile to the left of its way
      var mx = o.x[k] + DX[o.way[k]] / 2 - DY[o.way[k]] / 2,
        my = o.y[k] + DY[o.way[k]] / 2 + DX[o.way[k]] / 2;

      expect([Math.floor(mx), Math.floor(my)]).toEqual([o.tx[k], o.ty[k]]);
      expect(has.has(o.tx[k] + "," + o.ty[k])).toBe(true);
    }
  });

  it("inward: square to a run, both ways at a corner, into the tiles", () => {
    var out = [0, 0];

    expect(inward(0, 0, out)).toEqual([0, 1]);
    expect(inward(1, 1, out)).toEqual([-1, 0]);
    // the corner of one tile at (1, 0): come by +x, left by +y
    expect(inward(0, 1, out)).toEqual([-1, 1]);
    // a hole's corner (wound clockwise): come by +y, left by +x
    expect(inward(1, 0, out)).toEqual([-1, 1]);
  });

  it("nothing: no rings", () => {
    var o = trace([], [], 0);

    expect(o.rings).toBe(0);
    expect(o.edges).toBe(0);
  });
});
