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
