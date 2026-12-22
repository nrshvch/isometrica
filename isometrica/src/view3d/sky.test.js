import { describe, expect, it } from "vitest";
import Sky, {
  daylight,
  isNight,
  skyTint,
  sun,
  northern,
  weathered,
  lights,
  linear,
  STILL,
  SHADOW_WHOLE,
  LIGHTS_FADED,
  clouded,
  shadowLeft,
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

// what a face looking along n ([x, up, z], unit) is lit by: 2D's lit pass
function litBy(sky, n) {
  var d = Math.max(
    0,
    n[0] * sky.dir[0] + n[1] * sky.dir[1] + n[2] * sky.dir[2],
  );

  return (
    (sky.ambient[0] + sky.ambient[1] + sky.ambient[2]) / 3 +
    (d * (sky.sun[0] + sky.sun[1] + sky.sun[2])) / 3
  );
}

describe("the hours", function () {
  it("by day is 2D's sun as it is", function () {
    [7, 10, 13.25, 20].forEach(function (h) {
      var a = daylight(h, 0),
        b = sun(h, 0);

      expect(a.sun).toEqual(b.sun);
      expect(a.dir).toEqual(b.dir);
      expect(a.ambient).toEqual(b.ambient);
    });
    expect(daylight(13.25, 0).dark).toBe(0);
  });

  it("by night is dark, lit by a moon: dim, blue, from above", function () {
    var night = daylight(1, 0),
      noon = daylight(13.25, 0),
      up = [0, 1, 0];

    expect(sun(1, 0).sun).toEqual([0, 0, 0]);
    expect(night.sun[2]).toBeGreaterThan(night.sun[0]);
    expect(night.dir[1]).toBeGreaterThan(0.5);
    expect(Math.hypot.apply(null, night.dir)).toBeCloseTo(1, 1);
    // flat ground well under half as bright as at noon; not black
    expect(litBy(night, up) / litBy(noon, up)).toBeLessThan(0.45);
    expect(litBy(night, up)).toBeGreaterThan(0.3);
    // and what the moon does not reach is not black either
    expect(Math.min.apply(null, night.ambient)).toBeGreaterThan(0.12);
    expect(night.dark).toBe(1);
    expect(skyTint(1, [])[0]).toBeLessThan(0.12);
    expect(skyTint(0, [])).toEqual([1, 1, 1]);
  });

  it("knows the night by the hour", function () {
    expect(isNight(1)).toBe(true);
    expect(isNight(23)).toBe(true);
    expect(isNight(7)).toBe(false);
    expect(isNight(13.25)).toBe(false);
    expect(isNight(20)).toBe(false);
  });

  it("at a low sun a slope facing away is plainly darker than one facing it", function () {
    [7, 20].forEach(function (h) {
      var sky = daylight(h, 0),
        flat = Math.hypot(sky.dir[0], sky.dir[2]),
        // a slope a step a tile (14 degrees) towards the sun and away
        k = Math.sin(Math.atan(0.25)),
        u = Math.cos(Math.atan(0.25)),
        to = [(sky.dir[0] / flat) * k, u, (sky.dir[2] / flat) * k],
        away = [-to[0], u, -to[2]];

      expect(litBy(sky, away) / litBy(sky, to)).toBeLessThan(0.8);
    });
  });

  it("holds 2D's still light until an hour is set, and takes the hour then", function () {
    var sky = new Sky(),
      still = sky.light.sun.slice();

    expect(sky.hour).toBe(null);
    expect(sky.set(0, 0, 1)).toBe(true);
    expect(sky.dark).toBe(1);
    expect(sky.light.sun[0]).toBeLessThan(still[0] / 3);
    expect(sky.set(0, 0, 1)).toBe(false);
    expect(sky.set(0, 0, null)).toBe(true);
    expect(sky.light.sun).toEqual(still);
    expect(sky.dark).toBe(0);
  });
});

describe("a cloud's shadow", function () {
  it("never leaves a face brighter than with no cloud, at any hour", function () {
    var faces = [
      [0, 1, 0],
      [0.6, 0.8, 0],
      [-0.6, 0.8, 0],
      [0, 0.8, 0.6],
      [0, 0.8, -0.6],
      [1, 0, 0],
      [0, 0, -1],
    ];

    [0, 0.3, 0.6].forEach(function (north) {
      for (var h = 0; h < 24; h += 0.25) {
        var sky = daylight(h, north),
          l = lights(sky);

        faces.forEach(function (n) {
          var facing = Math.max(
            0,
            n[0] * sky.dir[0] + n[1] * sky.dir[1] + n[2] * sky.dir[2],
          );

          for (var k = 0; k < 3; k++)
            // in the sun, and in a cast shadow (no direct light at all)
            [l.sun[k] * facing, 0].forEach(function (direct) {
              [0.25, 0.5, 1].forEach(function (dim) {
                expect(
                  clouded(direct, l.shade[k], n[1], dim),
                ).toBeLessThanOrEqual(direct);
              });
              expect(clouded(direct, l.shade[k], n[1], 0)).toBe(direct);
            });
        });
      }
    });
  });

  it("still darkens ground in the mid-morning sun", function () {
    var sky = daylight(10, 0),
      l = lights(sky),
      direct = l.sun[1] * sky.dir[1];

    expect(clouded(direct, l.shade[1], 1, 1)).toBeLessThan(direct * 0.7);
  });
});

describe("the sun's shadow towards its box's edge", function () {
  it("is whole in the middle and gone at the edge, with no step", function () {
    expect(shadowLeft(0)).toBe(1);
    expect(shadowLeft(SHADOW_WHOLE)).toBe(1);
    expect(shadowLeft(1)).toBe(0);
    for (var e = 0; e < 1; e += 0.01)
      expect(shadowLeft(e) - shadowLeft(e + 0.01)).toBeLessThan(0.06);
  });

  it("is in three's own lights, each directional light's shadow", function () {
    expect(LIGHTS_FADED).toMatch(
      /skyFade\( getShadow\( directionalShadowMap\[ i \]/,
    );
  });
});
