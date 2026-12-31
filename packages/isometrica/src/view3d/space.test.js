import { describe, expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { Orbit } from "engine/three";
import { place, tiles, Left, MIRROR } from "./space";
import { STEP } from "./chunkmesh";

// the view's camera as view3d.js makes it, the eye off the point by yaw
function camera(yaw, tilt) {
  var c = new PerspectiveCamera(40, 1.6, 0.1, 1000);

  new Orbit({
    left: true,
    x: 100,
    z: 200,
    yaw: yaw,
    tilt: tilt,
    distance: 40,
  }).apply(c);
  c.updateMatrixWorld();

  return c;
}

// the step from the point looked at along dx, dy, dh on the screen: x to
// the right, y down
function step(c, dx, dy, dh) {
  var a = place(100, 200, 0, new Vector3()).project(c),
    b = place(100 + dx, 200 + dy, dh, new Vector3()).project(c);

  return [b.x - a.x, a.y - b.y];
}

describe("the world's axes in three's space", function () {
  it("keeps x, lifts h a step and mirrors y, there and back", function () {
    var v = place(3, 5, 8, new Vector3()),
      out = tiles(v, [0, 0, 0, 0], 1);

    expect([v.x, v.y, v.z]).toEqual([3, 8 * STEP, -5]);
    expect(out).toEqual([0, 3, 5, 8]);
    // what stands under the root in the world's own numbers lands there
    expect(
      new Vector3(3, 8 * STEP, 5).applyMatrix4(Left().matrixWorld).equals(v),
    ).toBe(true);
    expect(new Vector3(3, 8 * STEP, 5).applyMatrix4(MIRROR).equals(v)).toBe(
      true,
    );
  });

  // 2D's unturned side (client/view.js CORNERS, engine render/cameras.js
  // side: x a pixel across and half up, y a pixel back and half up)
  it("at the opening yaw +x goes up and right, +y up and left, h up", function () {
    var c = camera(225, 30),
      x = step(c, 1, 0, 0),
      y = step(c, 0, 1, 0),
      h = step(c, 0, 0, 4);

    expect(x[0]).toBeGreaterThan(0.01);
    expect(x[1]).toBeLessThan(-0.005);
    expect(y[0]).toBeLessThan(-0.01);
    expect(y[1]).toBeLessThan(-0.005);
    expect(Math.abs(h[0])).toBeLessThan(1e-6);
    expect(h[1]).toBeLessThan(-0.01);
  });

  // 2D's turns (client/view.js vector: seen (dx, dy) -> (dy, -dx) a turn,
  // the yaw 90 less): +x on the screen where -y was, +y where +x was
  it("turns as 2D's quarter turns did", function () {
    var seen = [
      [1, -1, -1, -1],
      [1, 1, 1, -1],
      [-1, 1, 1, 1],
      [-1, -1, -1, 1],
    ];

    seen.forEach(function (s, turns) {
      var c = camera(225 - 90 * turns, 30),
        x = step(c, 1, 0, 0),
        y = step(c, 0, 1, 0);

      expect([
        Math.sign(x[0]),
        Math.sign(x[1]),
        Math.sign(y[0]),
        Math.sign(y[1]),
      ]).toEqual(s);
    });
  });

  it("from above with the eye to the south, north is up and east right", function () {
    var c = camera(180, 90),
      x = step(c, 1, 0, 0),
      y = step(c, 0, 1, 0);

    expect(x[0]).toBeGreaterThan(0.01);
    expect(Math.abs(x[1])).toBeLessThan(1e-6);
    expect(y[1]).toBeLessThan(-0.01);
    expect(Math.abs(y[0])).toBeLessThan(1e-6);
  });

  // traffic keeps right (traffic/traffic rightOf: (dy, -dx)): on the screen
  // (y down) the right of going (sx, sy) is (-sy, sx)
  it("shows the right of a heading on its right", function () {
    [225, 135, 45, 315, 10].forEach(function (yaw) {
      [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ].forEach(function (d) {
        var c = camera(yaw, 40),
          go = step(c, d[0], d[1], 0),
          right = step(c, d[1], -d[0], 0);

        expect(right[0] * -go[1] + right[1] * go[0]).toBeGreaterThan(0);
      });
    });
  });
});
