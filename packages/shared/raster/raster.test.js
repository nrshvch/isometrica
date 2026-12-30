import { describe, expect, it } from "vitest";
import { filter, pack, unfilter, unpack } from "shared/raster";

function noise(n) {
  var out = new Uint8Array(n),
    s = 7;

  for (var i = 0; i < n; i++) out[i] = s = (s * 73 + 41) % 251;

  return out;
}

describe("raster", () => {
  it("gives back what it was given, noise and all", async () => {
    for (var [w, h, c] of [
      [1, 1, 1],
      [7, 5, 3],
      [64, 33, 4],
    ]) {
      var data = noise(w * h * c);

      for (var s = 0; s <= c; s++) {
        expect(unfilter(filter(data, w, c, s), w, c, s)).toEqual(data);
        expect(await unpack(await pack(data, w, c, s), w, c, s)).toEqual(data);
      }
    }
  });

  it("makes a slope all but nothing", async () => {
    var data = new Uint8Array(128 * 128);

    for (var k = 0; k < data.length; k++) data[k] = (k % 128) + (k >> 8);
    expect((await pack(data, 128, 1, 1)).length).toBeLessThan(400);
  });

  it("fails on what is no raster", async () => {
    await expect(unpack(new Uint8Array([9, 9, 9]), 1, 1, 1)).rejects.toThrow();
  });
});
