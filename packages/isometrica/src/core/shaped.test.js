import { afterEach, describe, expect, it, vi } from "vitest";
import Random from "shared/random";
import { DIG, Ground, box } from "ground";
import { openEdges, piercings, printOf } from "ground/fixtures/check";
import { colours, pieceOf } from "ground/fixtures/scenes";
import { meshOf } from "ground/mesh";
import SHAPED from "./fixtures/shaped.json";
import { weather } from "./scree";
import Terrain from "./terrain";

// (many worlds a test: longer where all the cores are busy)
vi.setConfig({ testTimeout: 30000 });

var at = Terrain.convertToIndex,
  X = 48 * 600,
  Y = 48 * 700,
  none = () => false,
  // level ground; a cliff; rolling ground with small walls all over
  LANDS = [
    () => 60,
    (x, y) => (x - X + ((y - Y) >> 2) > 40 ? 90 : 60),
    (x, y) =>
      60 + Math.round(9 * Math.sin((x - X) / 4) + 8 * Math.cos((y - Y) / 3)),
  ];

afterEach(function () {
  Terrain.useGround(null);
});

// the core's world and the store on one land
function both(high) {
  Terrain.useGround({ seed: 1, pointHeight: high, roughHeight: high });

  return { core: new Terrain({}), ground: new Ground(high) };
}

function shape(o, tiles, moves) {
  var plan = o.core.planMoves(tiles, moves);

  if (plan === null) return;
  plan = weather(o.core, plan, none);
  o.core.modify(plan);
  o.ground.apply(plan);
}

function block(x, y, w) {
  return Array.from({ length: w * w }, (_, n) =>
    at(X + x + (n % w), Y + y + Math.floor(n / w)),
  );
}

// a chunk's print, nothing in it dug
function plain(ground, dx) {
  var g = meshOf(ground, X + dx, Y, 48, 48, { seed: 1, colours: colours });

  if (g !== null) expect(g.marks).toBe(undefined);

  return printOf(g);
}

function closed(ground) {
  var m = [0, 48].map((dx) => pieceOf(ground, X + dx, Y, 48, 48));

  expect(openEdges(m, 96, 48)).toEqual([]);

  return m;
}

describe("the ground as the core shapes it", function () {
  it("is as it was, triangle for triangle: pulled, leaned, let down, over a chunk's edge", function () {
    var random = Random(7),
      own = 0,
      lean = 0,
      prints = [];

    for (var n = 0; n < 60; n++) {
      var o = both(LANDS[n % 3]);

      for (var e = 0; e < 4; e++)
        shape(
          o,
          block(random.int(30, 60), random.int(10, 35), random.int(1, 3)),
          [
            {
              by: (random.chance(0.5) ? 1 : -1) * random.int(1, 12),
              corner: random.int(-1, 3),
              sharp: random.chance(0.5),
            },
          ],
        );
      own += o.ground.own.keys;
      lean += o.ground.lean.keys;
      expect(o.ground.save().own).toEqual(o.core.save().own);
      expect(o.ground.save().lean).toEqual(o.core.save().lean);
      prints.push([plain(o.ground, 0), plain(o.ground, 48)]);
    }
    expect(prints).toEqual(SHAPED);
    expect(own).toBeGreaterThan(200);
    expect(lean).toBeGreaterThan(100);
  });

  it("closes with what is dug under and beside it", function () {
    var random = Random(11),
      deep = 0;

    for (var n = 0; n < 60; n++) {
      var o = both(LANDS[n % 2]);

      // a town's own way: ground pulled up or down sharp, tunnels under it
      // and out through its walls
      for (var e = 0; e < 3; e++) {
        var w = random.int(2, 5),
          x = random.int(38, 52),
          y = random.int(12, 28),
          up = random.int(8, 20);

        shape(o, block(x, y, w), [{ by: up, corner: -1, sharp: true }]);

        var h = 60 + random.int(-20, up - 8);

        o.ground.apply(
          o.ground.plan([
            [DIG, box(X + x - 2, X + x + w + 2, Y + y, Y + y + 1, h, h + 6)],
          ]),
        );
      }
      deep += o.ground.own.list().filter((t) => o.ground.spans.count(t)).length;

      var m = closed(o.ground);

      if (n < 20)
        expect(piercings(m, [X + 34, X + 60, Y + 8, Y + 40])).toEqual([]);
    }
    expect(deep).toBeGreaterThan(200);
  });
});
