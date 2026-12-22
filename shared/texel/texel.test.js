import { describe, expect, it } from "vitest";
import {
  palette,
  tile,
  rect,
  fill,
  speckle,
  courses,
  atlas,
  average,
  planarUV,
  shelves,
} from "./index.js";

var PAL = palette(
  [
    [0, 0, 0],
    [100, 50, 25],
    [200, 100, 50],
    [255, 220, 120],
  ],
  [3, [2, 40]],
);

describe("palette", function () {
  it("keeps colours and which glow", function () {
    expect(Array.from(PAL.rgb.subarray(3, 6))).toEqual([100, 50, 25]);
    expect(Array.from(PAL.glow)).toEqual([0, 0, 40, 255]);
    expect(PAL.n).toBe(4);
  });
  it("refuses more than 256", function () {
    expect(function () {
      palette(new Array(257).fill([0, 0, 0]));
    }).toThrow();
  });
});

describe("painting", function () {
  it("rect clips to the tile", function () {
    var t = tile(4);

    rect(t, 4, -2, 1, 2, 9, 2);
    expect(Array.from(t)).toEqual([
      0, 0, 0, 0, 2, 2, 0, 0, 2, 2, 0, 0, 2, 2, 0, 0,
    ]);
    fill(t, 4, 1);
    expect(t.every((c) => c === 1)).toBe(true);
  });

  it("speckle picks from the ramp only, the same for a seed, keeps a colour", function () {
    var a = tile(16),
      b = tile(16);

    rect(a, 16, 0, 0, 4, 4, 3);
    rect(b, 16, 0, 0, 4, 4, 3);
    speckle(a, 16, [0, 1, 2], 7, 1, 3);
    speckle(b, 16, [0, 1, 2], 7, 1, 3);
    expect(a).toEqual(b);
    expect(a[0]).toBe(3);
    var seen = new Set(a);

    expect(seen.has(0) && seen.has(1) && seen.has(2)).toBe(true);
    var c = tile(16);

    speckle(c, 16, [0, 1, 2], 7, 0);
    expect(c.every((k) => k === 1)).toBe(true);
  });

  it("courses put joints on unit edges and repeat without a seam", function () {
    var t = tile(16);

    courses(t, 16, { h: 4, w: 8, offset: 4, joint: 0, ramp: [1, 2], seed: 3 });
    // every 4th row a joint
    for (var x = 0; x < 16; x++) expect(t[3 * 16 + x]).toBe(0);
    // first course: joints at x 0 and 8; second shifted by 4
    expect(t[0]).toBe(0);
    expect(t[8]).toBe(0);
    expect(t[4 * 16 + 4]).toBe(0);
    expect(t[4 * 16 + 12]).toBe(0);
    // a unit is one colour
    expect(t[1]).toBe(t[7]);
    // wraps: the unit crossing the right edge of row 2 has the colour it
    // has at the left
    expect(t[4 * 16 + 15]).toBe(t[4 * 16 + 1]);
  });
});

describe("atlas", function () {
  it("packs cells square, alpha from glow, average per cell", function () {
    var tiles = [tile(4), tile(4), tile(4)];

    fill(tiles[0], 4, 1);
    fill(tiles[1], 4, 3);
    rect(tiles[2], 4, 0, 0, 2, 4, 2);
    var a = atlas(tiles, 4, PAL);

    expect([a.width, a.height, a.cols]).toEqual([8, 8, 2]);
    // cell 1: top right
    var p = (0 * 8 + 4) * 4;

    expect(Array.from(a.data.subarray(p, p + 4))).toEqual([255, 220, 120, 255]);
    expect(a.data[3]).toBe(0);
    expect(average(a, 0)).toEqual([100, 50, 25]);
    expect(average(a, 2)).toEqual([100, 50, 25]);
  });
});

describe("planarUV", function () {
  function uv(n, p, scale) {
    var out = new Float32Array(2);

    planarUV(
      new Float32Array(p),
      new Float32Array(n),
      0,
      1,
      scale || 1,
      out,
      0,
      0,
      0,
    );
    return Array.from(out).map((v) => +v.toFixed(4));
  }

  it("a wall facing +z: u is x, v is y", function () {
    expect(uv([0, 0, 1], [2, 3, 5])).toEqual([2, 3]);
  });
  it("a wall facing -x: u runs along +z (its right), v is y", function () {
    expect(uv([-1, 0, 0], [9, 1.5, 2])).toEqual([2, 1.5]);
  });
  it("a floor: u x, v -z; scale multiplies", function () {
    expect(uv([0, 1, 0], [1, 0, 2], 2)).toEqual([2, -4]);
  });
  it("a slope keeps its density: distance up the slope", function () {
    var s = Math.SQRT1_2,
      a = uv([0, s, s], [0, 0, 0]),
      b = uv([0, s, s], [0, 1, -1]);

    // one step up a 45-degree roof is sqrt(2) along it
    expect(+(b[1] - a[1]).toFixed(4)).toBeCloseTo(Math.SQRT2, 3);
    expect(b[0]).toBe(0);
  });
  it("reads Int8 normals and an origin", function () {
    var out = new Float32Array(2);

    planarUV(
      new Float32Array([3, 4, 0]),
      new Int8Array([0, 0, 127]),
      0,
      1,
      1,
      out,
      1,
      1,
      0,
    );
    expect(Array.from(out)).toEqual([2, 3]);
  });
});

describe("shelves", function () {
  it("packs rectangles of any size, none over another, in the width", function () {
    var n = 40,
      sizes = new Uint16Array(n * 2),
      at = new Uint32Array(n * 2),
      i,
      j;

    for (i = 0; i < n; i++) {
      sizes[i * 2] = 5 + ((i * 37) % 60);
      sizes[i * 2 + 1] = 3 + ((i * 53) % 40);
    }
    var height = shelves(sizes, n, 128, at);

    for (i = 0; i < n; i++) {
      expect(at[i * 2] + sizes[i * 2]).toBeLessThanOrEqual(128);
      expect(at[i * 2 + 1] + sizes[i * 2 + 1]).toBeLessThanOrEqual(height);
      for (j = 0; j < i; j++)
        expect(
          at[i * 2] + sizes[i * 2] <= at[j * 2] ||
            at[j * 2] + sizes[j * 2] <= at[i * 2] ||
            at[i * 2 + 1] + sizes[i * 2 + 1] <= at[j * 2 + 1] ||
            at[j * 2 + 1] + sizes[j * 2 + 1] <= at[i * 2 + 1],
        ).toBe(true);
    }
    // no worse than a third of it empty
    var area = 0;

    for (i = 0; i < n; i++) area += sizes[i * 2] * sizes[i * 2 + 1];
    expect(area / (128 * height)).toBeGreaterThan(0.6);
  });

  it("the same every time; one too wide throws", function () {
    var sizes = Uint16Array.from([4, 4, 4, 4, 8, 2]),
      a = new Uint32Array(6),
      b = new Uint32Array(6);

    expect(shelves(sizes, 3, 8, a)).toBe(shelves(sizes, 3, 8, b));
    expect(Array.from(a)).toEqual(Array.from(b));
    expect(Array.from(a)).toEqual([0, 0, 4, 0, 0, 4]);
    expect(function () {
      shelves(sizes, 3, 6, a);
    }).toThrow();
  });
});
