import { describe, expect, it } from "vitest";
import { grid, clear, lay, rects, walls } from "./index.js";

function area(out, n) {
  var a = 0;

  for (var i = 0; i < n; i++)
    a += (out[i * 5 + 2] - out[i * 5]) * (out[i * 5 + 3] - out[i * 5 + 1]);
  return a;
}

describe("layers", () => {
  it("one rect laid is one rect out", () => {
    var g = grid(8),
      out = new Int16Array(100);

    lay(g, 2, 1, 6, 5, 0, 3);
    expect(rects(g, out)).toBe(1);
    expect(Array.from(out.subarray(0, 5))).toEqual([2, 1, 6, 5, 3]);
  });

  it("what is laid later lies over what was there; every cell once", () => {
    var g = grid(32),
      out = new Int16Array(5 * 64);

    lay(g, 0, 6, 32, 26, 0, 1);
    for (var a = 2; a < 32; a += 8) lay(g, a, 15, a + 4, 16, 0, 2);
    var n = rects(g, out),
      marks = 0;

    for (var i = 0; i < n; i++) if (out[i * 5 + 4] === 2) marks++;
    expect(marks).toBe(4);
    expect(area(out, n)).toBe(32 * 20);
    // no two rects overlap: the areas add up and each is of one id
    var seen = new Uint8Array(32 * 32);

    for (i = 0; i < n; i++)
      for (var y = out[i * 5 + 1]; y < out[i * 5 + 3]; y++)
        for (var x = out[i * 5]; x < out[i * 5 + 2]; x++) {
          expect(seen[y * 32 + x]).toBe(0);
          seen[y * 32 + x] = 1;
          expect(g.ids[y * 32 + x]).toBe(out[i * 5 + 4]);
        }
  });

  it("cells of one id at two heights are two rects", () => {
    var g = grid(4),
      out = new Int16Array(50);

    lay(g, 0, 0, 2, 4, 0, 1);
    lay(g, 2, 0, 4, 4, 1, 1);
    expect(rects(g, out)).toBe(2);
  });

  it("walls stand where heights differ, the higher cells at (dy, -dx)", () => {
    var g = grid(4),
      out = new Float32Array(8 * 16);

    lay(g, 0, 0, 4, 4, 0, 1);
    lay(g, 0, 0, 4, 1, 1, 2);
    // a strip along -y, a step over the rest: one wall inside, along y = 1
    var n = walls(g, Infinity, out),
      inside = [];

    for (var i = 0; i < n; i++)
      if (out[i * 8 + 7] === -1)
        inside.push(Array.from(out.subarray(i * 8, i * 8 + 8)));
    expect(inside).toEqual([[0, 1, 4, 1, 0, 1, 2, -1]]);
  });

  it("the grid's edges are walls against the outside's height, by side", () => {
    var g = grid(4),
      out = new Float32Array(8 * 16);

    lay(g, 0, 0, 4, 4, 1, 5);
    var n = walls(g, 0, out),
      sides = [];

    for (var i = 0; i < n; i++) {
      sides.push(out[i * 8 + 7]);
      expect(out[i * 8 + 4]).toBe(0);
      expect(out[i * 8 + 5]).toBe(1);
      expect(out[i * 8 + 6]).toBe(5);
    }
    expect(sides.sort()).toEqual([0, 1, 2, 3]);
    // going round with the inside at (dy, -dx): clockwise with y up
    var turn = 0;

    for (i = 0; i < n; i++) {
      var cx = (out[i * 8] + out[i * 8 + 2]) / 2 - 2,
        cy = (out[i * 8 + 1] + out[i * 8 + 3]) / 2 - 2,
        dx = out[i * 8 + 2] - out[i * 8],
        dy = out[i * 8 + 3] - out[i * 8 + 1];

      turn += Math.sign(cx * dy - cy * dx);
    }
    expect(turn).toBe(-4);
    expect(walls(g, 1, out)).toBe(0);
  });

  it("clear empties it", () => {
    var g = grid(4),
      out = new Int16Array(50);

    lay(g, 0, 0, 4, 4, 1, 5);
    clear(g);
    expect(rects(g, out)).toBe(0);
  });

  it("with ring, two grids alike along an edge split it alike", function () {
    var a = grid(8),
      b = grid(8),
      out = new Int16Array(5 * 64);

    // a road across, and the same with a branch off it inside
    lay(a, 0, 2, 8, 6, 0, 1);
    lay(b, 0, 2, 8, 6, 0, 1);
    lay(b, 3, 0, 5, 8, 0, 1);

    function ends(g) {
      var n = rects(g, out, true),
        at = [];

      for (var i = 0; i < n; i++)
        if (out[i * 5] === 0) at.push(out[i * 5 + 1], out[i * 5 + 3]);
      return at.sort();
    }
    expect(ends(a)).toEqual([2, 6]);
    expect(ends(b)).toEqual(ends(a));
    // every cell laid still covered once
    var n = rects(b, out, true),
      area = 0;

    for (var i = 0; i < n; i++)
      area += (out[i * 5 + 2] - out[i * 5]) * (out[i * 5 + 3] - out[i * 5 + 1]);
    expect(area).toBe(8 * 4 + 2 * 4);
  });
});
