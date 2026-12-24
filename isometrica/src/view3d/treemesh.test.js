// view3d/treemesh: a chunk's plants and stones put down (go3d step 12): what
// the world grows, what people planted, what a blast knocked down, by cell.
import { describe, expect, it } from "vitest";
import { writer } from "shared/mesh";
import BuildingClassCode from "../data/classcode";
import Terrain from "../core/terrain";
import TREES from "../data/trees";
import { castModel, plantModel, MATERIAL } from "./plantmodels";
import { ACROSS, CHUNK } from "./chunkmesh";
import { nameOf, plantedAt, rockOf, SPLIT, treesOf, UNIT } from "./treemesh";

var CX = 417,
  CY = 300,
  KEY = CY * ACROSS + CX,
  OAK = codeOf("oak"),
  SPRUCE = codeOf("spruce"),
  W = writer(1 << 12, 1 << 13),
  N = [0];

function codeOf(kind) {
  return TREES.TREES.find(function (t) {
    return t.kind === kind;
  }).code;
}

function tile(i, j) {
  return Terrain.convertToIndex(CX * CHUNK + i, CY * CHUNK + j);
}

// a flat world (ground at a tile up) with these on it, by tile
function world(trees, rocks, built) {
  return {
    terrain: { tileCorners: (t, out) => (out.fill(4), out) },
    envService: {
      getTree: (t) => (trees && trees[t] !== undefined ? trees[t] : null),
      getRock: (t) => (rocks && rocks[t] !== undefined ? rocks[t] : null),
    },
    buildingService: { get: (t) => (built && built[t]) || null },
  };
}

function planted(code, look) {
  return {
    look: look,
    rotation: 0,
    data: { classCode: BuildingClassCode.tree, buildingCode: code },
  };
}

function box(g) {
  var b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];

  for (var v = 0; v < g.positions.length; v++) {
    b[v % 3] = Math.min(b[v % 3], g.positions[v] * UNIT);
    b[(v % 3) + 3] = Math.max(b[(v % 3) + 3], g.positions[v] * UNIT);
  }
  return b;
}

describe("a chunk's plants", function () {
  it("none is no mesh at all", function () {
    expect(treesOf(world(), KEY, 2, W, N)).toBe(null);
    expect(N[0]).toBe(0);
  });

  it("trees, stones and planted trees each their model on their tile", function () {
    var w = world(
        { [tile(3, 5)]: OAK },
        { [tile(20, 5)]: 0 },
        { [tile(40, 5)]: planted(SPRUCE) },
      ),
      g = treesOf(w, KEY, 2, W, N);

    expect(N[0]).toBe(3);
    expect(g.cast / 3).toBe(
      plantModel(nameOf(OAK), 2).triangles +
        plantModel(rockOf(0), 2).triangles +
        plantModel(nameOf(SPRUCE), 2).triangles,
    );

    var b = box(g);

    expect(b[0]).toBeGreaterThan(2.7);
    expect(b[3]).toBeLessThan(41.3);
    expect(b[1]).toBeGreaterThan(0.9);
    expect(b[1]).toBeLessThan(1.01);
  });

  it("one knocked down lies the way it fell, on the ground, at every level", function () {
    var w = world(null, null, {
      [tile(10, 10)]: planted(0, {
        fallen: { code: OAK, world: true, way: "x+" },
      }),
    });

    [0, 1, 2, 3].forEach(function (k) {
      var b = box(treesOf(w, KEY, k, W, N)),
        tall = plantModel(nameOf(OAK), 0).bounds[4];

      expect(N[0]).toBe(1);
      // its crown to +x, as long as it was tall, no higher than it is wide
      expect(b[3]).toBeGreaterThan(10.5 + tall * 0.9);
      expect(b[0]).toBeGreaterThan(10);
      expect(b[4]).toBeLessThan(1 + tall);
    });
  });

  it("leaves out what someone else draws", function () {
    var w = world({ [tile(3, 5)]: OAK, [tile(4, 5)]: OAK });

    treesOf(w, KEY, 0, W, N, { has: (t) => t === tile(4, 5) });
    expect(N[0]).toBe(1);
  });

  it("corners that only cast are places alone; what is seen has the rest", function () {
    var w = world({ [tile(3, 5)]: OAK, [tile(30, 40)]: SPRUCE }),
      seen = [
        [0, 1],
        [1, 1],
        [2, 2],
        [3, 3],
      ];

    seen.forEach(function (of, k) {
      var g = treesOf(w, KEY, k, W, N),
        n = 0,
        last = k === 0 ? g.cells[18] : g.cast,
        t;

      [OAK, SPRUCE].forEach(function (code) {
        n += plantModel(nameOf(code), of[0]).vertices;
        if (k === 0) n += plantModel(nameOf(code), of[1]).vertices;
      });
      expect(g.normals.length).toBe(n * 3);
      expect(g.colors.length).toBe(n * 3);
      expect(g.details.length).toBe(n * 4);
      expect(g.positions.length).toBeGreaterThan(n * 3);
      // no face seen reaches past them
      for (t = 0; t < last; t++) expect(g.indices[t]).toBeLessThan(n);
    });
  });

  it("a far spruce casts by the corners it is seen by", function () {
    var g = treesOf(world({ [tile(3, 5)]: SPRUCE }), KEY, 3, W, N);

    expect(g.positions.length).toBe(
      plantModel(nameOf(SPRUCE), 3).positions.length,
    );
    expect(Array.from(g.indices.subarray(g.cast))).toEqual(
      Array.from(g.indices.subarray(0, g.cast)),
    );
  });

  it("the nearest level holds each cell at two levels and what it casts", function () {
    var trees = {},
      n = SPLIT * SPLIT,
      oak = nameOf(OAK),
      m = [plantModel(oak, 0), plantModel(oak, 1), castModel(oak, false)].map(
        (g) => g.triangles * 3,
      );

    // one in the first cell, two in the last
    trees[tile(1, 1)] = trees[tile(47, 47)] = trees[tile(46, 46)] = OAK;

    var g = treesOf(world(trees), KEY, 0, W, N),
      size = (c) => g.cells[c + 1] - g.cells[c];

    expect(g.cells.length).toBe(n * 3 + 1);
    expect(g.cells[n * 3]).toBe(g.indices.length);
    [0, 1, 2].forEach(function (lot) {
      expect(size(lot * n)).toBe(m[lot]);
      expect(size(lot * n + 1)).toBe(0);
      expect(size(lot * n + n - 1)).toBe(2 * m[lot]);
    });
    g = treesOf(world(trees), KEY, 1, W, N);
    expect(g.cast).toBe(3 * m[1]);
    expect(g.indices.length - g.cast).toBe(3 * m[2]);
    [2, 3].forEach(function (k) {
      g = treesOf(world(trees), KEY, k, W, N);
      expect(g.cast).toBe(9 * plantModel(oak, k).triangles);
      expect(g.indices.length - g.cast).toBe(
        9 * castModel(oak, true).triangles,
      );
    });
  });

  // turned each of four ways and put on its tile, on flat ground and on a
  // slope: every face still wound the way its normal looks
  it("wound the way it is lit wherever it is put", function () {
    var kinds = TREES.TREES.filter((t) => !/^snow/.test(t.sprite)),
      trees = {},
      rocks = {},
      n = 0;

    // (400 tiles of them)
    for (var j = 0; j < 20; j++)
      for (var i = 0; i < 20; i++, n++)
        if (n % 5 === 4) rocks[tile(i * 2, j * 2)] = ((n / 5) % 8) | 0;
        else trees[tile(i * 2, j * 2)] = kinds[n % kinds.length].code;

    [
      [4, 4, 4, 4],
      [4, 6, 6, 4],
      [7, 4, 4, 7],
      [4, 4, 5, 6],
    ].forEach(function (ground) {
      var w = world(trees, rocks);

      w.terrain.tileCorners = function (t, out) {
        for (var c = 0; c < 4; c++) out[c] = ground[c];

        return out;
      };
      [0, 1, 2, 3].forEach(function (k) {
        var g = treesOf(w, KEY, k, W, N),
          p = g.positions,
          bad = 0,
          faces = 0;

        expect(N[0]).toBe(400);
        for (var t = 0; t < g.indices.length; t += 3) {
          var o = [0, 1, 2].map((c) => g.indices[t + c] * 3),
            u = [0, 1, 2].map((c) => p[o[1] + c] - p[o[0] + c]),
            v = [0, 1, 2].map((c) => p[o[2] + c] - p[o[0] + c]),
            x = [
              u[1] * v[2] - u[2] * v[1],
              u[2] * v[0] - u[0] * v[2],
              u[0] * v[1] - u[1] * v[0],
            ],
            l = Math.hypot(...x),
            // less than a few UNITs across: its corners' rounding turns it
            thin = l < 40;

          if (thin) continue;
          faces++;
          if (
            x[0] * g.normals[o[0]] +
              x[1] * g.normals[o[0] + 1] +
              x[2] * g.normals[o[0] + 2] <=
            0
          )
            bad++;
        }
        expect(faces).toBeGreaterThan(1000);
        expect([ground, k, bad]).toEqual([ground, k, 0]);
      });
    });
  });

  it("the climate's snow at its tile reaches its leaves", function () {
    // far enough south or north there is snow on every tile, none at the
    // equator: the same tree's leaves with one and the other
    var snow = [683, 5].map(function (cy) {
      var at = Terrain.convertToIndex(CX * CHUNK + 3, cy * CHUNK + 5),
        g = treesOf(world({ [at]: OAK }), cy * ACROSS + CX, 0, W, N),
        most = 0,
        leaves = 0;

      expect(N[0]).toBe(1);
      for (var v = 0; v < g.vertices; v++) {
        var d = g.details[v * 4];

        if (Math.floor(d / 256) !== MATERIAL.LEAVES) continue;
        leaves++;
        most = Math.max(most, d % 256);
      }
      expect(leaves).toBeGreaterThan(0);

      return most;
    });

    expect(Math.min(...snow)).toBe(0);
    expect(Math.max(...snow)).toBeGreaterThan(200);
  });

  it("a ghost of one stands on its tile, from the place given", function () {
    var w = writer(1 << 12, 1 << 13);

    expect(
      plantedAt(w, world().terrain, OAK, null, tile(3, 5), 0, 20016, 14400),
    ).toBe(true);
    expect(w.t).toBe(plantModel(nameOf(OAK), 0).triangles * 3);
    expect(
      plantedAt(w, world().terrain, 99999, null, tile(3, 5), 0, 0, 0),
    ).toBe(false);
  });
});
