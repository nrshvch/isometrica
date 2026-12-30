import { describe, expect, it } from "vitest";
import { sweep } from "./index.js";

var W = 96,
  H = 80;

function grid(height) {
  var g = new Float32Array(W * H);

  for (var j = 0; j < H; j++)
    for (var i = 0; i < W; i++) g[j * W + i] = height(i, j);

  return g;
}

// the shadow's height over a point by marching towards the light, the slow
// and certain way: fine steps, the heights read bilinearly
function marched(g, i, j, dx, dy, drop) {
  var len = Math.hypot(dx, dy),
    best = g[j * W + i];

  for (var t = 0.25; t < 200; t += 0.25) {
    var x = i + (dx / len) * t,
      y = j + (dy / len) * t;

    if (x < 0 || y < 0 || x > W - 1 || y > H - 1) break;

    var x0 = Math.min(W - 2, Math.floor(x)),
      y0 = Math.min(H - 2, Math.floor(y)),
      fx = x - x0,
      fy = y - y0,
      v =
        (g[y0 * W + x0] * (1 - fx) + g[y0 * W + x0 + 1] * fx) * (1 - fy) +
        (g[(y0 + 1) * W + x0] * (1 - fx) + g[(y0 + 1) * W + x0 + 1] * fx) * fy;

    best = Math.max(best, v - drop * t);
  }

  return best;
}

function hill(i, j) {
  return 12 * Math.exp(-((i - 48) * (i - 48) + (j - 40) * (j - 40)) / 60);
}

describe("sweep", function () {
  it("leaves flat ground and a light straight up unshaded", function () {
    var flat = grid(function () {
        return 3;
      }),
      out = sweep(flat, W, H, 1, 0.3, 0.2, new Float32Array(W * H));

    expect(Array.from(out)).toEqual(Array.from(flat));

    var g = grid(hill);

    expect(
      Array.from(sweep(g, W, H, 0, 0, 0.5, new Float32Array(W * H))),
    ).toEqual(Array.from(g));
  });

  it("throws a wall's shadow as long as the wall is high over the drop", function () {
    // a wall 10 high along column 60, the light from +x, 0.25 down a cell
    var g = grid(function (i) {
        return i === 60 ? 10 : 0;
      }),
      out = sweep(g, W, H, 1, 0, 0.25, new Float32Array(W * H));

    for (var j = 0; j < H; j += 13) {
      expect(out[j * W + 61]).toBe(0); // the light's side
      expect(out[j * W + 60]).toBe(10);
      expect(out[j * W + 50]).toBeCloseTo(7.5, 5);
      expect(out[j * W + 21]).toBeCloseTo(0.25, 5);
      expect(out[j * W + 20]).toBe(0); // 40 cells on: where it ends
      expect(out[j * W + 5]).toBe(0);
    }
  });

  it("is never under the ground, and lit ground is the ground", function () {
    var g = grid(hill),
      out = sweep(g, W, H, -0.6, 0.8, 0.3, new Float32Array(W * H));

    for (var k = 0; k < g.length; k++)
      expect(out[k]).toBeGreaterThanOrEqual(g[k]);
    // towards the light from the top nothing stands higher
    expect(out[60 * W + 33]).toBe(g[60 * W + 33]);
    // behind it the shadow stands over the ground
    expect(out[24 * W + 60]).toBeGreaterThan(g[24 * W + 60] + 1);
  });

  it("is the march's shadow whichever way the light stands", function () {
    var g = grid(function (i, j) {
        return hill(i, j) + 2 * Math.sin(i * 0.31) * Math.cos(j * 0.23);
      }),
      out = new Float32Array(W * H),
      worst = 0;

    for (var a = 0; a < 16; a++) {
      var dx = Math.cos((a / 16) * Math.PI * 2 + 0.1),
        dy = Math.sin((a / 16) * Math.PI * 2 + 0.1);

      sweep(g, W, H, dx, dy, 0.2, out);
      for (var j = 4; j < H - 4; j += 3)
        for (var i = 4; i < W - 4; i += 3)
          worst = Math.max(
            worst,
            Math.abs(out[j * W + i] - marched(g, i, j, dx, dy, 0.2)),
          );
    }
    // the heights between grid points are read along one axis, not two
    expect(worst).toBeLessThan(0.35);
  });

  it("keeps a thin ridge's shadow its height a long way", function () {
    // one cell wide, the light a little off the rows: no height is lost
    // to the shear on the way
    var g = grid(function (i, j) {
        return i === 80 && j > 10 && j < 70 ? 8 : 0;
      }),
      out = sweep(g, W, H, 1, 0.37, 0.1, new Float32Array(W * H)),
      t = 60,
      j = 40 - Math.round(0.37 * t);

    expect(out[j * W + 80 - t]).toBeGreaterThan(
      8 - 0.1 * Math.hypot(1, 0.37) * t - 0.3,
    );
  });

  it("says what is thrown at a point apart from the point's own height", function () {
    // a wall 10 high along column 60, the light from +x, 0.25 down a cell
    var g = grid(function (i) {
        return i === 60 ? 10 : 0;
      }),
      out = new Float32Array(W * H),
      thrown = new Float32Array(W * H);

    sweep(g, W, H, 1, 0, 0.25, out, thrown);
    // behind it: the same as the shadow
    expect(thrown[30 * W + 50]).toBeCloseTo(out[30 * W + 50], 5);
    // at the wall itself nothing is thrown: its lit face goes down to the
    // ground, though the shadow's height there is its top
    expect(out[30 * W + 60]).toBe(10);
    expect(thrown[30 * W + 60]).toBeLessThan(0);
    // and before it only the flat ground's own, under the point: lit
    expect(thrown[30 * W + 70]).toBeLessThan(0);
    // a light straight up throws nothing
    sweep(g, W, H, 0, 0, 0.25, out, thrown);
    expect(thrown[30 * W + 50]).toBeLessThan(-1e20);
  });

  it("takes a step between two points for a cliff, not a slope, when told", function () {
    // a plateau 10 high from column 60 on for the rows from 30 on: its
    // side runs along the light, which comes from -y and a little from -x
    var g = grid(function (i, j) {
        return j >= 30 && i >= 60 ? 10 : 0;
      }),
      out = new Float32Array(W * H),
      thrown = new Float32Array(W * H),
      beside = 0;

    // the points beside its side, on the light's side of it: a slope
    // from 0 to 10 between columns 59 and 60 throws a share of the
    // plateau's height at them
    sweep(g, W, H, -0.3, -1, 0.25, out, thrown);
    for (var j = 32; j < 60; j++) beside = Math.max(beside, thrown[j * W + 59]);
    expect(beside).toBeGreaterThan(0.5);
    // a step there throws nothing at them: the light passes the cliff
    sweep(g, W, H, -0.3, -1, 0.25, out, thrown, 1);
    for (j = 32; j < 60; j++) expect(thrown[j * W + 59]).toBeLessThan(0);
    // and what the cliff does shade is shaded as before: its own top lit, behind it
    expect(thrown[40 * W + 64]).toBeLessThan(10);
    sweep(g, W, H, 0.3, 1, 0.25, out, thrown, 1);
    expect(thrown[20 * W + 64]).toBeGreaterThan(5);
    // ground that slopes less than the step is read as ever
    g = grid(function (i, j) {
      return 0.5 * i + 4 * Math.sin(j / 9);
    });
    sweep(g, W, H, -0.3, -1, 0.25, out);

    var plain = out.slice();

    sweep(g, W, H, -0.3, -1, 0.25, out, undefined, 1);
    expect(Array.from(out)).toEqual(Array.from(plain));
  });

  it("moves a shadow's edge little by little as the light turns", function () {
    var g = grid(hill),
      a = sweep(g, W, H, 1, 0.3, 0.25, new Float32Array(W * H)),
      b = sweep(g, W, H, 1, 0.31, 0.25, new Float32Array(W * H)),
      worst = 0;

    for (var k = 0; k < g.length; k++)
      worst = Math.max(worst, Math.abs(a[k] - b[k]));
    expect(worst).toBeLessThan(0.5);
    expect(worst).toBeGreaterThan(0);
  });
});
