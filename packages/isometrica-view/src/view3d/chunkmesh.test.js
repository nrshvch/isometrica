import { describe, expect, it } from "vitest";
import {
  chunkOf,
  earthOf,
  EARTH,
  GROWING,
  BACK,
  roughOf,
  ACROSS,
  CHUNK,
  SKIRT,
  STEP,
  TEXELS,
  TILE,
} from "./chunkmesh";
import { makeEarth } from "terragen/earth";
import { makeGround } from "terragen/ground";
import Terrain from "isometrica/core/terrain";
import Ambient from "isometrica/core/ambient";

// a world of one slope into the sea: the height of a grid point by where
// it is, nothing shaped, and how often it was asked
function world(shaped) {
  var asked = 0;

  return {
    terrain: {
      shapedHeight: (p) => (shaped || {})[p],
      getRoughHeight: function (x, y) {
        asked++;
        return Math.round((x - 20016) / 4 + (y % 3));
      },
    },
    asked: () => asked,
  };
}

var KEY = 300 * ACROSS + 417; // tiles 20016.., 14400..

describe("the earth of a tile cleared", function () {
  function earth(t, waits, green) {
    return earthOf(
      { bareFor: () => t, beingCleared: () => waits },
      5,
      5,
      0,
      green,
    );
  }

  it("lies bare, then has the grass come up over it, then is gone", function () {
    var H = 3600000;

    expect(earth(-1, false, true)).toBe(0);
    expect(earth(0, false, true)).toBe(EARTH);
    // bare 0.275 to 0.525 of the twelve hours, by the tile
    expect(earth(3.2 * H, false, true)).toBe(EARTH);
    expect(earth(6.4 * H, false, true)).toBe(EARTH | GROWING);
  });

  it("is grass still while the bulldozer is on its way", function () {
    expect(earth(0, true, true)).toBe(0);
  });

  it("is the zone's own ground again at once where no grass grows", function () {
    expect(earth(0, false, false)).toBe(EARTH);
    expect(earth(23000000, false, false)).toBe(0);
  });
});

describe("a chunk's stand-in (step 10, the review)", function () {
  it("is a sheet over the chunk with a skirt, as chunkOf's is shaped", function () {
    var w = world(),
      r = roughOf(w, KEY),
      g = r.ground,
      n = g.tops;

    expect(n).toBe(49);
    expect(g.vertices).toBe(49 + 8 * 7);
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
    // the skirt hangs just inside the edge it is on
    for (i = n; i < g.vertices; i++) {
      var x = g.positions[i * 3],
        z = g.positions[i * 3 + 2],
        far = CHUNK - BACK;

      expect(x === BACK || x === far || z === BACK || z === far).toBe(true);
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
          sheet = roughOf(core, key).ground.positions;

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
          }
      }
    expect(worst).toBeGreaterThan(0);
    // half a skirt at most, so the higher edge's skirt always reaches
    expect(worst * STEP).toBeLessThan(SKIRT / 2);
  }, 120000);

  // review 3: a skirt in the plane of a cliff's wall on the chunk's edge
  // fought it, grass and snow in streaks on the rock
  it("the ground's skirt hangs from its tops inside the edge, in no wall's plane", function () {
    var core = { buildingService: { get: () => null } },
      walls = 0;

    core.terrain = new Terrain(core);
    // the tiles' own mesh: a rock face's is packages/ground's
    core.terrain.rock = () => null;
    core.envService = new Ambient(core);
    // cliffs along chunks' edges (seed 14's hills: x 41376 and 41424)
    for (var cx = 861; cx <= 863; cx++) {
      var g = chunkOf(core, 349 * ACROSS + cx).ground,
        p = g.positions,
        far = CHUNK - BACK,
        at = (v) => [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]],
        hung = new Set(),
        v;

      // walls stand on this chunk's edge
      for (v = g.tops; v < g.skirt; v++)
        if (p[v * 3] % CHUNK === 0 || p[v * 3 + 2] % CHUNK === 0) walls++;

      for (v = g.skirt; v < g.vertices; v++) {
        hung.add(at(v).join());
        // lit as the top it hangs from, not as a wall
        expect(g.normals[v * 3 + 1]).toBeGreaterThan(0);
      }
      expect(g.vertices - g.skirt).toBeGreaterThanOrEqual(4 * 4 * CHUNK);

      // the tops' triangles, by tile
      var tiles = new Map();

      for (var t = 0; t < g.indices.length; t += 3) {
        var a = g.indices[t],
          b = g.indices[t + 1],
          c = g.indices[t + 2];

        if (a < g.tops && b < g.tops && c < g.tops) {
          var k =
            Math.floor((p[a * 3] + p[b * 3] + p[c * 3]) / 3) +
            "," +
            Math.floor((p[a * 3 + 2] + p[b * 3 + 2] + p[c * 3 + 2]) / 3);

          if (!tiles.has(k)) tiles.set(k, []);
          tiles.get(k).push([at(a), at(b), at(c)]);
          continue;
        }
        if (a < g.skirt) continue;

        // a skirt's triangle: in a plane BACK inside one edge, facing out
        var A = at(a),
          B = at(b),
          C = at(c),
          nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]),
          nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]),
          on = [
            [0, BACK, -1, 0],
            [0, far, 1, 0],
            [2, BACK, 0, -1],
            [2, far, 0, 1],
          ].filter(
            (e) => A[e[0]] === e[1] && B[e[0]] === e[1] && C[e[0]] === e[1],
          );

        expect(on.length).toBe(1);
        expect(Math.sign(nx) + 0).toBe(on[0][2]);
        expect(Math.sign(nz) + 0).toBe(on[0][3]);
      }

      // a skirt's upper vertices lie on the tops themselves
      var uppers = 0;

      for (v = g.skirt; v < g.vertices; v++) {
        var q = at(v);

        if (hung.has([q[0], q[1] + SKIRT, q[2]].join())) continue;
        uppers++;
        expect(hung.has([q[0], q[1] - SKIRT, q[2]].join())).toBe(true);

        var best = Infinity;

        for (var di = -1; di <= 0; di++)
          for (var dj = -1; dj <= 0; dj++)
            for (var tri of tiles.get(
              Math.floor(q[0]) + di + "," + (Math.floor(q[2]) + dj),
            ) || []) {
              var d =
                  (tri[1][2] - tri[2][2]) * (tri[0][0] - tri[2][0]) +
                  (tri[2][0] - tri[1][0]) * (tri[0][2] - tri[2][2]),
                l0 =
                  ((tri[1][2] - tri[2][2]) * (q[0] - tri[2][0]) +
                    (tri[2][0] - tri[1][0]) * (q[2] - tri[2][2])) /
                  d,
                l1 =
                  ((tri[2][2] - tri[0][2]) * (q[0] - tri[2][0]) +
                    (tri[0][0] - tri[2][0]) * (q[2] - tri[2][2])) /
                  d,
                l2 = 1 - l0 - l1;

              if (l0 < -1e-6 || l1 < -1e-6 || l2 < -1e-6) continue;
              best = Math.min(
                best,
                Math.abs(
                  l0 * tri[0][1] + l1 * tri[1][1] + l2 * tri[2][1] - q[1],
                ),
              );
            }
        expect(best).toBeLessThan(1e-4);
      }
      expect(uppers * 2).toBe(g.vertices - g.skirt);
    }
    expect(walls).toBeGreaterThan(0);
  }, 120000);
});
