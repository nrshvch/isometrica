import { describe, expect, it } from "vitest";
import Hash from "./index.js";

describe("Hash", function () {
  it("gives the same digest for the same pieces", function () {
    var a = Hash().u32(1).f64(0.5).str("draw").digest(),
      b = Hash().u32(1).f64(0.5).str("draw").digest();

    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
  });

  it("keeps the digests it always gave (perf baselines depend on them)", function () {
    expect(Hash().digest()).toBe("92ca2f0e25945e1c");
    expect(Hash().u32(1).f64(0.5).str("draw").digest()).toBe(
      "ba07dfbe35550a8a",
    );
    expect(
      Hash(7)
        .bytes(new Uint8Array([1, 2, 3, 4, 5]))
        .digest(),
    ).toBe("f6ac2c513e1aa86e");
  });

  it("tells apart pieces in another order, and one bit off", function () {
    var base = Hash().u32(1).u32(2).digest();

    expect(Hash().u32(2).u32(1).digest()).not.toBe(base);
    expect(Hash().u32(1).u32(3).digest()).not.toBe(base);
    expect(Hash().f64(1).digest()).not.toBe(
      Hash()
        .f64(1 + 1e-15)
        .digest(),
    );
    expect(Hash(1).digest()).not.toBe(Hash(2).digest());
  });

  it("frames strings and byte runs by their length", function () {
    expect(Hash().str("ab").str("c").digest()).not.toBe(
      Hash().str("a").str("bc").digest(),
    );
    expect(
      Hash()
        .bytes(new Uint8Array([1, 2]))
        .digest(),
    ).not.toBe(
      Hash()
        .bytes(new Uint8Array([1]))
        .bytes(new Uint8Array([2]))
        .digest(),
    );
  });

  it("hashes the same bytes alike wherever they lie in their buffer", function () {
    var data = new Uint8Array(64);

    for (var i = 0; i < data.length; i++) data[i] = (i * 37) & 255;

    var shifted = new Uint8Array(80);

    shifted.set(data, 3);

    for (var n = 0; n <= 13; n++) {
      expect(
        Hash()
          .bytes(shifted, 3, 3 + n)
          .digest(),
      ).toBe(Hash().bytes(data, 0, n).digest());
    }
    expect(Hash().bytes(shifted.subarray(3, 67)).digest()).toBe(
      Hash().bytes(data).digest(),
    );
  });

  it("reads floats by their bytes, from a view into a larger buffer", function () {
    var floats = new Float32Array([1, 2, 3, 4, 5, 6]),
      view = floats.subarray(2, 5);

    expect(Hash().bytes(view).digest()).toBe(
      Hash().bytes(floats, 8, 20).digest(),
    );
    expect(Hash().bytes(view).count).toBe(4);
  });

  it("starts again on reset", function () {
    var h = Hash(3).u32(9),
      first = h.digest();

    h.reset().u32(9);
    expect(h.digest()).toBe(first);
  });
});
