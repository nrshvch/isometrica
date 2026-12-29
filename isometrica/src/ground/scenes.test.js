// The prototype's scenes (fixtures/prototype.json) on the world's own Earth:
// a few seconds to make.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { makeEarth } from "../terragen/earth.js";
import { makeGround } from "../terragen/ground.js";
import { Ground } from "./index.js";
import {
  ballOf,
  hashOf,
  names,
  openEdges,
  piercings,
} from "./fixtures/check.js";
import { chunksOf, editsOf, groundOf } from "./fixtures/scenes.js";
import PROTOTYPE from "./fixtures/prototype.json";

// (many worlds a test: longer where all the cores are busy)
vi.setConfig({ testTimeout: 30000 });

// four of its scenes are drawn with straight walls, to be measured
var carved = true;

vi.mock("../terragen/cliffs.js", async function (load) {
  var own = await load();

  return {
    ...own,
    carvedAt: (...at) => (carved ? own.carvedAt(...at) : 0),
    cornerAt: (...at) => (carved ? own.cornerAt(...at) : 0),
  };
});

var base;

beforeAll(function () {
  base = makeGround(makeEarth());
}, 60000);

describe("the prototype's scenes", function () {
  Object.keys(PROTOTYPE).forEach(function (name) {
    var scene = PROTOTYPE[name];

    // balls with their middles off the grid come out uneven: no brush makes
    // them, and the store takes none
    if (name === "off-grid")
      return it("off-grid: not dug", function () {
        expect(new Ground(base.pointHeight).plan(editsOf(scene.edits))).toBe(
          null,
        );
      });

    it(name + ": its triangles, its angles, closed", function () {
      carved = scene.noise;

      var chunks = chunksOf(groundOf(base.pointHeight, scene.edits)),
        triangles = 0;

      carved = true;
      chunks.forEach(function (c, n) {
        var its = scene.chunks[n],
          list = names(c);

        if (!its.ours) {
          expect(c.i.length / 3).toBe(its.triangles);
          expect(hashOf(list)).toBe(its.hash);
        } else {
          // Where ours is not the prototype's, on purpose (`place` alone):
          // - two balls that overlap: a tile's corner is the further of their
          //   two there, not the one's that was written first;
          // - no foot of a wall goes in under rock less than a storey high;
          // - a rectangle is cut along its other way across.
          // With these put back it is, to the triangle.
          its.ours.forEach(function (t) {
            expect(list).toContain(t);
            list.splice(list.indexOf(t), 1);
          });
          expect(hashOf(list.concat(its.theirs).sort())).toBe(its.hash);
        }
        triangles += its.triangles;
      });
      expect(triangles).toBe(scene.triangles);
      expect(openEdges(chunks, 144, 144)).toEqual([]);
      if (name !== "untouched")
        expect(
          piercings(
            chunks,
            name === "place"
              ? [35130, 35160, 32880, 32908]
              : [35169, 35203, 32908, 32960],
          ),
        ).toEqual([]);
      if (name !== "place")
        scene.balls.forEach(function (b) {
          expect(ballOf(chunks, b.ball)).toEqual(b);
        });
    });
  });

  it("differ in one scene, in twenty places", function () {
    var differ = Object.keys(PROTOTYPE).flatMap((name) =>
      PROTOTYPE[name].chunks
        .filter((c) => c.ours)
        .map((c) => [name, c.x, c.y, c.ours.length, c.theirs.length]),
    );

    expect(differ).toEqual([
      ["place", 35088, 32880, 6, 7],
      ["place", 35136, 32880, 14, 15],
    ]);
  });

  it("a ball's edges in its middle's wall have the ground's angles", function () {
    // 1 to 4 steps a tile, then a tile up and 3 to 0 quarters aside; a small
    // ball has one between (a storey up 0.6 of a tile aside)
    var RULE = ["0.00", "14.04", "26.57", "36.87", "45.00"].concat([
      "53.13",
      "63.43",
      "75.96",
      "90.00",
    ]);

    ["wall", "ceiling", "pits"].forEach((name) =>
      PROTOTYPE[name].balls.forEach(function (b) {
        b.section.forEach(([angle]) =>
          expect(b.ball[3] === 3 ? RULE.concat("59.04") : RULE).toContain(
            angle,
          ),
        );
      }),
    );
  });
});
