import { describe, expect, it } from "vitest";
import Random from "shared/random";
import { clamp, mod, smooth, smoothstep } from "./index.js";

describe("clamp", function () {
  it("keeps v between lo and hi, both of them allowed", function () {
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(0, 0, 10)).toBe(0);
    expect(clamp(4.5, 0, 10)).toBe(4.5);
    expect(clamp(10, 0, 10)).toBe(10);
    expect(clamp(11, 0, 10)).toBe(10);
    expect(clamp(-7, -5, -2)).toBe(-5);
    expect(clamp(Infinity, 0, 1)).toBe(1);
    expect(clamp(-Infinity, 0, 1)).toBe(0);
  });

  it("gives back what is between untouched: -0, not a number", function () {
    expect(clamp(-0, 0, 1)).toBe(-0);
    expect(clamp(NaN, 0, 1)).toBeNaN();
  });
});

describe("mod", function () {
  it("is never below 0, whichever side of 0 v is", function () {
    expect(mod(370, 360)).toBe(10);
    expect(mod(-90, 360)).toBe(270);
    expect(mod(360, 360)).toBe(0);
    expect(mod(-360, 360)).toBe(0);
    expect(mod(-0.25, 1)).toBe(0.75);
    expect(mod(7.5, 2)).toBe(1.5);
  });

  it("is under n for a v just below 0", function () {
    expect(mod(-1e-20, 24)).toBe(0);
  });

  it("counts round for whole numbers", function () {
    for (var v = -50; v <= 50; v++) {
      expect(mod(v, 7)).toBe((v + 70) % 7);
    }
  });
});

describe("smooth", function () {
  it("is 0 to 0, 1 from 1 on, a half in the middle", function () {
    expect(smooth(-2)).toBe(0);
    expect(smooth(0)).toBe(0);
    expect(smooth(0.5)).toBe(0.5);
    expect(smooth(1)).toBe(1);
    expect(smooth(3)).toBe(1);
    expect(smooth(NaN)).toBeNaN();
  });

  it("goes up all the way, level at both ends", function () {
    for (var i = 1; i <= 1000; i++)
      expect(smooth(i / 1000)).toBeGreaterThan(smooth((i - 1) / 1000));
    expect(smooth(0.001)).toBeLessThan(0.00001);
    expect(1 - smooth(0.999)).toBeLessThan(0.00001);
  });
});

describe("smoothstep", function () {
  it("is 0 at a, 1 at b, up or down", function () {
    expect(smoothstep(2, 6, 1)).toBe(0);
    expect(smoothstep(2, 6, 4)).toBe(0.5);
    expect(smoothstep(2, 6, 9)).toBe(1);
    expect(smoothstep(1700, 0, 1800)).toBe(0);
    expect(smoothstep(1700, 0, 850)).toBe(0.5);
    expect(smoothstep(1700, 0, -1)).toBe(1);
    expect(smoothstep(1, 1, 1)).toBeNaN();
  });
});

// every bit of what each gives, over the same made-up numbers: the world
// stands on them
describe("the bits", function () {
  function print(fn) {
    var random = Random(11),
      one = new Float64Array(1),
      word = new Uint32Array(one.buffer),
      h = 2166136261;

    for (var i = 0; i < 20000; i++) {
      one[0] = fn(random);
      h = Math.imul(h ^ word[0], 16777619);
      h = Math.imul(h ^ word[1], 16777619);
    }

    return (h >>> 0).toString(16);
  }

  it("stay the same", function () {
    expect(print((r) => clamp(r.range(-2, 3), 0.1, 0.9))).toBe("30206c57");
    expect(print((r) => mod(r.range(-900, 900), r.range(1, 99)))).toBe(
      "8e8f81b3",
    );
    expect(print((r) => smooth(r.range(-0.5, 1.5)))).toBe("a1f17618");
    expect(
      print((r) => smoothstep(r.range(-9, 9), r.range(-9, 9), r.range(-9, 9))),
    ).toBe("38b43243");
  });
});
// a trial of the deploy paths
