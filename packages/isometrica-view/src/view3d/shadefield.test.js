import { describe, expect, it } from "vitest";
import {
  fieldInto,
  fieldAt,
  fieldLight,
  fieldBox,
  SIZE,
  BASE,
  LONG,
  SLOPE,
  ON_GROUND,
} from "./shadefield";
import { daylight } from "./sky";
import { STEP } from "./chunkmesh";
import Terrain from "isometrica/core/terrain";

var W = 200,
  H = 160,
  X0 = 1000,
  Z0 = 2000,
  bytes = new Uint8Array(SIZE * SIZE * 4);

// a ridge 20 tiles high along x = 1100, 30 tiles wide at its foot
function ridge(i) {
  return Math.max(0, 20 - (Math.abs(i - 100) * 20) / 15);
}

// tiles' tops: tile i, j of the rectangle, its middle at i + 0.5, j + 0.5
function tops(f) {
  var g = new Float32Array(W * H);

  for (var j = 0; j < H; j++)
    for (var i = 0; i < W; i++) g[j * W + i] = f(i, j);

  return g;
}

// the sun's light left to a point of the ground or a wall at x, z (tiles
// from the rectangle's corner), y high: as the shader has it
var DIR = [0, 1, 0];

function field(g, dir) {
  DIR = dir;
  fieldInto(bytes, g, X0, Z0, W, H, dir);
}

function light(x, y, z) {
  return fieldLight(bytes, X0 + x, y, Z0 + z, DIR, ON_GROUND);
}

describe("the relief's shadow", function () {
  it("lies behind a mountain as long as the sun is low, none in front", function () {
    // the light from +x, 0.25 up of 1 along: a 20-tile crest throws 80
    var g = tops(ridge),
      up = 0.25 / Math.hypot(1, 0.25),
      dir = [Math.sqrt(1 - up * up), up, 0];

    field(g, dir);
    // the side facing the sun and the ground before it: the shadow stands
    // under them, they are lit
    for (var i = 101; i < W - 1; i += 7) {
      expect(fieldAt(bytes, X0 + i, Z0 + 80)).toBeLessThan(ridge(i));
      expect(light(i + 0.5, ridge(i), 80.5)).toBe(1);
    }
    // the crest's own top is lit
    expect(light(100.5, 20, 80.5)).toBe(1);
    // behind it: 40 tiles from the crest the shadow stands 10 high
    expect(fieldAt(bytes, X0 + 60, Z0 + 80)).toBeCloseTo(10, 1);
    expect(light(60.5, 0, 80.5)).toBe(0);
    // the slope turned from the sun is in it
    expect(light(92.5, ridge(92), 80.5)).toBe(0);
    // and 80 tiles from the crest it ends
    expect(light(22.5, 0, 80.5)).toBeLessThan(1);
    expect(light(18.5, 0, 80.5)).toBe(1);
  });

  it("moves with the hour: longer the lower the sun, round with it", function () {
    var g = tops(function (i, j) {
        return (
          16 * Math.exp(-((i - 100) * (i - 100) + (j - 80) * (j - 80)) / 400)
        );
      }),
      deep = function (i, j) {
        return fieldAt(bytes, X0 + i, Z0 + j) - g[j * W + i];
      },
      shaded = function (h) {
        var n = 0;

        field(g, daylight(h, 0).dir);
        for (var j = 0; j < H; j++)
          for (var i = 0; i < W; i++) if (deep(i, j) > ON_GROUND[1]) n++;

        return n;
      },
      side = function (h) {
        var sx = 0,
          sz = 0,
          n = 0;

        field(g, daylight(h, 0).dir);
        for (var j = 0; j < H; j++)
          for (var i = 0; i < W; i++)
            if (deep(i, j) > ON_GROUND[1]) {
              sx += i - 100;
              sz += j - 80;
              n++;
            }

        return [sx / n, sz / n];
      };

    // (a hill as steep as ground gets short of a cliff: by mid-morning
    // the sun is over its slope and it throws nothing)
    expect(shaded(6.5)).toBeGreaterThan(shaded(7) * 1.2);
    expect(shaded(7)).toBeGreaterThan(shaded(8));
    expect(shaded(13.25)).toBe(0);

    // away from the sun, morning and evening on opposite sides
    var morning = side(7),
      evening = side(20),
      sun = daylight(7, 0).dir;

    expect(morning[0] * sun[0] + morning[1] * sun[2]).toBeLessThan(-5);
    expect(morning[0] * evening[0] + morning[1] * evening[1]).toBeLessThan(0);
    // a tick on the shadow has hardly moved: no step to see
    field(g, daylight(7, 0).dir);

    var was = [],
      worst = 0,
      i,
      j;

    for (j = 0; j < H; j++)
      for (i = 0; i < W; i++)
        was.push(Math.max(0, fieldAt(bytes, X0 + i, Z0 + j)));
    field(g, daylight(7 + 5 / 60, 0).dir);
    for (j = 0; j < H; j++)
      for (i = 0; i < W; i++)
        worst = Math.max(
          worst,
          Math.abs(
            was[j * W + i] - Math.max(0, fieldAt(bytes, X0 + i, Z0 + j)),
          ),
        );
    // a tick's change in how high the shadow stands anywhere: of 16
    // tiles of hill, little (the shaders go from field to field by it:
    // shade.js)
    expect(worst).toBeLessThan(2);
    expect(worst).toBeGreaterThan(0);
  });

  // a plateau 10 tiles up with a fold in its cliff: from x = 100 on where
  // z < 80, from x = 99 on beyond - walls on x = 100 (z < 80) and x = 99
  // (z > 80) looking to -x, and one on z = 80 (x 99..100) looking to -z
  var cliff = tops(function (i, j) {
      return i >= (j < 80 ? 100 : 99) ? 10 : 0;
    }),
    HIGH = [0.3, 1, 2.5, 5, 7.5, 9];

  it("leaves a sunlit cliff sunlit: its walls between their corners, the ground at its foot", function () {
    // the sun before the cliff, a little along it: on both walls
    [
      [-1, 0.3, -0.15],
      [-1, 0.9, -0.3],
      [-0.3, 0.25, -1],
      [-1, 0.3, 0],
    ].forEach(function (d) {
      var n = Math.hypot(d[0], d[1], d[2]);

      field(cliff, [d[0] / n, d[1] / n, d[2] / n]);
      HIGH.forEach(function (y) {
        // the wall on x = 100, along it up to the fold's inner corner
        [70.5, 78, 79.25, 79.5, 79.9].forEach(function (z) {
          expect(light(99.98, y, z)).toBe(1);
        });
        // the fold's own wall on z = 80, corner to corner
        [99.05, 99.3, 99.5, 99.75, 99.95].forEach(function (x) {
          expect(light(x, y, 79.98)).toBe(1);
        });
        // and the wall on x = 99 from the outer corner on
        [80.05, 80.5, 81.3].forEach(function (z) {
          expect(light(98.98, y, z)).toBe(1);
        });
      });
      // the water at the foot, into the inner corner; the plateau's top
      [
        [99.9, 79.9],
        [99.6, 79.7],
        [98.9, 80.4],
        [99.5, 70],
      ].forEach(function (p) {
        expect(light(p[0], 0, p[1])).toBe(1);
      });
      expect(light(100.3, 10, 79.5)).toBe(1);
      expect(light(104.5, 10, 90.5)).toBe(1);
    });
    // (the plateau's tile in the inner corner has the shadow just under
    // its top: read straight across the four tiles it came down the
    // walls as a wedge and onto the water as teeth)
    field(cliff, [-0.95, 0.3, 0]);
    expect(fieldAt(bytes, X0 + 100, Z0 + 80)).toBeGreaterThan(9);
  });

  it("takes a wall carved into its tile for the air before it, not the plateau over it", function () {
    // the carving: 1 to 3 quarters of a tile in (packages/ground carve)
    var CARVED = [0.25, 0.5, 0.75],
      // a mountain along x = 60, far before the cliff, 40 high
      behind = tops(function (i, j) {
        return i === 60 ? 40 : cliff[j * W + i];
      }),
      sun = [-0.95, 0.3, -0.08];

    [
      [cliff, sun, 1],
      [cliff, [-0.6, 0.3, -0.74], 1],
      // the sun behind the cliff; and the mountain between it and the sun
      [cliff, [0.95, 0.3, 0.08], 0],
      [behind, sun, 0],
    ].forEach(function (c) {
      field(c[0], c[1]);
      HIGH.slice(0, 5).forEach(function (y) {
        CARVED.forEach(function (by) {
          // the walls on x = 100 and x = 99, from the middle of a tile on
          [60.25, 60.5, 60.75].forEach(function (z) {
            expect(light(100 + by, y, z)).toBe(c[2]);
          });
          [100.25, 100.5, 100.75].forEach(function (z) {
            expect(light(99 + by, y, z)).toBe(c[2]);
          });
        });
      });
    });
  });

  it("shades a cliff the sun is behind: its walls all the way up, the ground at its foot", function () {
    var up = 0.25 / Math.hypot(1, 0.25),
      flat = Math.sqrt(1 - up * up);

    field(cliff, [flat, up, 0]);
    [0.3, 1, 2.5, 5, 7.5, 9].forEach(function (y) {
      [70.5, 79.25, 79.9].forEach(function (z) {
        expect(light(99.98, y, z)).toBe(0);
      });
      [80.05, 80.5, 81.3].forEach(function (z) {
        expect(light(98.98, y, z)).toBe(0);
      });
    });
    // the water at its foot, right up to the wall; 30 tiles out still
    expect(light(99.9, 0, 70.5)).toBe(0);
    expect(light(99.9, 0, 79.9)).toBe(0);
    expect(light(70.5, 0, 70.5)).toBe(0);
    // past the shadow's end (40 tiles) lit; the plateau's top lit
    expect(light(55.5, 0, 70.5)).toBe(1);
    expect(light(100.4, 10, 70.5)).toBe(1);
    expect(light(120.5, 10, 70.5)).toBe(1);
  });

  it("shades a wall beside a fold the light comes along, to the part of a tile", function () {
    var n = Math.hypot(0.2, 0.25, 1);

    // the light along the wall on x = 100 from the fold's side (+z), a
    // little from before the cliff: the fold stands in its way
    field(cliff, [-0.2 / n, 0.25 / n, 1 / n]);
    [1, 3, 5].forEach(function (y) {
      [79.6, 79, 78.4].forEach(function (z) {
        expect(light(99.98, y, z)).toBe(0);
      });
    });
    // the fold's own wall, on z = 80, looks from the light: dark too
    expect(light(99.5, 3, 79.98)).toBe(0);
    // the wall beyond the fold (x = 99, z > 80) has nothing in the way
    [1, 3, 5].forEach(function (y) {
      [80.4, 81, 83.5].forEach(function (z) {
        expect(light(98.98, y, z)).toBe(1);
      });
    });
    // and from the other end (-z) the first wall is in the open
    field(cliff, [-0.2 / n, 0.25 / n, -1 / n]);
    [1, 3, 5].forEach(function (y) {
      [79.6, 79, 78.4, 70.5].forEach(function (z) {
        expect(light(99.98, y, z)).toBe(1);
      });
    });
  });

  it("takes ground as steep as ground gets for ground, not for a cliff", function () {
    // the steepest slope there is without a wall, down towards the sun
    // along both axes: lit all over, read between the tiles as on them
    expect(SLOPE).toBe(Terrain.MAX_SLOPE * STEP);

    var g = tops(function (i, j) {
      return (i + j) * SLOPE;
    });

    field(g, [-0.6, 0.5, -0.6]);
    for (var z = 40; z < 44; z += 0.37)
      for (var x = 60; x < 64; x += 0.37)
        expect(light(x, (x - 0.5 + z - 0.5) * SLOPE, z)).toBe(1);
    // and up towards a sun lower than it is steep: in its own shade
    field(g, [0.68, 0.25, 0.68]);
    for (z = 40; z < 44; z += 0.37)
      for (x = 60; x < 64; x += 0.37)
        expect(light(x, (x - 0.5 + z - 0.5) * SLOPE, z)).toBe(0);
  });

  it("writes nothing outside its rectangle, and comes round with the world", function () {
    var g = tops(ridge);

    field(g, [0.9, 0.2, 0.3]);
    expect(fieldAt(bytes, X0 - 5, Z0 + 80)).toBe(-BASE);
    expect(fieldAt(bytes, X0 + 60, Z0 + H + 3)).toBe(-BASE);
    // a place SIZE tiles on reads the same texel
    expect(fieldAt(bytes, X0 + 60 + SIZE, Z0 + 80 - SIZE)).toBe(
      fieldAt(bytes, X0 + 60, Z0 + 80),
    );
    expect(fieldAt(bytes, X0 + 60, Z0 + 80)).toBeGreaterThan(0);
    // no light along the ground: no shadow
    field(g, [0, 1, 0]);
    expect(fieldAt(bytes, X0 + 60, Z0 + 80)).toBe(-BASE);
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
