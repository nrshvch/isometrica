import { describe, expect, it } from "vitest";
import Terrain from "../core/terrain";
import Plane from "./plane";

var at = Terrain.convertToIndex,
  Y = 40000;

// level at 10 to x 20, a cliff's top at 30 from there; a slope up along +y
// from Y + 10 on
function land() {
  var t = new Terrain({});

  t.getGridPointHeight = function (i, y) {
    var x = y === undefined ? Terrain.extractX(i) : i;

    y = y === undefined ? Terrain.extractY(i) : y;

    return x > 20 ? 30 : 10 + 3 * Math.max(0, y - Y - 10);
  };

  return t;
}

function plane(tile) {
  var p = new Plane();

  p.sit(land(), tile);

  return p;
}

// a ray straight down on x, y
function down(x, y) {
  return [x, y, 100, 0, 0, -1];
}

describe("the plane the ground's tool works on", () => {
  it("goes on into a cliff at the foot's height, never up on it", () => {
    var p = plane(at(18, Y)),
      hit = [];

    expect(p.at(land(), at(24, Y), down(24.5, Y + 0.5), hit, true)).toBe(
      at(24, Y),
    );
    expect(p.h).toBe(10);
    expect(p.seat).toBe(at(18, Y));

    var parts = p.split(
      land(),
      [18, 19, 20, 21, 22].map((x) => at(x, Y)),
    );

    expect(parts.on).toEqual([at(18, Y), at(19, Y), at(20, Y)]);
    expect(parts.off).toEqual([at(21, Y), at(22, Y)]);
  });

  it("follows a slope, and goes down a drop it is moved off", () => {
    var p = plane(at(18, Y + 8)),
      hit = [],
      up = at(18, Y + 20);

    expect(p.at(land(), up, down(18.5, Y + 20.5), hit, true)).toBe(up);
    expect(p.h).toBeGreaterThan(35);

    p = plane(at(24, Y));
    p.at(land(), at(18, Y), down(18.5, Y + 0.5), hit, false);
    expect(p.h).toBe(30);
    p.at(land(), at(18, Y), down(18.5, Y + 0.5), hit, true);
    expect(p.h).toBe(10);
  });

  it("has the picked a slope from it, though far off its height", () => {
    var p = plane(at(18, Y + 8)),
      run = [];

    for (var y = 8; y < 20; y++) run.push(at(18, Y + y));
    expect(p.split(land(), run).off).toEqual([]);
    expect(p.split(land(), [at(18, Y + 8), at(18, Y + 19)]).off).toEqual([
      at(18, Y + 19),
    ]);
  });

  it("tells the tiles round it that are over a wall", () => {
    var p = plane(at(20, Y)),
      round = p.round(
        land(),
        [at(20, Y)],
        [at(19, Y), at(21, Y), at(21, Y + 1), at(20, Y + 1), at(22, Y)],
      );

    expect(Array.from(round).sort()).toEqual([at(19, Y), at(20, Y + 1)].sort());
  });
});
