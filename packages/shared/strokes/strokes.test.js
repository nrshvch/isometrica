import { describe, expect, it } from "vitest";
import { strokes, stroke, reset, dashed, MITRE, STYLE } from "./index.js";

var WHITE = Object.assign({}, STYLE, { width: 2 });

function at(w, v) {
  return {
    p: Array.from(w.positions.subarray(v * 3, v * 3 + 3)),
    a: Array.from(w.across.subarray(v * 3, v * 3 + 3)),
    along: w.params[v * 4],
  };
}

function close(a, b) {
  expect(a.length).toBe(b.length);
  for (var i = 0; i < a.length; i++) expect(a[i]).toBeCloseTo(b[i], 5);
}

describe("strokes", () => {
  it("a straight line: two vertices a point, across square to it", () => {
    var w = strokes(8),
      n = stroke(w, [0, 0, 0, 4, 0, 0], 2, false, null, WHITE);

    expect(n).toBe(4);
    expect(w.i).toBe(6);
    // along +x on flat ground: across is z, one side each
    close(at(w, 0).a, [0, 0, 1]);
    close(at(w, 1).a, [0, 0, -1]);
    close(at(w, 2).p, [4, 0, 0]);
    expect(at(w, 2).along).toBe(4);
    expect(w.params[1]).toBe(2);
    expect(Array.from(w.indices.subarray(0, 6))).toEqual([0, 1, 2, 1, 3, 2]);
  });

  it("a right angle is mitred: across the bisector, root two long", () => {
    var w = strokes(8);

    stroke(w, [0, 0, 0, 1, 0, 0, 1, 0, 1], 3, false, null, WHITE);

    var a = at(w, 2).a;

    expect(Math.hypot(a[0], a[1], a[2])).toBeCloseTo(Math.SQRT2, 5);
    expect(Math.abs(a[0])).toBeCloseTo(1, 5);
    expect(Math.abs(a[2])).toBeCloseTo(1, 5);
  });

  it("a closed ring: a point more than it has, the end on the start", () => {
    var w = strokes(8),
      n = stroke(w, [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1], 4, true, null, WHITE);

    expect(n).toBe(10);
    expect(w.i).toBe(24);
    close(at(w, 8).p, at(w, 0).p);
    close(at(w, 8).a, at(w, 0).a);
    expect(at(w, 8).along).toBeCloseTo(4, 5);
    // every corner mitred alike
    for (var v = 0; v < 10; v += 2)
      expect(Math.hypot.apply(null, at(w, v).a)).toBeCloseTo(Math.SQRT2, 5);
  });

  it("a sharp bend's mitre is capped", () => {
    var w = strokes(8);

    stroke(w, [0, 0, 0, 10, 0, 0, 0, 0, 0.1], 3, false, null, WHITE);
    expect(Math.hypot.apply(null, at(w, 2).a)).toBeCloseTo(MITRE, 5);
  });

  it("across lies in the surface: square to its normal", () => {
    var w = strokes(8),
      // a slope rising along z: its normal leans back
      n = [0, Math.SQRT1_2, -Math.SQRT1_2];

    stroke(w, [0, 0, 0, 4, 0, 0], 2, false, n.concat(n), WHITE);

    var a = at(w, 0).a;

    expect(a[0] * n[0] + a[1] * n[1] + a[2] * n[2]).toBeCloseTo(0, 5);
    expect(Math.abs(a[1])).toBeCloseTo(Math.SQRT1_2, 5);
  });

  it("straight up a wall: the way across of the ground before it", () => {
    var w = strokes(8);

    stroke(w, [0, 0, 0, 1, 0, 0, 1, 3, 0, 2, 3, 0], 4, false, null, WHITE);
    for (var v = 0; v < 8; v += 2) {
      close(at(w, v).a, [0, 0, 1]);
      expect(Number.isFinite(at(w, v).along)).toBe(true);
    }
    expect(at(w, 6).along).toBeCloseTo(5, 5);
  });

  it("the surface's normal goes with both vertices of a point; up with none", () => {
    var w = strokes(8),
      n = [0, Math.SQRT1_2, Math.SQRT1_2];

    stroke(w, [0, 0, 0, 4, 0, 0], 2, false, n.concat([1, 0, 0]), WHITE);
    close(w.normals.subarray(0, 3), n);
    close(w.normals.subarray(3, 6), n);
    close(w.normals.subarray(6, 9), [1, 0, 0]);
    // kept as the batch grows
    for (var k = 0; k < 20; k++)
      stroke(w, [0, 0, k, 4, 0, k], 2, false, null, WHITE);
    close(w.normals.subarray(0, 3), n);
    close(w.normals.subarray(w.v * 3 - 3, w.v * 3), [0, 1, 0]);
  });

  it("along is the way gone, in space", () => {
    var w = strokes(8);

    stroke(w, [0, 0, 0, 3, 4, 0, 3, 4, 2], 3, false, null, WHITE);
    expect(at(w, 2).along).toBeCloseTo(5, 5);
    expect(at(w, 4).along).toBeCloseTo(7, 5);
  });

  it("many lines in one batch, it grows, reset empties it", () => {
    var w = strokes(8),
      style = Object.assign({}, STYLE, {
        r: 10,
        g: 20,
        b: 30,
        a: 40,
        on: 1,
        period: 2,
      });

    for (var i = 0; i < 100; i++)
      stroke(w, [i, 0, 0, i, 0, 1], 2, false, null, style);
    expect(w.v).toBe(400);
    expect(w.i).toBe(600);
    expect(Array.from(w.colors.subarray(399 * 4, 400 * 4))).toEqual([
      10, 20, 30, 40,
    ]);
    expect(Array.from(w.params.subarray(399 * 4 + 2, 400 * 4))).toEqual([1, 2]);
    expect(w.indices[599]).toBe(398);
    reset(w);
    expect(w.v + w.i).toBe(0);
    expect(stroke(w, [0, 0, 0], 1, false, null, style)).toBe(0);
  });

  it("a dash: on for the first of every period; none is solid", () => {
    expect(dashed(0, 4, 8)).toBe(1);
    expect(dashed(3.9, 4, 8)).toBe(1);
    expect(dashed(4.1, 4, 8)).toBe(0);
    expect(dashed(8.5, 4, 8)).toBe(1);
    expect(dashed(123, 0, 0)).toBe(1);
  });
});
