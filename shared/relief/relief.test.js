import { describe, expect, it } from "vitest";
import { Relief } from "./index.js";

//corner heights of a w x h grid from f(x, y)
function points(w, h, f) {
  var out = new Float32Array((w + 1) * (h + 1));

  for (var y = 0; y <= h; y++)
    for (var x = 0; x <= w; x++) out[y * (w + 1) + x] = f(x, y);

  return out;
}

describe("Relief", function () {
  it("measures a tile's spread, middle and fall", function () {
    var r = Relief(4, 3);

    r.measure(points(4, 3, (x, y) => 2 * x + y));

    expect(r.spread[0]).toBe(3);
    expect(r.mid[0]).toBe(1.5);
    expect(r.gx[5]).toBe(2);
    expect(r.gy[5]).toBe(1);
  });

  it("means a field over a window, cut at the edges", function () {
    var r = Relief(3, 3),
      field = new Float32Array([1, 2, 3, 4, 5, 6, 7, 8, 9]),
      out = new Float32Array(9);

    r.mean(field, 1, out);

    expect(out[4]).toBe(5);
    expect(out[0]).toBe(3);
    expect(out[8]).toBe(7);
    r.mean(field, 0, out);
    expect(Array.from(out)).toEqual(Array.from(field));
  });

  it("finds a top above the ground round it and a hollow below", function () {
    var w = 21,
      r = Relief(w, w),
      out = new Float32Array(w * w);

    r.measure(points(w, w, (x, y) => -Math.abs(x - 10.5) - Math.abs(y - 10.5)));
    r.position(5, out);
    expect(out[10 * w + 10]).toBeGreaterThan(2);

    r.measure(points(w, w, (x) => Math.abs(x - 10.5)));
    r.position(5, out);
    expect(out[10 * w + 10]).toBeLessThan(-1);
  });

  it("finds benches on a terraced hillside, none on the plain", function () {
    var w = 30,
      r = Relief(w, w),
      out = new Uint8Array(w * w);

    //steps of 3 a tile, every fifth tile a flat bench
    r.measure(
      points(w, w, function (x) {
        var k = Math.floor(x / 5);

        return k * 12 + Math.min(4, x % 5) * 3;
      }),
    );
    r.benches(1, 2, 3, 0.3, out);
    expect(out[10 * w + 4]).toBe(1);
    expect(out[10 * w + 2]).toBe(0);

    r.measure(points(w, w, () => 4));
    r.benches(1, 2, 3, 0.3, out);
    expect(out.every((v) => v === 0)).toBe(true);
  });
});
