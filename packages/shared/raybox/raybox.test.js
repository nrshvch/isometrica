import { describe, expect, it } from "vitest";
import { cast, meet } from "./index.js";

var BOXES = Float64Array.from([
  // a unit box at the origin, one behind it along x, one above
  0, 0, 0, 1, 1, 1, 3, 0, 0, 4, 1, 1, 0, 0, 5, 1, 1, 6,
]);

describe("raybox", function () {
  it("meets the nearest box first, and says how far and on which face", function () {
    var out = [0, 0];

    expect(cast([-2, 0.5, 0.5, 1, 0, 0], BOXES, 3, out)).toBe(0);
    expect(out[0]).toBeCloseTo(2, 12);
    expect(out[1]).toBe(0);
    // from the other side: the far box first
    expect(cast([9, 0.5, 0.5, -1, 0, 0], BOXES, 3, out)).toBe(1);
    expect(out[0]).toBeCloseTo(5, 12);
    // from above: the box above, on its z face
    expect(cast([0.5, 0.5, 9, 0, 0, -1], BOXES, 3, out)).toBe(2);
    expect(out[0]).toBeCloseTo(3, 12);
    expect(out[1]).toBe(2);
  });

  it("how far is in lengths of the ray's direction", function () {
    var out = [0, 0];

    cast([-2, 0.5, 0.5, 4, 0, 0], BOXES, 3, out);
    expect(out[0]).toBeCloseTo(0.5, 12);
  });

  it("misses: beside, behind the ray's start, parallel outside a slab", function () {
    expect(cast([-2, 1.5, 0.5, 1, 0, 0], BOXES, 3)).toBe(-1);
    expect(cast([5, 0.5, 0.5, 1, 0, 0], BOXES, 3)).toBe(-1);
    expect(cast([-2, 0.5, 2, 1, 0, 0], BOXES, 3)).toBe(-1);
    expect(meet([-2, 0.5, 2, 1, 0, 0], BOXES, 0)).toBe(-1);
  });

  it("a slanted ray meets a box where it enters it", function () {
    var out = [0, 0],
      ray = [-0.5, -0.5, 3, 1, 1, -2];

    expect(cast(ray, BOXES, 3, out)).toBe(0);
    // enters through the top (z = 1) at t = 1, over (0.5, 0.5)
    expect(out[0]).toBeCloseTo(1, 12);
    expect(out[1]).toBe(2);
  });

  it("a ray starting inside a box meets it at once", function () {
    var out = [9, 9];

    expect(cast([0.5, 0.5, 0.5, 1, 0, 0], BOXES, 3, out)).toBe(0);
    expect(out[0]).toBe(0);
  });

  it("only what is nearer than `within` counts; out is left when nothing is met", function () {
    var out = [7, 7];

    expect(cast([-2, 0.5, 0.5, 1, 0, 0], BOXES, 3, out, 1.5)).toBe(-1);
    expect(out).toEqual([7, 7]);
    expect(cast([-2, 0.5, 0.5, 1, 0, 0], BOXES, 3, out, 2.5)).toBe(0);
  });

  it("a box cut by planes is only what lies under them: a roof's slopes", function () {
    // a gable over x 0..2, its ridge along y at x = 1, z 0..1: under
    // x + z <= 2 and -x + z <= 0
    var roof = Float64Array.from([0, 0, 0, 2, 1, 1]),
      planes = Float64Array.from([1, 0, 1, 2, -1, 0, 1, 0]),
      first = Int32Array.from([0, 2]),
      out = [0, 0];

    // level at half its height: into the slope at x = 0.5, not the box's
    // wall at 0
    expect(
      cast([-2, 0.5, 0.5, 1, 0, 0], roof, 1, out, undefined, planes, first),
    ).toBe(0);
    expect(out[0]).toBeCloseTo(2.5, 12);
    expect(out[1]).toBe(3);
    // from the other side the same
    cast([4, 0.5, 0.5, -1, 0, 0], roof, 1, out, undefined, planes, first);
    expect(out[0]).toBeCloseTo(2.5, 12);
    // over the eaves beside the ridge, inside the box and outside the
    // roof: straight down it lands on the slope, level it misses
    cast([0.25, 0.5, 5, 0, 0, -1], roof, 1, out, undefined, planes, first);
    expect(out[0]).toBeCloseTo(4.75, 12);
    expect(
      cast([0.25, -3, 0.9, 0, 1, 0], roof, 1, out, undefined, planes, first),
    ).toBe(-1);
    // uncut, the box is in the way
    expect(cast([0.25, -3, 0.9, 0, 1, 0], roof, 1, out)).toBe(0);
    // along the ridge, under it
    expect(
      cast([1, -3, 0.9, 0, 1, 0], roof, 1, out, undefined, planes, first),
    ).toBe(0);
    expect(out[0]).toBeCloseTo(3, 12);
    expect(out[1]).toBe(1);
  });

  it("only its own planes cut a box", function () {
    var two = Float64Array.from([0, 0, 0, 2, 1, 1, 0, 3, 0, 2, 4, 1]),
      planes = Float64Array.from([1, 0, 1, 2, -1, 0, 1, 0]),
      first = Int32Array.from([0, 0, 2]);

    // the first uncut, the second a gable
    expect(
      cast([0.25, 0.5, 5, 0, 0, -1], two, 2, null, undefined, planes, first),
    ).toBe(0);
    expect(
      meet([0.25, 0.5, 5, 0, 0, -1], two, 0, null, planes, 0, 0),
    ).toBeCloseTo(4, 12);
    expect(
      meet([0.25, 3.5, 5, 0, 0, -1], two, 1, null, planes, 0, 2),
    ).toBeCloseTo(4.75, 12);
  });

  it("takes only the first n boxes", function () {
    expect(cast([9, 0.5, 0.5, -1, 0, 0], BOXES, 1)).toBe(0);
    expect(cast([0.5, 0.5, 9, 0, 0, -1], BOXES, 2)).toBe(0);
  });
});
