import { describe, expect, it } from "vitest";
import Random from "../random/index.js";
import { Rows } from "./index.js";

function all(r) {
  return r.list().map(function (key) {
    var out = [],
      n = r.read(key, out);

    return [key, ...out.slice(0, n * r.width)];
  });
}

describe("Rows", function () {
  it("keeps a key's rows, gives them back, lets them go", function () {
    var r = Rows(Int16Array, 2),
      out = [];

    expect(r.read(7, out)).toBe(0);
    r.set(7, [1, 2]);
    r.set(4294967295, [3, 4, 5, -6]);
    expect(r.read(7, out)).toBe(1);
    expect(out).toEqual([1, 2]);
    expect(r.read(4294967295, out)).toBe(2);
    expect(out).toEqual([3, 4, 5, -6]);
    expect([r.size, r.keys]).toEqual([3, 2]);
    r.set(7, null);
    expect(r.count(7)).toBe(0);
    expect([r.size, r.keys]).toEqual([2, 1]);
    r.set(4294967295, []);
    expect([r.size, r.keys]).toEqual([0, 0]);
    expect(r.digest()).toBe(Rows(Int16Array, 2).digest());
  });

  it("is a Map of arrays, whatever is done to it, and one over another too", function () {
    var random = Random(3),
      base = Rows(Int16Array, 3),
      over = null,
      plain = new Map(),
      under = null;

    for (var i = 0; i < 6000; i++) {
      var r = over || base,
        key = random.int(0, 80) * 65537,
        n = random.int(0, 4),
        row = Array.from({ length: n * 3 }, () => random.int(-900, 900));

      r.set(key, n === 0 && i & 1 ? null : row);
      if (n === 0) plain.delete(key);
      else plain.set(key, row);
      if (i === 3000) {
        under = JSON.stringify(all(base));
        over = Rows(Int16Array, 3, base);
      }
    }

    var want = Array.from(plain, ([k, v]) => [k, ...v]).sort(
      (a, b) => a[0] - b[0],
    );

    expect(all(over)).toEqual(want);
    expect(over.keys).toBe(plain.size);
    expect(over.size).toBe(want.reduce((s, w) => s + (w.length - 1) / 3, 0));
    // and what is under is as it was
    expect(JSON.stringify(all(base))).toBe(under);
  });

  it("has one digest for the same rows, whatever came first", function () {
    var random = Random(5),
      rows = Array.from({ length: 200 }, (_, i) => [
        i * 97,
        [random.int(-9, 9), random.int(-9, 9)],
      ]),
      a = Rows(Int8Array, 2),
      b = Rows(Int8Array, 2),
      c;

    rows.forEach((r) => a.set(r[0], r[1]));
    c = Rows(Int8Array, 2, a);
    random.shuffle(rows);
    rows.forEach((r) => {
      b.set(r[0], [1, 1]);
      b.set(r[0] + 1, [2, 2]);
    });
    rows.forEach((r) => {
      b.set(r[0], r[1]);
      b.set(r[0] + 1, null);
    });
    expect(b.digest()).toBe(a.digest());
    expect(c.digest()).toBe(a.digest());
    c.set(97, [100, 1]);
    expect(c.digest()).not.toBe(a.digest());
    c.set(97, rows.find((r) => r[0] === 97)[1]);
    expect(c.digest()).toBe(a.digest());
    // one number anywhere, or two that change places
    b.set(97, [b.count(97), 99]);
    expect(b.digest()).not.toBe(a.digest());
  });

  it("keeps the room of what is let go", function () {
    var r = Rows(Int16Array, 1);

    for (var i = 0; i < 1e5; i++) {
      r.set(1, [i & 1023, 2]);
      r.set(1, null);
    }
    expect(r.size).toBe(0);
    expect(() => r.set(1, new Int16Array(5000))).toThrow(RangeError);
  });
});
