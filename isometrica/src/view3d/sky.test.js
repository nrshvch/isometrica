import { describe, expect, it } from "vitest";
import Sky, {
  sun,
  northern,
  weathered,
  lights,
  linear,
  STILL,
  WRAP,
} from "./sky";
import Weather from "../view/weather";
import Wind from "../view/wind";
import { linear as plain } from "./srgb";

describe("sky", function () {
  it("is 2D's sun at ten in the morning", function () {
    var s = sun(STILL, 0);

    // origin/main client/lighting.js sun(10, 0), worked out by hand
    expect(s.ambient).toEqual([0.36, 0.39, 0.46]);
    expect(s.sun[0]).toBeCloseTo(0.75, 6);
    expect(s.sun[1]).toBeCloseTo(0.75 * 0.97, 6);
    expect(s.sun[2]).toBeCloseTo(0.75 * 0.9, 6);
    expect(s.dir[1]).toBeCloseTo(0.9 * Math.sin((Math.PI * 5) / 16.5), 6);
    expect(Math.hypot(s.dir[0], s.dir[1], s.dir[2])).toBeCloseTo(1, 6);
    // from -x, a little from -z (2D: behind what looks to -x and +y... at
    // ten it has come round to -x)
    expect(s.dir[0]).toBeLessThan(-0.6);
    expect(s.dir[2]).toBeLessThan(0);
  });

  it("hands a lit material 2D's own multipliers", function () {
    var s = sun(STILL, 0),
      l = lights(s);

    expect(l.ambient).toEqual([0.36, 0.39, 0.46]);
    expect(l.sun).toEqual(s.sun);
    for (var k = 0; k < 3; k++)
      expect(l.shade[k]).toBeCloseTo(0.3 * s.sun[k], 9);
  });

  it("converts by the true sRGB curve, not a power", function () {
    // IEC 61966-2-1, written out here: the renderer's output undone
    function decode(v) {
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    }

    for (var v of [0, 0.02, 0.04, 0.05, 0.1, 0.2, 0.5, 0.8, 1])
      expect(linear(v)).toBeCloseTo(decode(v), 6);
    // where a power of 2.2 is furthest off: a dark green's blue
    expect(Math.abs(linear(0.06) - Math.pow(0.06, 2.2))).toBeGreaterThan(0.002);
  });

  it("clouds the sky over and takes the sun away in the north", function () {
    var clear = Weather.at(0),
      w = northern(Weather.at(0), 0.5),
      s = sun(STILL, 0.5),
      cover = weathered(s, w);

    expect(clear.cloud).toBeCloseTo(0.12, 6);
    expect(w.overcast).toBe(1);
    expect(cover).toBe(1);
    // nine tenths of the sun kept off, the sky's light greyer
    expect(s.sun[0]).toBeLessThan(sun(STILL, 0.5).sun[0] * 0.11);
    // the polar night: no sun at all
    expect(sun(STILL, 1).sun).toEqual([0, 0, 0]);
    expect(lights(sun(STILL, 1)).sun).toEqual([0, 0, 0]);
  });

  it("has a few clouds on a clear day, none it could not light", function () {
    var sky = new Sky();

    expect(sky.cover).toBeCloseTo((0.12 - 0.02) / 0.78, 6);
    expect(sky.set(0, 0)).toBe(false);
    expect(sky.set(1, 0)).toBe(true);
    expect(sky.cover).toBe(0);
  });

  it("drifts the clouds with the wind, a frame a pixel, wrapped", function () {
    var sky = new Sky(),
      now = 5000,
      frames = 0;

    expect(sky.step(now, 0, 20)).toBe(false);
    for (var t = 1; t <= 3000; t++) if (sky.step(now, t * 20, 20)) frames++;

    // the wind as a clear day has it blow (the sky sets its factor)
    expect(Wind.factor).toBe(0.6);

    var blown = Wind(now, [0, 0]);

    // a minute at the wind's 2.5 pixels of 32 a tile for its every unit
    expect(sky.at[0]).toBeCloseTo(
      (((-blown[0] * 2.5) / 32) * 60 + WRAP) % WRAP,
      3,
    );
    expect(sky.at[1]).toBeCloseTo(
      (((-blown[1] * 2.5) / 32) * 60 + WRAP) % WRAP,
      3,
    );
    // a pixel at a time: the drift's pixels and the edges' one a second
    var px = Math.hypot(blown[0], blown[1]) * (2.5 / 32) * 20 + 1;

    expect(frames).toBeGreaterThan(px * 60 * 0.8);
    expect(frames).toBeLessThanOrEqual(Math.ceil(px * 60));
    for (var k = 0; k < 4; k++) {
      expect(sky.uniforms.skyClouds.value[k]).toBeGreaterThanOrEqual(0);
      expect(sky.uniforms.skyClouds.value[k]).toBeLessThan(WRAP);
    }
  });

  it("holds the clouds still for a picture", function () {
    var sky = new Sky();

    sky.step(0, 0, 20);
    sky.step(0, 1000, 20);
    sky.still = true;
    expect(sky.step(0, 2000, 20)).toBe(false);
    expect(Array.from(sky.uniforms.skyClouds.value)).toEqual([0, 0, 0, 0]);
    expect(sky.uniforms.skyCloud.value[1]).toBe(0);
  });

  it("srgb.js's linear (the worker's, no three) is three's", function () {
    for (var i = 0; i <= 255; i++)
      expect(plain(i / 255)).toBeCloseTo(linear(i / 255), 12);
  });
});
