import { describe, it, expect } from "vitest";
import Terrain from "../core/terrain";
import View3D from "./view3d";

// the camera's walk (docs/view.md, The walker): a hill 19 tiles high from x
// 100 to 110 over a plain at 4 steps
function view() {
  var t = new Terrain({});

  t.getGridPointHeight = function (i, y) {
    var x = y === undefined ? i & 0xffff : i;

    return x >= 100 && x <= 110 ? 80 : 4;
  };

  var none = function () {
      return [];
    },
    v = new View3D({
      buildings: {},
      terrain: t,
      cities: { getCities: none },
      buildingService: {
        get: function () {
          return null;
        },
        inRegion: none,
      },
      clock: 0,
      envService: {},
      cityService: {},
      works: {},
    });

  v.width = 1200;
  v.height = 800;

  return v;
}

describe("the camera walks", function () {
  it("up a high wall and down the other side with no jump", function () {
    var v = view(),
      most = 0,
      top = 0,
      last;

    v.setCamera({ x: 97, y: 200.5, yaw: 270, tilt: 30 });
    last = v.orbit.y;
    for (var i = 0; i < 60; i++) {
      v.pan(0, 20);
      most = Math.max(most, Math.abs(v.orbit.y - last));
      last = v.orbit.y;
      top = Math.max(top, last);
    }
    expect(top).toBeGreaterThan(18);
    expect(last).toBeLessThan(18);
    expect(most).toBeLessThan(1);
  });

  it("stays on a wall's face over a zoom, off it once turned away", function () {
    var v = view();

    v.setCamera({ x: 99.5, y: 200.5, yaw: 270, tilt: 30 });
    for (var i = 0; i < 40 && v.orbit.y < 6; i++) v.pan(0, 20);

    var y = v.orbit.y;

    expect(v.onWall).toBe(true);
    v.zoom(1.1);
    expect(v.onWall).toBe(true);
    expect(v.orbit.y).toBeCloseTo(y);
    v.turn(300, 0);
    expect(v.onWall).toBe(false);
  });

  it("come up out of the ground, is no wall's face while it rises", function () {
    var v = view();

    // on the hill's top, the camera still at the floor of the tunnel under it
    v.setCamera({ x: 105, y: 200.5, yaw: 270, tilt: 30 });

    var top = v.orbit.y;

    v.orbit.y = 2;
    v.wasUnder = true;
    // a drag's events, with no frame between them
    for (var i = 0; i < 5; i++) v.pan(0, 5);
    expect(v.onWall).toBe(false);
    expect(v.lookedAt).toBeCloseTo(top, 3);
    // the edge of the hill after it: its face, still risen to or not
    for (i = 0; i < 60 && !v.onWall; i++) v.pan(0, 20);
    expect(v.walker.x).toBeGreaterThan(109);
  });
});
