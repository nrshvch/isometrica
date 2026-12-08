import { describe, expect, it } from "vitest";
import Pixels from "./index.js";

//a picture w by h, every pixel the colour given
function picture(w, h, rgba) {
  var data = new Uint8ClampedArray(w * h * 4);

  for (var i = 0; i < data.length; i += 4) data.set(rgba, i);

  return { width: w, height: h, data: data };
}

function pixelAt(data, w, x, y) {
  var i = (y * w + x) * 4;

  return Array.from(data.subarray(i, i + 4));
}

describe("Pixels.over", function () {
  it("puts an opaque picture over what is there", function () {
    var dst = picture(4, 4, [0, 0, 255, 255]).data;

    Pixels.over(dst, 4, picture(2, 2, [255, 0, 0, 255]), 0, 0, 2, 2, 1, 1);

    expect(pixelAt(dst, 4, 1, 1)).toEqual([255, 0, 0, 255]);
    expect(pixelAt(dst, 4, 2, 2)).toEqual([255, 0, 0, 255]);
    expect(pixelAt(dst, 4, 0, 0)).toEqual([0, 0, 255, 255]);
    expect(pixelAt(dst, 4, 3, 3)).toEqual([0, 0, 255, 255]);
  });

  it("leaves what is there under a transparent pixel", function () {
    var dst = picture(2, 2, [1, 2, 3, 255]).data;

    Pixels.over(dst, 2, picture(2, 2, [255, 255, 255, 0]), 0, 0, 2, 2, 0, 0);

    expect(Array.from(dst)).toEqual(
      Array.from(picture(2, 2, [1, 2, 3, 255]).data),
    );
  });

  it("blends a half-there pixel as a canvas does, source-over", function () {
    var dst = new Uint8ClampedArray([0, 0, 255, 255]);

    Pixels.over(dst, 1, picture(1, 1, [255, 0, 0, 128]), 0, 0, 1, 1, 0, 0);
    expect(Array.from(dst)).toEqual([128, 0, 127, 255]);

    var empty = new Uint8ClampedArray(4);

    Pixels.over(empty, 1, picture(1, 1, [10, 20, 30, 128]), 0, 0, 1, 1, 0, 0);
    expect(Array.from(empty)).toEqual([10, 20, 30, 128]);
  });

  it("leaves out what falls outside, on every side", function () {
    var dst = picture(3, 3, [0, 0, 0, 255]).data,
      src = picture(3, 3, [9, 9, 9, 255]);

    Pixels.over(dst, 3, src, 0, 0, 3, 3, -2, -2);
    Pixels.over(dst, 3, src, 0, 0, 3, 3, 2, 2);

    expect(pixelAt(dst, 3, 0, 0)).toEqual([9, 9, 9, 255]);
    expect(pixelAt(dst, 3, 2, 2)).toEqual([9, 9, 9, 255]);
    expect(pixelAt(dst, 3, 1, 1)).toEqual([0, 0, 0, 255]);
    expect(dst.length).toBe(36);
  });

  it("lands on the nearest whole pixel", function () {
    var dst = picture(3, 1, [0, 0, 0, 255]).data;

    Pixels.over(dst, 3, picture(1, 1, [7, 7, 7, 255]), 0, 0, 1, 1, 0.5, 0);

    expect(pixelAt(dst, 3, 1, 0)).toEqual([7, 7, 7, 255]);
    expect(pixelAt(dst, 3, 0, 0)).toEqual([0, 0, 0, 255]);
  });
});

describe("Pixels.silhouette", function () {
  it("is the shape in one colour", function () {
    var dst = new Uint8ClampedArray([0, 0, 0, 255]);

    Pixels.silhouette(
      dst,
      1,
      picture(1, 1, [9, 9, 9, 255]),
      0,
      0,
      1,
      1,
      0,
      0,
      1,
      2,
      3,
    );

    expect(Array.from(dst)).toEqual([1, 2, 3, 255]);
  });
});

describe("Pixels.lighten", function () {
  it("adds white, as much as asked", function () {
    var dst = new Uint8ClampedArray([100, 100, 100, 255]);

    Pixels.lighten(
      dst,
      1,
      picture(1, 1, [0, 0, 0, 255]),
      0,
      0,
      1,
      1,
      0,
      0,
      0.5,
    );

    expect(Array.from(dst)).toEqual([228, 228, 228, 255]);
  });

  it("adds nothing where the picture is not there", function () {
    var dst = new Uint8ClampedArray([100, 100, 100, 255]);

    Pixels.lighten(dst, 1, picture(1, 1, [0, 0, 0, 0]), 0, 0, 1, 1, 0, 0, 1);

    expect(Array.from(dst)).toEqual([100, 100, 100, 255]);
  });
});

describe("Pixels.halve", function () {
  //a 2 by 2 picture of these four pixels, row by row
  function four(a, b, c, d) {
    return new Uint8ClampedArray([].concat(a, b, c, d));
  }

  function halved(src, how, row) {
    var dst = new Uint8ClampedArray(4).fill(7);

    Pixels.halve(src, 2, 0, 0, 2, 2, dst, 1, 0, 0, how, row || 0);

    return Array.from(dst);
  }

  it("means those there, as painted: there where two of four are", function () {
    var src = four(
      [200, 100, 0, 255],
      [0, 0, 0, 0],
      [200, 100, 0, 255],
      [9, 9, 9, 0],
    );

    expect(halved(src, Pixels.MEAN)).toEqual([200, 100, 0, 255]);
  });

  it("leaves out a pixel only one of four is there in", function () {
    var src = four(
      [200, 100, 0, 255],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    );

    expect(halved(src, Pixels.MEAN)).toEqual([0, 0, 0, 0]);
    expect(halved(src, Pixels.NORMALS)).toEqual([0, 0, 0, 0]);
    expect(halved(src, Pixels.NEAREST)).toEqual([0, 0, 0, 0]);
  });

  it("weighs each by how much of it is there, see-through as they are", function () {
    var src = four(
      [200, 0, 0, 255],
      [0, 200, 0, 85],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    );

    expect(halved(src, Pixels.MEAN)).toEqual([150, 50, 0, 170]);
  });

  it("means directions as directions, painted as one, black as up", function () {
    //+x and +z (black), all there: halfway between, made a direction again
    var src = four(
      [255, 128, 128, 255],
      [0, 0, 0, 255],
      [255, 128, 128, 255],
      [0, 0, 0, 255],
    );
    var out = halved(src, Pixels.NORMALS),
      x = out[0] / 127.5 - 1,
      z = out[2] / 127.5 - 1;

    expect(out[3]).toBe(255);
    expect(x).toBeCloseTo(Math.SQRT1_2, 1);
    expect(z).toBeCloseTo(Math.SQRT1_2, 1);
    expect(Math.hypot(x, out[1] / 127.5 - 1, z)).toBeCloseTo(1, 1);
  });

  it("keeps up black, as the renderer reads it", function () {
    var src = four([0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 0], [0, 0, 0, 0]);

    expect(halved(src, Pixels.NORMALS)).toEqual([0, 0, 0, 255]);
  });

  it("picks the nearest, never a mean", function () {
    var src = four(
      [10, 1, 2, 255],
      [30, 3, 4, 255],
      [29, 5, 6, 255],
      [90, 7, 8, 0],
    );

    //the highest there
    expect(halved(src, Pixels.NEAREST, 0)).toEqual([30, 3, 4, 255]);
    //a row down counting for more than one of red
    expect(halved(src, Pixels.NEAREST, 2)).toEqual([29, 5, 6, 255]);
  });

  it("halves a part of a picture into a part of another, odd sizes too", function () {
    //3 by 3 of white from 1, 1 of a 4 by 4; the pixels past it not there
    var src = new Uint8ClampedArray(4 * 4 * 4).fill(255),
      dst = new Uint8ClampedArray(3 * 3 * 4);

    Pixels.halve(src, 4, 1, 1, 3, 3, dst, 3, 1, 1, Pixels.MEAN, 0);

    expect(Array.from(dst.subarray(16, 20))).toEqual([255, 255, 255, 255]);
    expect(Array.from(dst.subarray(20, 24))).toEqual([255, 255, 255, 255]);
    expect(Array.from(dst.subarray(28, 32))).toEqual([255, 255, 255, 255]);
    expect(Array.from(dst.subarray(32, 36))).toEqual([0, 0, 0, 0]);
    expect(Array.from(dst.subarray(0, 4))).toEqual([0, 0, 0, 0]);
  });
});
