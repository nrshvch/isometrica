import { describe, expect, it } from "vitest";
import {
  fieldInto,
  fieldAt,
  fieldBox,
  SIZE,
  LONG,
  ON_GROUND,
} from "./shadefield";
import { daylight } from "./sky";

var W = 200,
  H = 160,
  X0 = 1000,
  Z0 = 2000,
  bytes = new Uint8Array(SIZE * SIZE * 4),
  AT = [0, 0];

// a ridge 20 tiles high along x = 1100, 30 tiles wide at its foot
function ridge(i) {
  return Math.max(0, 20 - (Math.abs(i - 100) * 20) / 15);
}

function heights(f) {
  var g = new Float32Array(W * H);

  for (var j = 0; j < H; j++)
    for (var i = 0; i < W; i++) g[j * W + i] = f(i, j);

  return g;
}

describe("the relief's shadow", function () {
  it("lies behind a mountain as long as the sun is low, none in front", function () {
    // the light from +x, 0.25 up of 1 along: a 20-tile crest throws 80
    var g = heights(ridge),
      up = 0.25 / Math.hypot(1, 0.25),
      dir = [Math.sqrt(1 - up * up), up, 0];

    fieldInto(bytes, g, g, X0, Z0, W, H, dir);
    // the side facing the sun and the ground before it: not in it at all
    for (var i = 101; i < W; i += 7)
      expect(fieldAt(bytes, X0 + i, Z0 + 80, AT)[0]).toBe(0);
    // the crest's own top is lit
    expect(fieldAt(bytes, X0 + 100, Z0 + 80, AT)[0]).toBe(0);
    // behind it: flat ground 40 tiles from the crest lies 10 under the
    // shadow's top, which stands 10 high there
    fieldAt(bytes, X0 + 60, Z0 + 80, AT);
    expect(AT[0]).toBeCloseTo(10, 1);
    expect(AT[1]).toBeCloseTo(10, 1);
    // the slope turned from the sun is in it
    expect(fieldAt(bytes, X0 + 92, Z0 + 80, AT)[0]).toBeGreaterThan(
      ON_GROUND[1],
    );
    // and 80 tiles from the crest it ends
    expect(fieldAt(bytes, X0 + 22, Z0 + 80, AT)[0]).toBeGreaterThan(0);
    expect(fieldAt(bytes, X0 + 18, Z0 + 80, AT)[0]).toBe(0);
  });

  it("moves with the hour: longer the lower the sun, round with it", function () {
    var g = heights(function (i, j) {
        return (
          16 * Math.exp(-((i - 100) * (i - 100) + (j - 80) * (j - 80)) / 90)
        );
      }),
      shaded = function (h) {
        var n = 0;

        fieldInto(bytes, g, g, X0, Z0, W, H, daylight(h, 0).dir);
        for (var j = 0; j < H; j++)
          for (var i = 0; i < W; i++)
            if (fieldAt(bytes, X0 + i, Z0 + j, AT)[0] > ON_GROUND[1]) n++;

        return n;
      },
      side = function (h) {
        var sx = 0,
          sz = 0,
          n = 0;

        fieldInto(bytes, g, g, X0, Z0, W, H, daylight(h, 0).dir);
        for (var j = 0; j < H; j++)
          for (var i = 0; i < W; i++)
            if (fieldAt(bytes, X0 + i, Z0 + j, AT)[0] > ON_GROUND[1]) {
              sx += i - 100;
              sz += j - 80;
              n++;
            }

        return [sx / n, sz / n];
      };

    expect(shaded(7)).toBeGreaterThan(shaded(10) * 1.5);
    expect(shaded(10)).toBeGreaterThan(shaded(13.25));

    // away from the sun, morning and evening on opposite sides
    var morning = side(7),
      evening = side(20),
      sun = daylight(7, 0).dir;

    expect(morning[0] * sun[0] + morning[1] * sun[2]).toBeLessThan(-5);
    expect(morning[0] * evening[0] + morning[1] * evening[1]).toBeLessThan(0);
    // a tick on the shadow has hardly moved: no step to see
    fieldInto(bytes, g, g, X0, Z0, W, H, daylight(7, 0).dir);

    var was = [],
      worst = 0,
      i,
      j;

    for (j = 0; j < H; j++)
      for (i = 0; i < W; i++) was.push(fieldAt(bytes, X0 + i, Z0 + j, AT)[0]);
    fieldInto(bytes, g, g, X0, Z0, W, H, daylight(7 + 5 / 60, 0).dir);
    for (j = 0; j < H; j++)
      for (i = 0; i < W; i++)
        worst = Math.max(
          worst,
          Math.abs(was[j * W + i] - fieldAt(bytes, X0 + i, Z0 + j, AT)[0]),
        );
    // a tick's change in how deep any ground lies: of 16 tiles of hill,
    // little (the shaders go from field to field by it: shade.js)
    expect(worst).toBeLessThan(2);
    expect(worst).toBeGreaterThan(0);
  });

  it("shades a cliff's wall and foot by what is thrown at them, not by its own top", function () {
    // a plateau 10 tiles up from x = 1100 on, its wall at that line of
    // corners: their top 10 (heights), their foot 0 (floor)
    var g = heights(function (i) {
        return i >= 100 ? 10 : 0;
      }),
      floor = heights(function (i) {
        return i > 100 ? 10 : 0;
      }),
      up = 0.25 / Math.hypot(1, 0.25),
      flat = Math.sqrt(1 - up * up);

    // the light behind the cliff: the wall's corners lie deep in the
    // plateau's shadow, which stands just under its top - the wall is
    // shaded all the way up, the top (10: not under it) lit
    fieldInto(bytes, g, floor, X0, Z0, W, H, [flat, up, 0]);
    fieldAt(bytes, X0 + 100, Z0 + 80, AT);
    expect(AT[0]).toBeGreaterThan(9);
    expect(AT[1]).toBeGreaterThan(9);
    expect(AT[1]).toBeLessThan(10);
    // (with the one height a corner the wall's line read lit: the fault)
    fieldInto(bytes, g, g, X0, Z0, W, H, [flat, up, 0]);
    expect(fieldAt(bytes, X0 + 100, Z0 + 80, AT)[0]).toBe(0);
    // the light on the cliff: wall and foot lit, the plateau too
    fieldInto(bytes, g, floor, X0, Z0, W, H, [-flat, up, 0]);
    expect(fieldAt(bytes, X0 + 100, Z0 + 80, AT)[0]).toBe(0);
    expect(AT[1]).toBeCloseTo(0, 1);
    expect(fieldAt(bytes, X0 + 99, Z0 + 80, AT)[0]).toBe(0);
    expect(fieldAt(bytes, X0 + 104, Z0 + 80, AT)[0]).toBe(0);
  });

  it("writes nothing outside its rectangle, and comes round with the world", function () {
    var g = heights(ridge);

    fieldInto(bytes, g, g, X0, Z0, W, H, [0.9, 0.2, 0.3]);
    expect(fieldAt(bytes, X0 - 5, Z0 + 80, AT)[0]).toBe(0);
    expect(fieldAt(bytes, X0 + 60, Z0 + H + 3, AT)[0]).toBe(0);
    // a place SIZE tiles on reads the same texel
    expect(fieldAt(bytes, X0 + 60 + SIZE, Z0 + 80 - SIZE, AT)[0]).toBe(
      fieldAt(bytes, X0 + 60, Z0 + 80, [0, 0])[0],
    );
    // no light along the ground: no shadow
    fieldInto(bytes, g, g, X0, Z0, W, H, [0, 1, 0]);
    expect(fieldAt(bytes, X0 + 60, Z0 + 80, AT)[0]).toBe(0);
  });

  it("is asked for round the view and LONG towards the light", function () {
    var b = fieldBox(5000.5, 6000.5, 100, [0.8, 0.2, -0.56], [0, 0, 0, 0]),
      flat = Math.hypot(0.8, 0.56);

    expect(b[0]).toBe(4900);
    expect(b[2]).toBe(Math.ceil(5100.5 + (0.8 / flat) * LONG));
    expect(b[1]).toBe(Math.floor(5900.5 - (0.56 / flat) * LONG));
    expect(b[3]).toBe(6101);
    // never more than a field holds: the far side towards the light goes
    b = fieldBox(5000, 6000, 480, [1, 0.2, 0], b);
    expect(b[2] - b[0]).toBe(SIZE - 2);
    expect(b[0]).toBe(4520);
    // nor past the world's edge
    b = fieldBox(10, 65530, 100, [0, 1, 0], b);
    expect(b[0]).toBe(0);
    expect(b[3]).toBe(65535);
  });
});
