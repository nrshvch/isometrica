import { describe, expect, it } from "vitest";
import Puffs, { ALONG, DUST, KINDS, UP } from "./puffs";
import Wind from "./wind";

function at(p, i, now) {
  return p.at(i, now, new Float64Array(6));
}

describe("puffs (2D's client/smoke, its dust)", function () {
  it("2D's dust: how long, how fast up, how thick, how big", function () {
    var k = KINDS[DUST];

    expect([k.ttl, k.rise, k.peak, k.thick]).toEqual([3600, 2.5, 0.1, 0.9]);
    expect([k.sizes[0], k.sizes[5]]).toEqual([5, 15]);
  });

  it("comes out where it is let out, thickens, thins to nothing, and is gone", function () {
    var p = new Puffs();

    p.out(DUST, 10, 20, 1, 5000);
    expect(Array.from(at(p, 0, 5000).slice(0, 5))).toEqual([
      10,
      20,
      1,
      5 / 32,
      0,
    ]);
    expect(at(p, 0, 5360)[4]).toBeCloseTo(0.9, 6);
    expect(at(p, 0, 6800)[4]).toBeLessThan(0.9);
    expect(at(p, 0, 8600)[4]).toBeCloseTo(0, 6);
    expect(at(p, 0, 8600)[3]).toBeCloseTo(15 / 32, 6);
    expect(p.pass(8599)).toBe(1);
    expect(p.pass(8600)).toBe(0);
  });

  it("rises and goes with the wind as 2D's did a frame at a time", function () {
    var p = new Puffs(),
      k = KINDS[DUST],
      w = [0, 0],
      x = 0,
      z = 0;

    p.out(DUST, 0, 0, 0, 1000);
    // the same by small steps: the wind the more the longer it has been
    // out, the rise the less as it cools and the harder it blows
    for (var t = 0; t < 1800; t++) {
      var u = t / k.ttl;

      w = Wind(Math.floor((1000 + t) / 100) * 100, w);
      x += (w[0] * (0.3 + u)) / 1000;
      z += (k.rise * (1 - k.cools * u) * (1 - 0.55 * Wind.strength(w))) / 1000;
    }

    var o = at(p, 0, 2800);

    expect(o[0]).toBeCloseTo(x / ALONG, 2);
    expect(o[2]).toBeCloseTo(z / UP, 2);
    expect(o[2]).toBeGreaterThan(0);
  });

  it("one thrown goes its way, slowing to nothing", function () {
    var p = new Puffs();

    p.out(DUST, 0, 0, 0, 0, 0, 0);
    p.out(DUST, 0, 0, 0, 0, 90, 0);

    var gone = [900, 1800, 3600].map(function (t) {
      return at(p, 1, t)[0] - at(p, 0, t)[0];
    });

    expect(gone[0]).toBeGreaterThan(gone[1] - gone[0]);
    expect(gone[1] - gone[0]).toBeGreaterThan(gone[2] - gone[1]);
    // 90 a second cubed away over 3.6 s: a third of what it would go
    expect(gone[2]).toBeCloseTo((90 * 3.6) / 3 / ALONG, 4);
  });
});
