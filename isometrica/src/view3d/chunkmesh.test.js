import { describe, expect, it } from "vitest";
import {
  chunkOf,
  roughOf,
  ACROSS,
  CHUNK,
  SKIRT,
  STEP,
  TEXELS,
  TILE,
} from "./chunkmesh";
import { makeEarth } from "../terragen/earth.js";
import { makeGround } from "../terragen/ground.js";
import Terrain from "../core/terrain";
import Ambient from "../core/ambient";

// a world of one slope into the sea: the height of a grid point by where
// it is, nothing shaped, and how often it was asked
function world(shaped) {
  var asked = 0;

  return {
    terrain: {
      gridPoints: shaped || {},
      getRoughHeight: function (x, y) {
        asked++;
        return Math.round((x - 20016) / 4 + (y % 3));
      },
    },
    asked: () => asked,
  };
}

var KEY = 300 * ACROSS + 417; // tiles 20016.., 14400..

describe("a chunk's stand-in (step 10, the review)", function () {
  it("is a sheet over the chunk with a skirt, as chunkOf's is shaped", function () {
    var w = world(),
      r = roughOf(w, KEY),
      g = r.ground,
      n = g.tops;

    expect(n).toBe(49);
    expect(g.vertices).toBe(49 + 4 * 7);
    expect(g.triangles * 3).toBe(g.indices.length);
    expect(Math.max(...g.indices)).toBe(g.vertices - 1);
    expect(g.positions.length).toBe(g.vertices * 3);

    // the sheet spans the chunk, at the Earth's heights
    var xs = [],
      zs = [];

    for (var i = 0; i < n; i++) {
      xs.push(g.positions[i * 3]);
      zs.push(g.positions[i * 3 + 2]);
      expect(g.positions[i * 3 + 1]).toBeCloseTo(
        w.terrain.getRoughHeight(
          20016 + g.positions[i * 3],
          14400 + g.positions[i * 3 + 2],
        ) * STEP,
        5,
      );
    }
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([0, CHUNK]);
    expect([Math.min(...zs), Math.max(...zs)]).toEqual([0, CHUNK]);
    // the skirt hangs under the edge it is on
    for (i = n; i < g.vertices; i++) {
      var x = g.positions[i * 3],
        z = g.positions[i * 3 + 2];

      expect(x === 0 || x === CHUNK || z === 0 || z === CHUNK).toBe(true);
    }
    // every normal points up, a unit long (Int16)
    for (i = 0; i < g.vertices; i++) {
      var a = g.normals[i * 3],
        b = g.normals[i * 3 + 1],
        c = g.normals[i * 3 + 2];

      expect(b).toBeGreaterThan(0);
      expect(Math.sqrt(a * a + b * b + c * c)).toBeGreaterThan(32700);
    }
  });

  it("writes its own tiles' texels and leaves the margin's", function () {
    var r = roughOf(world(), KEY);

    for (var j = 0; j < TEXELS; j++)
      for (var i = 0; i < TEXELS; i++)
        expect(r.texels[(j * TEXELS + i) * 4 + 3]).toBe(
          i >= 1 && i <= CHUNK && j >= 1 && j <= CHUNK ? TILE : 0,
        );
  });

  it("has the sea over what lies at its level or under", function () {
    var sea = world();

    sea.terrain.getRoughHeight = () => -3;
    expect(roughOf(sea, KEY + 1).water.triangles).toBe(72);

    var land = world();

    land.terrain.getRoughHeight = () => 5;
    expect(roughOf(land, KEY + 2).water).toBe(null);
  });

  it("reads a height once: the edge shared, a chunk again", function () {
    var w = world();

    roughOf(w, KEY + 10);
    expect(w.asked()).toBe(49);
    roughOf(w, KEY + 11);
    expect(w.asked()).toBe(49 + 42);
    roughOf(w, KEY + 10);
    expect(w.asked()).toBe(49 + 42);
  });

  it("takes a point the player shaped from the world", function () {
    var shaped = {},
      w = world(shaped);

    shaped[(14400 << 16) ^ (20016 + 20 * CHUNK)] = 40;
    expect(roughOf(w, KEY + 20).ground.positions[1]).toBe(40 * STEP);
  });
});

// On the real Earth (seconds to make): where a stand-in meets the ground
// (step 10, review 2 - sky showed through slits between the two)
describe("a stand-in beside the ground, Terragen's", function () {
  it("their edges never stand further apart than a skirt hangs", function () {
    Terrain.useGround(makeGround(makeEarth()));

    var core = { buildingService: { get: () => null } },
      c = [0, 0, 0, 0],
      worst = 0;

    core.terrain = new Terrain(core);
    core.envService = new Ambient(core);
    // hills by a town, and a coast under a massif
    for (var at of [
      [41283, 16837],
      [37906, 30261],
    ])
      for (var n = 0; n < 4; n++) {
        var cx = Math.floor(at[0] / CHUNK) + (n & 1),
          cy = Math.floor(at[1] / CHUNK) + (n >> 1),
          key = cy * ACROSS + cx,
          sheet = roughOf(core, key).ground.positions,
          g = chunkOf(core, key).ground,
          hung = new Set();

        for (var v = g.tops; v < g.vertices; v++) {
          // lit as the top it hangs from, not as a wall
          expect(g.normals[v * 3 + 1]).toBeGreaterThan(0);
          hung.add(
            g.positions[v * 3] +
              "," +
              g.positions[v * 3 + 1].toFixed(3) +
              "," +
              g.positions[v * 3 + 2],
          );
        }
        // along the edge y = cy * CHUNK: the sheet's first row, straight
        // between its points, against every tile's corner there
        for (var i = 0; i < CHUNK; i++)
          for (var e = 0; e < 2; e++) {
            var f = (i + e) / 8,
              a = Math.min(5, Math.floor(f)),
              rough =
                (sheet[a * 3 + 1] * (a + 1 - f) +
                  sheet[(a + 1) * 3 + 1] * (f - a)) /
                STEP;

            core.terrain.tileCorners(
              Terrain.convertToIndex(cx * CHUNK + i, cy * CHUNK),
              c,
            );
            worst = Math.max(worst, Math.abs(c[e] - rough));
            // and the ground's own skirt hangs from that corner
            expect(
              hung.has(i + e + "," + (c[e] * STEP - SKIRT).toFixed(3) + ",0"),
            ).toBe(true);
          }
      }
    expect(worst).toBeGreaterThan(0);
    // half a skirt at most, so the higher edge's skirt always reaches
    expect(worst * STEP).toBeLessThan(SKIRT / 2);
  }, 120000);
});
