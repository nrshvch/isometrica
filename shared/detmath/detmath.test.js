import { describe, expect, it } from "vitest";
import D from "./index.js";

function worst(own, math, args) {
  var e = 0;

  args.forEach(function (a) {
    var x = own.apply(null, a),
      y = math.apply(null, a);

    e = Math.max(e, Math.abs(x - y) / Math.max(1, Math.abs(y)));
  });

  return e;
}

var R = [],
  P = [];

for (var i = 0; i < 4000; i++) R.push([(i - 2000) * 0.0613]);
for (i = 1; i < 4000; i++) P.push([i * 0.173]);

//the bits of f over 100k points, folded: pins every number of a sweep
function fold(f) {
  var b = new Float64Array(1),
    u = new Uint32Array(b.buffer),
    h1 = 0,
    h2 = 0;

  for (var i = -50000; i < 50000; i++) {
    b[0] = f(i * 0.0137 + (i % 7) * 1e-9);
    h1 = Math.imul(h1 ^ u[0], 0x9e3779b1) >>> 0;
    h2 = Math.imul(h2 ^ u[1], 0x85ebca6b) >>> 0;
    h1 = (h1 + h2) >>> 0;
  }

  return h1.toString(16) + h2.toString(16);
}

//many at once, against one at a time
function sweep(n) {
  var x = new Float64Array(n);

  for (var i = 0; i < n; i++) x[i] = (i - n / 2) * 1.4513 + (i % 5) * 1e-7;
  x.set([NaN, Infinity, -Infinity, 709.8, -746, -744.9, 0, -0], 0);

  return x;
}

describe("detmath", function () {
  it("is within 1e-13 of Math", function () {
    expect(worst(D.sin, Math.sin, R)).toBeLessThan(1e-13);
    expect(worst(D.cos, Math.cos, R)).toBeLessThan(1e-13);
    expect(
      worst(
        D.exp,
        Math.exp,
        R.map((a) => [a[0] / 2]),
      ),
    ).toBeLessThan(1e-13);
    expect(worst(D.log, Math.log, P)).toBeLessThan(1e-13);
    expect(worst(D.log2, Math.log2, P)).toBeLessThan(1e-13);
    expect(worst(D.atan, Math.atan, R)).toBeLessThan(1e-13);
    expect(
      worst(
        D.atan2,
        Math.atan2,
        R.map((a, k) => [a[0], R[(k * 7) % R.length][0]]),
      ),
    ).toBeLessThan(1e-13);
    expect(worst(D.tanh, Math.tanh, R)).toBeLessThan(1e-13);
    expect(
      worst(
        D.pow,
        Math.pow,
        P.map((a) => [a[0], 1.37]),
      ),
    ).toBeLessThan(1e-13);
    expect(
      worst(
        D.pow,
        Math.pow,
        P.map((a) => [a[0], -3]),
      ),
    ).toBeLessThan(1e-13);
  });

  it("keeps the numbers it always gave (Terragen's world depends on them)", function () {
    expect([
      D.sin(1),
      D.cos(2.5),
      D.exp(-3.7),
      D.log(10),
      D.atan2(1, -2),
      D.pow(3.3, 1.37),
    ]).toEqual([
      0.8414709848078965, -0.8011436155469338, 0.02472352647033939,
      2.3025850929940455, 2.677945044588987, 5.13291529710869,
    ]);
    expect(D.sin(0)).toBe(0);
    expect(D.cos(0)).toBe(1);
    expect(D.exp(0)).toBe(1);
    expect(D.log(1)).toBe(0);
    expect(D.pow(2, 10)).toBe(1024);
    expect(D.hypot(3, 4)).toBe(5);
  });

  it("keeps every number of a sweep (folded)", function () {
    expect(fold((x) => D.exp(x / 20))).toBe("cb08bd006d01bd60");
    expect(fold((x) => D.exp(x * 1.06))).toBe("71059dfe8a7fe87a");
    expect(fold((x) => D.exp(-x * x * 1e-5))).toBe("2eeb62b61c28ca1c");
    expect(fold(D.sin)).toBe("20c7089c7e7fbde4");
    expect(fold(D.cos)).toBe("ce9b353fee5716e");
    expect(fold((x) => D.log(Math.abs(x) * 1e3 + 1e-300))).toBe(
      "37917ffde416ecf9",
    );
  });

  it("gives exp, sin and cos many at once the same to the bit", function () {
    var x = sweep(1000),
      e = new Float64Array(1000),
      s = new Float64Array(1000),
      c = new Float64Array(1000);

    D.expMany(x, e, 1000);
    D.sinCosMany(x, s, c, 1000);
    for (var i = 0; i < 1000; i++) {
      expect(Object.is(e[i], D.exp(x[i]))).toBe(true);
      expect(Object.is(s[i], D.sin(x[i]))).toBe(true);
      expect(Object.is(c[i], D.cos(x[i]))).toBe(true);
    }
  });

  it("handles the edges", function () {
    expect(D.exp(1000)).toBe(Infinity);
    expect(D.exp(-1000)).toBe(0);
    expect(D.log(0)).toBe(-Infinity);
    expect(D.log(-1)).toBeNaN();
    expect(D.sin(Infinity)).toBeNaN();
    expect(D.atan2(0, 0)).toBe(0);
    expect(D.tanh(50)).toBe(1);
  });
});
