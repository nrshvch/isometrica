import { describe, it, expect } from "vitest";
import {
  GRID_COLOUR,
  GRID_COVER,
  GRID_NIGHT,
  GRID_FAR,
  GRID_NEAR,
  GRID_PX,
  coverage,
  ink,
  pixels,
  shown,
  wash,
  wide,
} from "./grid";

// the 3D view's caps at a canvas h pixels high: the eye 10 to 120 tiles
// off, a 40 degree lens (view3d.js)
function caps(h) {
  var k = h / (2 * Math.tan((20 * Math.PI) / 180));

  return { scaleMax: k / 10, scaleMin: k / 120 };
}

describe("the grid's line", function () {
  it("is 3 pixels wide at the nearest zoom, whatever the canvas", function () {
    expect(GRID_PX).toBe(3);
    [400, 600, 1080, 1440].forEach(function (h) {
      var c = caps(h);

      expect(pixels(c.scaleMax, c.scaleMax)).toBeCloseTo(3, 9);
    });
  });

  it("scales with the ground: half as wide at half the zoom, never kept at 3", function () {
    var c = caps(600);

    expect(pixels(c.scaleMax, c.scaleMax / 2)).toBeCloseTo(1.5, 9);
    expect(pixels(c.scaleMax, c.scaleMax / 4)).toBeCloseTo(0.75, 9);
    // one width in the world at every zoom
    expect(pixels(c.scaleMax, 20) / 20).toBeCloseTo(wide(c.scaleMax), 12);
  });

  it("is half see-through", function () {
    expect(GRID_COVER).toBe(0.5);
  });

  it("covers of a pixel what the line covers of it, never a whole pixel for a thinner line", function () {
    // a line 3 px wide: the pixel on it wholly, the one at its edge half
    expect(coverage(0, 3, 1)).toBe(1);
    expect(coverage(1.5, 3, 1)).toBeCloseTo(0.5, 9);
    expect(coverage(2.5, 3, 1)).toBe(0);
    // a line a quarter of a pixel wide: a quarter of the pixel on it
    expect(coverage(0, 0.25, 1)).toBeCloseTo(0.25, 9);
    // all the pixels across a line add up to its width: nothing thickens
    [3, 1.5, 0.6, 0.2].forEach(function (w) {
      [0, 0.2, 0.5].forEach(function (phase) {
        var sum = 0;

        for (var px = -6; px <= 6; px++) sum += coverage(px + phase, w, 1);
        expect(sum).toBeCloseTo(w, 9);
      });
    });
  });

  it("fades out as the tiles get small, gone under GRID_FAR pixels a tile", function () {
    expect(shown(GRID_NEAR)).toBe(1);
    expect(shown(40)).toBe(1);
    expect(shown(GRID_FAR)).toBe(0);
    expect(shown(2)).toBe(0);
    expect(shown(6)).toBeGreaterThan(0);
    expect(shown(6)).toBeLessThan(1);
    for (var s = 3; s < 12; s += 0.5)
      expect(shown(s + 0.5)).toBeGreaterThanOrEqual(shown(s));
  });

  it("never runs together into a wash: the ground darkens on the whole by under 6 % at any zoom", function () {
    [400, 600, 1080, 1440].forEach(function (h) {
      var c = caps(h);

      for (var s = c.scaleMin; s <= c.scaleMax; s *= 1.1)
        expect(wash(c.scaleMax, s)).toBeLessThan(0.06);
      // and by no more far off than near
      expect(wash(c.scaleMax, c.scaleMin)).toBeLessThanOrEqual(
        wash(c.scaleMax, c.scaleMax),
      );
    });
  });

  it("is blackish by day and pale by night, where the ground is dark", function () {
    expect(ink(0, [])).toEqual(GRID_COLOUR);
    expect(ink(1, [])).toEqual(GRID_NIGHT);
    // night's lit grass is under a fifth of white: the line stands off it
    expect(
      GRID_COVER * (Math.min.apply(null, GRID_NIGHT) - 0.2),
    ).toBeGreaterThan(0.05);
    expect(ink(0.5, [])[0]).toBeCloseTo(
      (GRID_COLOUR[0] + GRID_NIGHT[0]) / 2,
      6,
    );
  });
});
