import { describe, expect, it } from "vitest";
import Terrain from "isometrica/core/terrain";
import Walker, { PUSH } from "./walker";

var at = Terrain.convertToIndex,
  D = [-1, -Terrain.dy, 1, Terrain.dy],
  // far into the world, where a tile's index is under 0
  Y = 40000,
  UNDER = 20;

// a hill from x 10 to 19, walls all round, a tunnel through it along y = Y
function hill(tunnel) {
  function isHill(t) {
    var x = Terrain.extractX(t);

    return x >= 10 && x < 20;
  }

  return function (cell, side) {
    var tile = Terrain.tileOf(cell),
      next = (tile + D[side]) | 0,
      bored = (t) => tunnel && isHill(t) && Terrain.extractY(t) === Y;

    if (Terrain.floorOf(cell) !== 0)
      return bored(next)
        ? Terrain.cellOf(next, UNDER)
        : isHill(next)
          ? -1
          : next;
    // on the hill, or on the plain: down a wall, never up it
    if (isHill(tile) || !isHill(next)) return next;

    return bored(next) ? Terrain.cellOf(next, UNDER) : -1;
  };
}

function walker(tunnel, x, y) {
  var w = new Walker(hill(tunnel));

  w.put(x, y);

  return w;
}

describe("somebody walking, the camera on them", () => {
  it("goes over open ground as far as it is told, across many tiles", () => {
    var w = walker(false, 2.25, Y + 0.5);

    w.walk(5.5, -3.25);
    expect(w.x).toBeCloseTo(7.75);
    expect(w.y).toBeCloseTo(Y - 2.75);
    expect(w.cell).toBe(at(7, Y - 3));
  });

  it("goes up on a hill where there is no way in", () => {
    var w = walker(false, 8.5, Y + 0.5);

    w.walk(4, 0);
    expect(w.cell).toBe(at(12, Y));
    expect(w.x).toBeCloseTo(12.5);
    expect(w.isUnder()).toBe(false);
  });

  it("goes into a tunnel, through it and out", () => {
    var w = walker(true, 8.5, Y + 0.5);

    w.walk(4, 0);
    expect(w.cell).toBe(Terrain.cellOf(at(12, Y), UNDER));
    expect(w.isUnder()).toBe(true);
    w.walk(10, 0);
    expect(w.cell).toBe(at(22, Y));
  });

  it("goes over the tunnel when on the hill, and off it", () => {
    var w = walker(true, 15.5, Y - 2.5);

    w.walk(0, 3);
    expect(w.cell).toBe(at(15, Y));
    w.walk(-8, 0);
    expect(w.cell).toBe(at(7, Y));
  });

  it("goes over the hill when no caves are to be gone into", () => {
    var w = walker(true, 8.5, Y + 0.5);

    w.walk(4, 0, false);
    expect(w.cell).toBe(at(12, Y));
  });

  it("goes along a tunnel's wall, and up only when it leans on it", () => {
    var w = walker(true, 8.5, Y + 0.5);

    w.walk(4, 0);
    w.walk(3, PUSH * 0.6);
    expect(w.isUnder()).toBe(true);
    expect(w.x).toBeCloseTo(15.5);
    expect(Math.floor(w.y)).toBe(Y);
    // back from it: nothing kept
    w.walk(0, -0.1);
    w.walk(0, PUSH * 0.6);
    expect(w.isUnder()).toBe(true);
    w.walk(0, PUSH / 2);
    expect(w.cell).toBe(at(15, Y + 1));
  });

  it("stays in the world at its edge", () => {
    var w = walker(false, 0.5, 0.5);

    w.walk(-3, -3);
    expect(w.cell).toBe(at(0, 0));
    expect(w.x).toBeCloseTo(0);
  });

  it("walks a long way in negative directions to where it is told", () => {
    var w = walker(false, 9.99, Y + 0.01);

    for (var i = 0; i < 90; i++) w.walk(-0.1, -0.1);
    expect(w.x).toBeCloseTo(0.99, 1);
    expect(w.y).toBeCloseTo(Y - 8.99, 1);
  });
});
